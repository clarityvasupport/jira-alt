import { Hono, type MiddlewareHandler } from 'hono'
import type { D1Database } from '@cloudflare/workers-types'
import {
  verifyPassword,
  hashPassword,
  signSessionCookie,
  sessionCookieOptions,
  clearSessionCookie,
  extractSessionId,
} from '../lib/auth'

type Bindings = {
  DB: D1Database
  SESSION_SECRET?: string
}

type Variables = {
  user: {
    id: string
    tenant_id: string
    email: string
    name: string
    role: string
  }
  tenant_id: string
}

const DEV_SESSION_SECRET = 'dev-secret-do-not-use-in-production'
const SESSION_MAX_AGE = 7 * 24 * 60 * 60
const IDLE_EXPIRE_MS = 7 * 24 * 60 * 60 * 1000
const ABSOLUTE_EXPIRE_MS = 30 * 24 * 60 * 60 * 1000

function resolveSecret(env: Bindings): string {
  return env.SESSION_SECRET ?? DEV_SESSION_SECRET
}

function generateId(prefix: string): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${prefix}_${hex}`
}

interface Task {
  id: number;
  title: string;
  completed: boolean;
}

interface Job {
  id: number;
  tenant_id: string;
  title: string;
  client: string;
  type: string;
  frequency: string | null;
  interval: number | null;
  status: string;
  progress: number;
  created_at: string;
  tasks: Task[];
}

const app = new Hono<{ Bindings: Bindings; Variables: Variables }>()

// ─── Auth middleware (protects every route registered below it) ─────────────

app.use('/api/*', async (c, next) => {
  // Public auth routes — no session required
  if (c.req.path === '/api/auth/register' || c.req.path === '/api/auth/login') {
    await next()
    return
  }

  const secret = resolveSecret(c.env)
  const sessionId = await extractSessionId(c.req.header('Cookie'), secret)

  if (!sessionId) {
    return c.json({ error: 'Unauthorized' }, 401)
  }

  const now = Date.now()
  const { results } = await c.env.DB.prepare(
    `SELECT s.id AS session_id, s.user_id, s.tenant_id,
            u.email, u.name, u.role, u.status AS user_status
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.id = ?1
        AND s.absolute_expires_at > ?2
        AND s.idle_expires_at > ?2`
  ).bind(sessionId, now).all()

  if (!results || results.length === 0) {
    return c.json({ error: 'Unauthorized' }, 401)
  }

  const session = results[0] as {
    user_id: string
    tenant_id: string
    email: string
    name: string
    role: string
    user_status: string
  }

  if (session.user_status !== 'active') {
    return c.json({ error: 'Account not active' }, 401)
  }

  c.set('user', {
    id: session.user_id,
    tenant_id: session.tenant_id,
    email: session.email,
    name: session.name,
    role: session.role,
  })
  c.set('tenant_id', session.tenant_id)

  await next()
})

// ─── Role guard ─────────────────────────────────────────────────────────────
// Restrict write routes to owner/admin. Staff can read everything.
function requireRole(allowed: string[]): MiddlewareHandler {
  return async (c, next) => {
    const user = c.get('user')
    if (!user || !allowed.includes((user as { role: string }).role)) {
      return c.json({ error: 'Forbidden: insufficient role' }, 403)
    }
    await next()
  }
}

// ─── Auth routes (public — register / login) ────────────────────────────────

app.post('/api/auth/register', async (c) => {
  try {
    const { email, password, name, business_type, tenant_name } = await c.req.json<{
      email: string
      password: string
      name: string
      business_type?: string
      tenant_name?: string
    }>()

    if (!email || !password || !name) {
      return c.json({ error: 'email, password, and name are required' }, 400)
    }

    const validBusinessTypes = new Set(['Cleaning', 'Renovation', 'Design', 'Other'])
    const bizType = business_type && validBusinessTypes.has(business_type) ? business_type : null
    if (!bizType) {
      return c.json({ error: 'business_type must be one of: Cleaning, Renovation, Design, Other' }, 400)
    }

    const secret = resolveSecret(c.env)

    const { results: existing } = await c.env.DB.prepare(
      'SELECT id FROM users WHERE email = ?1'
    ).bind(email).all()

    if (existing && existing.length > 0) {
      return c.json({ error: 'User already exists' }, 409)
    }

    // Create a new tenant for this owner (replaces hardcoded tenant_1)
    const tenantId = generateId('ten')
    const tenantDisplayName = (tenant_name ?? '').trim() || `${bizType} Business`
    await c.env.DB.prepare(
      'INSERT INTO tenants (id, name, business_type) VALUES (?1, ?2, ?3)'
    ).bind(tenantId, tenantDisplayName, bizType).run()

    const userId = generateId('usr')
    const passwordHash = await hashPassword(password)

    await c.env.DB.prepare(
      'INSERT INTO users (id, tenant_id, email, password_hash, name, role, status) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)'
    ).bind(userId, tenantId, email, passwordHash, name, 'owner', 'active').run()

    const sessionId = generateId('sess')
    const now = Date.now()
    await c.env.DB.prepare(
      `INSERT INTO sessions
        (id, user_id, tenant_id, created_at, last_active_at,
         idle_expires_at, absolute_expires_at, user_agent, ip)
       VALUES (?1, ?2, ?3, ?4, ?4, ?5, ?6, ?7, ?8)`
    ).bind(
      sessionId,
      userId,
      tenantId,
      now,
      now + IDLE_EXPIRE_MS,
      now + ABSOLUTE_EXPIRE_MS,
      c.req.header('User-Agent') ?? null,
      c.req.header('CF-Connecting-IP') ?? null
    ).run()

    const signedCookie = await signSessionCookie(sessionId, secret)

    return c.json(
      {
        user: {
          id: userId,
          tenant_id: tenantId,
          email,
          name,
          role: 'owner',
        },
        tenant: {
          id: tenantId,
          name: tenantDisplayName,
          business_type: bizType,
        },
      },
      201,
      { 'Set-Cookie': sessionCookieOptions(signedCookie, SESSION_MAX_AGE) }
    )
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

app.post('/api/auth/login', async (c) => {
  try {
    const { email, password } = await c.req.json<{
      email: string
      password: string
    }>()

    if (!email || !password) {
      return c.json({ error: 'email and password are required' }, 400)
    }

    const secret = resolveSecret(c.env)

    const { results } = await c.env.DB.prepare(
      'SELECT id, tenant_id, email, password_hash, name, role, status FROM users WHERE email = ?1'
    ).bind(email).all()

    if (!results || results.length === 0) {
      return c.json({ error: 'Invalid credentials' }, 401)
    }

    const user = results[0] as {
      id: string
      tenant_id: string
      email: string
      password_hash: string
      name: string
      role: string
      status: string
    }

    if (user.status !== 'active') {
      return c.json({ error: 'Account not active' }, 401)
    }

    const valid = await verifyPassword(password, user.password_hash)
    if (!valid) {
      return c.json({ error: 'Invalid credentials' }, 401)
    }

    const sessionId = generateId('sess')
    const now = Date.now()
    await c.env.DB.prepare(
      `INSERT INTO sessions
        (id, user_id, tenant_id, created_at, last_active_at,
         idle_expires_at, absolute_expires_at, user_agent, ip)
       VALUES (?1, ?2, ?3, ?4, ?4, ?5, ?6, ?7, ?8)`
    ).bind(
      sessionId,
      user.id,
      user.tenant_id,
      now,
      now + IDLE_EXPIRE_MS,
      now + ABSOLUTE_EXPIRE_MS,
      c.req.header('User-Agent') ?? null,
      c.req.header('CF-Connecting-IP') ?? null
    ).run()

    const signedCookie = await signSessionCookie(sessionId, secret)

    return c.json(
      {
        user: {
          id: user.id,
          tenant_id: user.tenant_id,
          email: user.email,
          name: user.name,
          role: user.role,
        },
      },
      200,
      { 'Set-Cookie': sessionCookieOptions(signedCookie, SESSION_MAX_AGE) }
    )
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

// ─── Protected routes (require valid session) ────────────────────────────────

app.post('/api/auth/logout', async (c) => {
  try {
    const secret = resolveSecret(c.env)
    const sessionId = await extractSessionId(c.req.header('Cookie'), secret)

    if (sessionId) {
      await c.env.DB.prepare('DELETE FROM sessions WHERE id = ?1').bind(sessionId).run()
    }

    return c.json({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie() })
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

app.get('/api/auth/me', async (c) => {
  return c.json({ user: c.get('user') })
})

// Fetch Leads (tenant-scoped — uses session tenant_id)
app.get('/api/leads', async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const { results } = await c.env.DB.prepare(
      'SELECT * FROM leads WHERE tenant_id = ?1 ORDER BY created_at DESC'
    ).bind(tenant_id).all()
    const rows = (results ?? []) as Array<Record<string, unknown> & { custom_fields: string | null }>
    return c.json(rows.map(r => ({
      ...r,
      custom_fields: r.custom_fields ? JSON.parse(r.custom_fields) : null,
    })))
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

// Fetch Jobs with their Tasks (tenant-scoped — uses session tenant_id)
app.get('/api/jobs', async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const jobsResult = await c.env.DB.prepare(
      'SELECT * FROM jobs WHERE tenant_id = ?1 ORDER BY created_at DESC'
    ).bind(tenant_id).all()
    
    const jobs = jobsResult.results as unknown as Job[]

    for (const job of jobs) {
      const tasksResult = await c.env.DB.prepare('SELECT * FROM job_tasks WHERE job_id = ?1').bind(job.id).all()
      
      const rawTasks = tasksResult.results as { id: number, title: string, completed: number }[]
      
      job.tasks = rawTasks.map((t) => ({
        id: t.id,
        title: t.title,
        completed: t.completed === 1
      }))
    }

    return c.json(jobs)
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

// ─── Jobs CRUD (all tenant-scoped via session) ──────────────────────────────

const JOB_UPDATABLE = new Set([
  'title', 'client', 'type', 'frequency', 'interval', 'status', 'progress',
])

// Create Job (+ optional initial tasks)
app.post('/api/jobs', async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const body = await c.req.json<{
      title: string
      client: string
      type: 'One-time' | 'Recurring'
      frequency?: string | null
      interval?: number | null
      status?: string
      progress?: number
      tasks?: { title: string }[]
    }>()

    if (!body.title || !body.client || !body.type) {
      return c.json({ error: 'title, client, and type are required' }, 400)
    }

    const status = body.status ?? 'Pending'
    const progress = typeof body.progress === 'number' ? body.progress : 0
    const frequency = body.type === 'Recurring' ? (body.frequency ?? 'Weeks') : null
    const interval = body.type === 'Recurring' ? (body.interval ?? 1) : null

    const insert = await c.env.DB.prepare(
      `INSERT INTO jobs (tenant_id, title, client, type, frequency, interval, status, progress)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`
    ).bind(tenant_id, body.title, body.client, body.type, frequency, interval, status, progress).run()

    const jobId = insert.meta.last_row_id as number

    if (Array.isArray(body.tasks)) {
      for (const t of body.tasks) {
        if (!t || typeof t.title !== 'string' || t.title.trim() === '') continue
        await c.env.DB.prepare(
          'INSERT INTO job_tasks (job_id, title, completed) VALUES (?1, ?2, 0)'
        ).bind(jobId, t.title).run()
      }
    }

    const { results } = await c.env.DB.prepare(
      'SELECT id, title, completed FROM job_tasks WHERE job_id = ?1 ORDER BY id ASC'
    ).bind(jobId).all()
    const tasks = (results as { id: number; title: string; completed: number }[]).map((t) => ({
      id: t.id, title: t.title, completed: t.completed === 1,
    }))

    return c.json({
      id: jobId, tenant_id, title: body.title, client: body.client,
      type: body.type, frequency, interval, status, progress, tasks,
    }, 201)
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

// Update Job (whitelisted fields only)
app.patch('/api/jobs/:id', async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const jobId = Number(c.req.param('id'))
    if (!Number.isFinite(jobId)) return c.json({ error: 'invalid id' }, 400)

    const body = await c.req.json<Record<string, unknown>>()
    const fields: string[] = []
    const values: unknown[] = []
    let i = 1
    for (const [k, v] of Object.entries(body)) {
      if (v === undefined) continue
      if (!JOB_UPDATABLE.has(k)) return c.json({ error: `field "${k}" not updatable` }, 400)
      fields.push(`${k} = ?${i++}`)
      values.push(v)
    }
    if (fields.length === 0) return c.json({ error: 'no fields to update' }, 400)

    values.push(tenant_id, jobId)
    const result = await c.env.DB.prepare(
      `UPDATE jobs SET ${fields.join(', ')} WHERE tenant_id = ?${i++} AND id = ?${i++}`
    ).bind(...values).run()

    if (result.meta.changes === 0) return c.json({ error: 'not found' }, 404)

    // Recurrence: when a Recurring job is marked Completed, spawn the next occurrence
    // with the same title/client/cadence, reset tasks to incomplete, status Pending.
    let spawnedJobId: number | null = null
    if (body.status === 'Completed') {
      const parent = await c.env.DB.prepare(
        `SELECT id, tenant_id, title, client, type, frequency, interval
           FROM jobs WHERE tenant_id = ?1 AND id = ?2`
      ).bind(tenant_id, jobId).first<{
        id: number
        tenant_id: string
        title: string
        client: string
        type: string
        frequency: string | null
        interval: number | null
      }>()

      if (parent && parent.type === 'Recurring' && parent.frequency && parent.interval) {
        const insert = await c.env.DB.prepare(
          `INSERT INTO jobs (tenant_id, title, client, type, frequency, interval, status, progress)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'Pending', 0)`
        ).bind(
          parent.tenant_id,
          parent.title,
          parent.client,
          parent.type,
          parent.frequency,
          parent.interval
        ).run()

        spawnedJobId = insert.meta.last_row_id as number

        const { results: parentTasks } = await c.env.DB.prepare(
          'SELECT title FROM job_tasks WHERE job_id = ?1 ORDER BY id ASC'
        ).bind(parent.id).all()

        for (const t of parentTasks as { title: string }[]) {
          await c.env.DB.prepare(
            'INSERT INTO job_tasks (job_id, title, completed) VALUES (?1, ?2, 0)'
          ).bind(spawnedJobId, t.title).run()
        }
      }
    }

    return c.json({ ok: true, spawnedJobId })
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

// Delete Job (and its tasks)
app.delete('/api/jobs/:id', async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const jobId = Number(c.req.param('id'))
    if (!Number.isFinite(jobId)) return c.json({ error: 'invalid id' }, 400)

    const existing = await c.env.DB.prepare(
      'SELECT id FROM jobs WHERE tenant_id = ?1 AND id = ?2'
    ).bind(tenant_id, jobId).first()
    if (!existing) return c.json({ error: 'not found' }, 404)

    await c.env.DB.batch([
      c.env.DB.prepare('DELETE FROM job_tasks WHERE job_id = ?1').bind(jobId),
      c.env.DB.prepare('DELETE FROM jobs WHERE tenant_id = ?1 AND id = ?2').bind(tenant_id, jobId),
    ])
    return c.json({ ok: true })
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

// Update / toggle a task (scoped to a job in the current tenant)
app.patch('/api/jobs/:id/tasks/:taskId', async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const jobId = Number(c.req.param('id'))
    const taskId = Number(c.req.param('taskId'))
    if (!Number.isFinite(jobId) || !Number.isFinite(taskId)) {
      return c.json({ error: 'invalid id' }, 400)
    }

    const body = await c.req.json<{ completed?: boolean; title?: string }>()
    const fields: string[] = []
    const values: unknown[] = []
    let i = 1
    if (typeof body.completed === 'boolean') { fields.push(`completed = ?${i++}`); values.push(body.completed ? 1 : 0) }
    if (typeof body.title === 'string') { fields.push(`title = ?${i++}`); values.push(body.title) }
    if (fields.length === 0) return c.json({ error: 'no fields to update' }, 400)

    values.push(jobId, taskId, tenant_id)
    const result = await c.env.DB.prepare(
      `UPDATE job_tasks SET ${fields.join(', ')}
         WHERE job_id = ?${i++} AND id = ?${i++}
           AND job_id IN (SELECT id FROM jobs WHERE tenant_id = ?${i++})`
    ).bind(...values).run()

    if (result.meta.changes === 0) return c.json({ error: 'not found' }, 404)
    return c.json({ ok: true })
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

// ─── Leads CRUD (tenant-scoped via session) ─────────────────────────────────

const LEAD_UPDATABLE = new Set([
  'company', 'contact', 'location', 'value', 'status', 'description', 'contact_id', 'custom_fields',
])

type CustomFieldDef = { name: string; type: string; options: string | null }

async function validateLeadCustomFields(
  db: D1Database,
  tenant_id: string,
  raw: unknown,
): Promise<{ ok: true; value: Record<string, unknown> } | { ok: false; error: string }> {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'custom_fields must be an object' }
  }
  const input = raw as Record<string, unknown>
  const { results } = await db.prepare(
    'SELECT name, type, options FROM custom_fields WHERE tenant_id = ?1'
  ).bind(tenant_id).all()
  const defs = (results ?? []) as CustomFieldDef[]
  const defsByName = new Map(defs.map(d => [d.name, d]))

  const output: Record<string, unknown> = {}
  for (const [key, val] of Object.entries(input)) {
    const def = defsByName.get(key)
    if (!def) return { ok: false, error: `unknown custom field: ${key}` }
    if (val === null || val === '') { output[key] = null; continue }
    switch (def.type) {
      case 'Text':
        if (typeof val !== 'string') return { ok: false, error: `${key} must be text` }
        output[key] = val
        break
      case 'Number': {
        const n = typeof val === 'number' ? val : Number(val)
        if (!Number.isFinite(n)) return { ok: false, error: `${key} must be a number` }
        output[key] = n
        break
      }
      case 'Dropdown': {
        if (typeof val !== 'string') return { ok: false, error: `${key} must be a string` }
        const opts = def.options ? (JSON.parse(def.options) as string[]) : []
        if (opts.length > 0 && !opts.includes(val)) {
          return { ok: false, error: `${key} must be one of: ${opts.join(', ')}` }
        }
        output[key] = val
        break
      }
      case 'Date':
        if (typeof val !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(val)) {
          return { ok: false, error: `${key} must be YYYY-MM-DD` }
        }
        output[key] = val
        break
      case 'Checkbox':
        if (typeof val !== 'boolean') return { ok: false, error: `${key} must be true/false` }
        output[key] = val
        break
      default:
        output[key] = val
    }
  }
  return { ok: true, value: output }
}

app.post('/api/leads', async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const body = await c.req.json<{
      company: string
      contact: string
      location?: string
      value?: string
      status?: string
      description?: string
      contact_id?: number | null
      custom_fields?: unknown
    }>()

    if (!body.company || !body.contact) {
      return c.json({ error: 'company and contact are required' }, 400)
    }

    if (body.contact_id != null) {
      const linked = await c.env.DB.prepare(
        'SELECT id FROM contacts WHERE tenant_id = ?1 AND id = ?2'
      ).bind(tenant_id, body.contact_id).first()
      if (!linked) return c.json({ error: 'contact_id not found in tenant' }, 400)
    }

    let customFieldsValue: Record<string, unknown> | null = null
    let customFieldsJson: string | null = null
    if (body.custom_fields !== undefined && body.custom_fields !== null) {
      const v = await validateLeadCustomFields(c.env.DB, tenant_id, body.custom_fields)
      if (!v.ok) return c.json({ error: v.error }, 400)
      customFieldsValue = v.value
      customFieldsJson = JSON.stringify(v.value)
    }

    const status = body.status ?? 'New Lead'
    const result = await c.env.DB.prepare(
      `INSERT INTO leads (tenant_id, company, contact, location, value, status, description, contact_id, custom_fields)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)`
    ).bind(
      tenant_id,
      body.company,
      body.contact,
      body.location ?? null,
      body.value ?? null,
      status,
      body.description ?? null,
      body.contact_id ?? null,
      customFieldsJson
    ).run()

    return c.json({
      id: result.meta.last_row_id,
      tenant_id,
      company: body.company,
      contact: body.contact,
      location: body.location ?? null,
      value: body.value ?? null,
      status,
      description: body.description ?? null,
      contact_id: body.contact_id ?? null,
      custom_fields: customFieldsValue,
    }, 201)
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

app.patch('/api/leads/:id', async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const leadId = Number(c.req.param('id'))
    if (!Number.isFinite(leadId)) return c.json({ error: 'invalid id' }, 400)

    const body = await c.req.json<Record<string, unknown>>()
    const fields: string[] = []
    const values: unknown[] = []
    let i = 1
    for (const [k, v] of Object.entries(body)) {
      if (v === undefined) continue
      if (!LEAD_UPDATABLE.has(k)) return c.json({ error: `field "${k}" not updatable` }, 400)
      if (k === 'custom_fields') {
        if (v === null) {
          fields.push(`custom_fields = ?${i++}`)
          values.push(null)
        } else {
          const validated = await validateLeadCustomFields(c.env.DB, tenant_id, v)
          if (!validated.ok) return c.json({ error: validated.error }, 400)
          fields.push(`custom_fields = ?${i++}`)
          values.push(JSON.stringify(validated.value))
        }
      } else {
        fields.push(`${k} = ?${i++}`)
        values.push(v)
      }
    }
    if (fields.length === 0) return c.json({ error: 'no fields to update' }, 400)

    if (body.contact_id != null) {
      const linked = await c.env.DB.prepare(
        'SELECT id FROM contacts WHERE tenant_id = ?1 AND id = ?2'
      ).bind(tenant_id, body.contact_id).first()
      if (!linked) return c.json({ error: 'contact_id not found in tenant' }, 400)
    }

    values.push(tenant_id, leadId)
    const result = await c.env.DB.prepare(
      `UPDATE leads SET ${fields.join(', ')} WHERE tenant_id = ?${i++} AND id = ?${i++}`
    ).bind(...values).run()

    if (result.meta.changes === 0) return c.json({ error: 'not found' }, 404)
    return c.json({ ok: true })
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

app.delete('/api/leads/:id', async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const leadId = Number(c.req.param('id'))
    if (!Number.isFinite(leadId)) return c.json({ error: 'invalid id' }, 400)

    const result = await c.env.DB.prepare(
      'DELETE FROM leads WHERE tenant_id = ?1 AND id = ?2'
    ).bind(tenant_id, leadId).run()

    if (result.meta.changes === 0) return c.json({ error: 'not found' }, 404)
    return c.json({ ok: true })
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

// ─── Activities (notes on leads/contacts/jobs) ──────────────────────────────

const ACTIVITY_TYPES = new Set(['note', 'call', 'email', 'stage_change', 'task'])
const ACTIVITY_SUBJECTS = new Set(['lead', 'contact', 'job'])

app.get('/api/activities', async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const subject_type = c.req.query('subject_type') ?? ''
    const subject_id = Number(c.req.query('subject_id'))
    if (!ACTIVITY_SUBJECTS.has(subject_type)) {
      return c.json({ error: 'subject_type required (lead|contact|job)' }, 400)
    }
    if (!Number.isFinite(subject_id)) {
      return c.json({ error: 'subject_id required' }, 400)
    }
    const { results } = await c.env.DB.prepare(
      `SELECT a.id, a.subject_type, a.subject_id, a.type, a.body, a.user_id, a.occurred_at,
              u.name AS user_name
         FROM activities a
         LEFT JOIN users u ON u.id = a.user_id
        WHERE a.tenant_id = ?1 AND a.subject_type = ?2 AND a.subject_id = ?3
        ORDER BY a.occurred_at DESC
        LIMIT 100`
    ).bind(tenant_id, subject_type, subject_id).all()
    return c.json(results ?? [])
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

app.post('/api/activities', async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const user = c.get('user')
    const body = await c.req.json<{
      subject_type: string
      subject_id: number
      type: string
      body?: string
    }>()
    if (!ACTIVITY_SUBJECTS.has(body.subject_type)) {
      return c.json({ error: 'invalid subject_type' }, 400)
    }
    if (!Number.isFinite(body.subject_id)) {
      return c.json({ error: 'invalid subject_id' }, 400)
    }
    if (!ACTIVITY_TYPES.has(body.type)) {
      return c.json({ error: 'invalid type' }, 400)
    }
    const result = await c.env.DB.prepare(
      `INSERT INTO activities (tenant_id, subject_type, subject_id, type, body, user_id)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6)`
    ).bind(
      tenant_id,
      body.subject_type,
      body.subject_id,
      body.type,
      body.body ?? null,
      user.id
    ).run()
    return c.json({
      id: result.meta.last_row_id,
      subject_type: body.subject_type,
      subject_id: body.subject_id,
      type: body.type,
      body: body.body ?? null,
      user_id: user.id,
      user_name: user.name,
      occurred_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
    }, 201)
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

// ─── Contacts CRUD (distinct from leads) ────────────────────────────────────

const CONTACT_UPDATABLE = new Set([
  'first_name', 'last_name', 'email', 'phone', 'company', 'address', 'tags', 'custom_fields',
])

app.get('/api/contacts', async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const { results } = await c.env.DB.prepare(
      'SELECT * FROM contacts WHERE tenant_id = ?1 ORDER BY created_at DESC'
    ).bind(tenant_id).all()
    return c.json(results ?? [])
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

app.post('/api/contacts', async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const body = await c.req.json<{
      first_name: string
      last_name?: string
      email?: string
      phone?: string
      company?: string
      address?: string
    }>()
    if (!body.first_name) return c.json({ error: 'first_name is required' }, 400)

    const result = await c.env.DB.prepare(
      `INSERT INTO contacts (tenant_id, first_name, last_name, email, phone, company, address)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
    ).bind(
      tenant_id,
      body.first_name,
      body.last_name ?? null,
      body.email ?? null,
      body.phone ?? null,
      body.company ?? null,
      body.address ?? null
    ).run()

    return c.json({
      id: result.meta.last_row_id,
      tenant_id,
      first_name: body.first_name,
      last_name: body.last_name ?? null,
      email: body.email ?? null,
      phone: body.phone ?? null,
      company: body.company ?? null,
      address: body.address ?? null,
    }, 201)
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

app.patch('/api/contacts/:id', async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const contactId = Number(c.req.param('id'))
    if (!Number.isFinite(contactId)) return c.json({ error: 'invalid id' }, 400)

    const body = await c.req.json<Record<string, unknown>>()
    const fields: string[] = []
    const values: unknown[] = []
    let i = 1
    for (const [k, v] of Object.entries(body)) {
      if (v === undefined) continue
      if (!CONTACT_UPDATABLE.has(k)) return c.json({ error: `field "${k}" not updatable` }, 400)
      fields.push(`${k} = ?${i++}`)
      values.push(v)
    }
    if (fields.length === 0) return c.json({ error: 'no fields to update' }, 400)

    values.push(tenant_id, contactId)
    const result = await c.env.DB.prepare(
      `UPDATE contacts SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE tenant_id = ?${i++} AND id = ?${i++}`
    ).bind(...values).run()

    if (result.meta.changes === 0) return c.json({ error: 'not found' }, 404)
    return c.json({ ok: true })
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

app.delete('/api/contacts/:id', async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const contactId = Number(c.req.param('id'))
    if (!Number.isFinite(contactId)) return c.json({ error: 'invalid id' }, 400)

    const result = await c.env.DB.prepare(
      'DELETE FROM contacts WHERE tenant_id = ?1 AND id = ?2'
    ).bind(tenant_id, contactId).run()

    if (result.meta.changes === 0) return c.json({ error: 'not found' }, 404)
    return c.json({ ok: true })
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

// ─── Pipeline Stages CRUD (add + delete; rename deferred to M2) ─────────────

app.get('/api/pipeline-stages', async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const { results } = await c.env.DB.prepare(
      'SELECT id, name, position FROM pipeline_stages WHERE tenant_id = ?1 ORDER BY position ASC, id ASC'
    ).bind(tenant_id).all()
    return c.json(results ?? [])
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

app.post('/api/pipeline-stages', requireRole(['owner', 'admin']), async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const body = await c.req.json<{ name: string }>()
    const name = (body.name ?? '').trim()
    if (!name) return c.json({ error: 'name is required' }, 400)

    const existing = await c.env.DB.prepare(
      'SELECT id FROM pipeline_stages WHERE tenant_id = ?1 AND name = ?2'
    ).bind(tenant_id, name).first()
    if (existing) return c.json({ error: 'stage name already exists' }, 409)

    const maxRow = await c.env.DB.prepare(
      'SELECT COALESCE(MAX(position), 0) AS max_pos FROM pipeline_stages WHERE tenant_id = ?1'
    ).bind(tenant_id).first<{ max_pos: number }>()
    const nextPos = (maxRow?.max_pos ?? 0) + 1

    const result = await c.env.DB.prepare(
      'INSERT INTO pipeline_stages (tenant_id, name, position) VALUES (?1, ?2, ?3)'
    ).bind(tenant_id, name, nextPos).run()

    return c.json({ id: result.meta.last_row_id, name, position: nextPos }, 201)
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

app.delete('/api/pipeline-stages/:id', requireRole(['owner', 'admin']), async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const stageId = Number(c.req.param('id'))
    if (!Number.isFinite(stageId)) return c.json({ error: 'invalid id' }, 400)

    const stage = await c.env.DB.prepare(
      'SELECT id, name FROM pipeline_stages WHERE tenant_id = ?1 AND id = ?2'
    ).bind(tenant_id, stageId).first<{ id: number; name: string }>()
    if (!stage) return c.json({ error: 'not found' }, 404)

    const countRow = await c.env.DB.prepare(
      'SELECT COUNT(*) AS n FROM pipeline_stages WHERE tenant_id = ?1'
    ).bind(tenant_id).first<{ n: number }>()
    if ((countRow?.n ?? 0) <= 1) {
      return c.json({ error: 'cannot delete the last pipeline stage' }, 409)
    }

    const leadCount = await c.env.DB.prepare(
      'SELECT COUNT(*) AS n FROM leads WHERE tenant_id = ?1 AND status = ?2'
    ).bind(tenant_id, stage.name).first<{ n: number }>()
    const n = leadCount?.n ?? 0
    if (n > 0) {
      return c.json({
        error: `${n} lead(s) still in "${stage.name}" — move them first`,
        count: n,
      }, 409)
    }

    await c.env.DB.prepare(
      'DELETE FROM pipeline_stages WHERE tenant_id = ?1 AND id = ?2'
    ).bind(tenant_id, stageId).run()

    return c.json({ ok: true })
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

app.patch('/api/pipeline-stages/:id', requireRole(['owner', 'admin']), async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const stageId = Number(c.req.param('id'))
    if (!Number.isFinite(stageId)) return c.json({ error: 'invalid id' }, 400)

    const body = await c.req.json<{ name: string }>()
    const newName = (body.name ?? '').trim()
    if (!newName) return c.json({ error: 'name is required' }, 400)

    const stage = await c.env.DB.prepare(
      'SELECT id, name FROM pipeline_stages WHERE tenant_id = ?1 AND id = ?2'
    ).bind(tenant_id, stageId).first<{ id: number; name: string }>()
    if (!stage) return c.json({ error: 'not found' }, 404)

    if (stage.name === newName) return c.json({ ok: true, renamed: false })

    const dup = await c.env.DB.prepare(
      'SELECT id FROM pipeline_stages WHERE tenant_id = ?1 AND name = ?2 AND id != ?3'
    ).bind(tenant_id, newName, stageId).first()
    if (dup) return c.json({ error: 'stage name already exists' }, 409)

    // Coordinated rename: leads.status stores stage NAME, so both writes must
    // land together. DB.batch() runs them in a single transaction.
    await c.env.DB.batch([
      c.env.DB.prepare(
        'UPDATE leads SET status = ?1 WHERE tenant_id = ?2 AND status = ?3'
      ).bind(newName, tenant_id, stage.name),
      c.env.DB.prepare(
        'UPDATE pipeline_stages SET name = ?1 WHERE tenant_id = ?2 AND id = ?3'
      ).bind(newName, tenant_id, stageId),
    ])

    return c.json({ ok: true, renamed: true, old: stage.name, new: newName })
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

// ─── Forms CRUD + Submissions (Phase 19 / H1) ───────────────────────────────

const FORM_FIELD_TYPES = new Set(['text', 'textarea', 'number', 'select'])
const FORM_UPDATABLE = new Set(['name', 'description', 'fields', 'active'])

type FormField = {
  name: string
  label: string
  type: string
  required?: boolean
  options?: string[]
}

function validateFields(raw: unknown): { ok: true; fields: FormField[] } | { ok: false; error: string } {
  if (!Array.isArray(raw)) return { ok: false, error: 'fields must be an array' }
  if (raw.length === 0) return { ok: false, error: 'fields must have at least one entry' }
  const seen = new Set<string>()
  const out: FormField[] = []
  for (const f of raw) {
    if (!f || typeof f !== 'object') return { ok: false, error: 'each field must be an object' }
    const ff = f as Record<string, unknown>
    const name = typeof ff.name === 'string' ? ff.name.trim() : ''
    const label = typeof ff.label === 'string' ? ff.label.trim() : ''
    const type = typeof ff.type === 'string' ? ff.type : ''
    if (!name || !label) return { ok: false, error: 'each field needs name and label' }
    if (!FORM_FIELD_TYPES.has(type)) return { ok: false, error: `invalid field type: ${type}` }
    if (seen.has(name)) return { ok: false, error: `duplicate field name: ${name}` }
    seen.add(name)
    const field: FormField = {
      name,
      label,
      type,
      required: ff.required === true,
    }
    if (type === 'select') {
      if (!Array.isArray(ff.options) || ff.options.length === 0) {
        return { ok: false, error: `select field "${name}" needs options` }
      }
      field.options = (ff.options as unknown[])
        .filter((o): o is string => typeof o === 'string' && o.trim() !== '')
        .map(o => o.trim())
      if (field.options.length === 0) {
        return { ok: false, error: `select field "${name}" needs at least one non-empty option` }
      }
    }
    out.push(field)
  }
  return { ok: true, fields: out }
}

app.get('/api/forms', async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const { results } = await c.env.DB.prepare(
      'SELECT id, name, description, fields, active, created_at FROM forms WHERE tenant_id = ?1 ORDER BY created_at DESC'
    ).bind(tenant_id).all()
    const rows = (results ?? []) as { fields: string }[]
    return c.json(rows.map(r => ({ ...r, fields: JSON.parse(r.fields) })))
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

app.post('/api/forms', async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const body = await c.req.json<{
      name: string
      description?: string
      fields: unknown
    }>()
    const name = (body.name ?? '').trim()
    if (!name) return c.json({ error: 'name is required' }, 400)

    const v = validateFields(body.fields)
    if (!v.ok) return c.json({ error: v.error }, 400)

    const result = await c.env.DB.prepare(
      'INSERT INTO forms (tenant_id, name, description, fields) VALUES (?1, ?2, ?3, ?4)'
    ).bind(tenant_id, name, body.description ?? null, JSON.stringify(v.fields)).run()

    return c.json({
      id: result.meta.last_row_id,
      name,
      description: body.description ?? null,
      fields: v.fields,
      active: 1,
    }, 201)
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

app.patch('/api/forms/:id', async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const formId = Number(c.req.param('id'))
    if (!Number.isFinite(formId)) return c.json({ error: 'invalid id' }, 400)

    const body = await c.req.json<Record<string, unknown>>()
    const fields: string[] = []
    const values: unknown[] = []
    let i = 1
    for (const [k, v] of Object.entries(body)) {
      if (v === undefined) continue
      if (!FORM_UPDATABLE.has(k)) return c.json({ error: `field "${k}" not updatable` }, 400)
      if (k === 'fields') {
        const val = validateFields(v)
        if (!val.ok) return c.json({ error: val.error }, 400)
        fields.push(`${k} = ?${i++}`)
        values.push(JSON.stringify(val.fields))
      } else {
        fields.push(`${k} = ?${i++}`)
        values.push(v)
      }
    }
    if (fields.length === 0) return c.json({ error: 'no fields to update' }, 400)

    values.push(tenant_id, formId)
    const result = await c.env.DB.prepare(
      `UPDATE forms SET ${fields.join(', ')} WHERE tenant_id = ?${i++} AND id = ?${i++}`
    ).bind(...values).run()

    if (result.meta.changes === 0) return c.json({ error: 'not found' }, 404)
    return c.json({ ok: true })
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

app.delete('/api/forms/:id', async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const formId = Number(c.req.param('id'))
    if (!Number.isFinite(formId)) return c.json({ error: 'invalid id' }, 400)

    const result = await c.env.DB.prepare(
      'DELETE FROM forms WHERE tenant_id = ?1 AND id = ?2'
    ).bind(tenant_id, formId).run()

    if (result.meta.changes === 0) return c.json({ error: 'not found' }, 404)
    return c.json({ ok: true })
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

// Submit a form. Validates data against the form's field schema.
// If the form has fields named `company` + `contact`, also creates a lead.
app.post('/api/forms/:id/submit', async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const user = c.get('user')
    const formId = Number(c.req.param('id'))
    if (!Number.isFinite(formId)) return c.json({ error: 'invalid id' }, 400)

    const form = await c.env.DB.prepare(
      'SELECT id, fields, active FROM forms WHERE tenant_id = ?1 AND id = ?2'
    ).bind(tenant_id, formId).first<{ id: number; fields: string; active: number }>()
    if (!form) return c.json({ error: 'not found' }, 404)
    if (!form.active) return c.json({ error: 'form is not active' }, 400)

    const body = await c.req.json<{ data: Record<string, unknown> }>()
    const data = body.data ?? {}
    const schema = JSON.parse(form.fields) as FormField[]

    const missing: string[] = []
    for (const f of schema) {
      if (!f.required) continue
      const val = data[f.name]
      if (val === undefined || val === null || (typeof val === 'string' && val.trim() === '')) {
        missing.push(f.label)
      }
    }
    if (missing.length > 0) {
      return c.json({ error: `missing required: ${missing.join(', ')}` }, 400)
    }

    // Optional lead auto-creation
    let leadId: number | null = null
    const company = typeof data.company === 'string' ? data.company.trim() : ''
    const contact = typeof data.contact === 'string' ? data.contact.trim() : ''
    if (company && contact) {
      const leadInsert = await c.env.DB.prepare(
        `INSERT INTO leads (tenant_id, company, contact, location, value, status, description)
         VALUES (?1, ?2, ?3, ?4, ?5, 'New Lead', ?6)`
      ).bind(
        tenant_id,
        company,
        contact,
        typeof data.location === 'string' ? data.location : null,
        typeof data.value === 'string' ? data.value : null,
        `Submitted via form: ${Object.entries(data).map(([k, v]) => `${k}=${String(v)}`).join('; ')}`
      ).run()
      leadId = leadInsert.meta.last_row_id as number
    }

    const subInsert = await c.env.DB.prepare(
      `INSERT INTO form_submissions (tenant_id, form_id, data, submitted_by, lead_id)
       VALUES (?1, ?2, ?3, ?4, ?5)`
    ).bind(tenant_id, formId, JSON.stringify(data), user.id, leadId).run()

    return c.json({
      id: subInsert.meta.last_row_id,
      form_id: formId,
      data,
      lead_id: leadId,
    }, 201)
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

app.get('/api/forms/:id/submissions', async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const formId = Number(c.req.param('id'))
    if (!Number.isFinite(formId)) return c.json({ error: 'invalid id' }, 400)

    const { results } = await c.env.DB.prepare(
      `SELECT id, form_id, data, submitted_by, lead_id, created_at
         FROM form_submissions
        WHERE tenant_id = ?1 AND form_id = ?2
        ORDER BY created_at DESC
        LIMIT 200`
    ).bind(tenant_id, formId).all()

    const rows = (results ?? []) as { data: string }[]
    return c.json(rows.map(r => ({ ...r, data: JSON.parse(r.data) })))
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

// ─── Users (tenant-scoped, read-only for S1) ────────────────────────────────

app.get('/api/users', async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const { results } = await c.env.DB.prepare(
      `SELECT id, email, name, role, status, created_at
         FROM users
        WHERE tenant_id = ?1
        ORDER BY created_at ASC`
    ).bind(tenant_id).all()
    return c.json(results ?? [])
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

// ─── Custom Fields CRUD ─────────────────────────────────────────────────────

const CUSTOM_FIELD_TYPES = new Set(['Text', 'Number', 'Dropdown', 'Date', 'Checkbox'])
const CUSTOM_FIELD_UPDATABLE = new Set(['name', 'type', 'options'])

app.get('/api/custom-fields', async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const { results } = await c.env.DB.prepare(
      'SELECT id, name, type, options FROM custom_fields WHERE tenant_id = ?1 ORDER BY id ASC'
    ).bind(tenant_id).all()
    const rows = (results ?? []) as { options: string | null }[]
    return c.json(rows.map(r => ({ ...r, options: r.options ? JSON.parse(r.options) : null })))
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

app.post('/api/custom-fields', requireRole(['owner', 'admin']), async (c) => {
  try {
    const tenant_id = c.get('tenant_id')

    // Free plan limit: max 5 custom fields per tenant (PRD F-15)
    const countRow = await c.env.DB.prepare(
      'SELECT COUNT(*) AS n FROM custom_fields WHERE tenant_id = ?1'
    ).bind(tenant_id).first<{ n: number }>()
    if ((countRow?.n ?? 0) >= 5) {
      return c.json({ error: 'Free plan limit: maximum 5 custom fields. Remove a field before adding another.' }, 403)
    }

    const body = await c.req.json<{ name: string; type: string; options?: string[] }>()
    const name = (body.name ?? '').trim()
    const type = (body.type ?? '').trim()
    if (!name) return c.json({ error: 'name is required' }, 400)
    if (!CUSTOM_FIELD_TYPES.has(type)) {
      return c.json({ error: `type must be one of: ${[...CUSTOM_FIELD_TYPES].join(', ')}` }, 400)
    }

    let optionsJson: string | null = null
    if (type === 'Dropdown') {
      if (Array.isArray(body.options)) {
        const opts = body.options.map(o => String(o).trim()).filter(Boolean)
        if (opts.length > 0) optionsJson = JSON.stringify(opts)
      }
    } else if (body.options !== undefined) {
      return c.json({ error: 'options only valid for Dropdown type' }, 400)
    }

    const dup = await c.env.DB.prepare(
      'SELECT id FROM custom_fields WHERE tenant_id = ?1 AND name = ?2'
    ).bind(tenant_id, name).first()
    if (dup) return c.json({ error: 'field name already exists' }, 409)

    const result = await c.env.DB.prepare(
      'INSERT INTO custom_fields (tenant_id, name, type, options) VALUES (?1, ?2, ?3, ?4)'
    ).bind(tenant_id, name, type, optionsJson).run()

    return c.json({
      id: result.meta.last_row_id,
      name, type,
      options: optionsJson ? JSON.parse(optionsJson) : null,
    }, 201)
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

app.patch('/api/custom-fields/:id', requireRole(['owner', 'admin']), async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const fieldId = Number(c.req.param('id'))
    if (!Number.isFinite(fieldId)) return c.json({ error: 'invalid id' }, 400)

    const body = await c.req.json<Record<string, unknown>>()

    const current = await c.env.DB.prepare(
      'SELECT id, type FROM custom_fields WHERE tenant_id = ?1 AND id = ?2'
    ).bind(tenant_id, fieldId).first<{ id: number; type: string }>()
    if (!current) return c.json({ error: 'not found' }, 404)
    const effectiveType = typeof body.type === 'string' ? body.type : current.type

    const fields: string[] = []
    const values: unknown[] = []
    let i = 1
    for (const [k, v] of Object.entries(body)) {
      if (v === undefined) continue
      if (!CUSTOM_FIELD_UPDATABLE.has(k)) return c.json({ error: `field "${k}" not updatable` }, 400)
      if (k === 'type' && !CUSTOM_FIELD_TYPES.has(String(v))) {
        return c.json({ error: `type must be one of: ${[...CUSTOM_FIELD_TYPES].join(', ')}` }, 400)
      }
      if (k === 'name' && !String(v).trim()) return c.json({ error: 'name cannot be empty' }, 400)
      if (k === 'options') {
        if (effectiveType !== 'Dropdown') {
          return c.json({ error: 'options only valid for Dropdown type' }, 400)
        }
        const opts = Array.isArray(v) ? (v as unknown[]).map(o => String(o).trim()).filter(Boolean) : []
        fields.push(`options = ?${i++}`)
        values.push(opts.length > 0 ? JSON.stringify(opts) : null)
      } else {
        fields.push(`${k} = ?${i++}`)
        values.push(k === 'name' ? String(v).trim() : v)
      }
    }
    if (fields.length === 0) return c.json({ error: 'no fields to update' }, 400)

    if (body.name) {
      const dup = await c.env.DB.prepare(
        'SELECT id FROM custom_fields WHERE tenant_id = ?1 AND name = ?2 AND id != ?3'
      ).bind(tenant_id, String(body.name).trim(), fieldId).first()
      if (dup) return c.json({ error: 'field name already exists' }, 409)
    }

    values.push(tenant_id, fieldId)
    const result = await c.env.DB.prepare(
      `UPDATE custom_fields SET ${fields.join(', ')} WHERE tenant_id = ?${i++} AND id = ?${i++}`
    ).bind(...values).run()

    if (result.meta.changes === 0) return c.json({ error: 'not found' }, 404)
    return c.json({ ok: true })
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

app.delete('/api/custom-fields/:id', requireRole(['owner', 'admin']), async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const fieldId = Number(c.req.param('id'))
    if (!Number.isFinite(fieldId)) return c.json({ error: 'invalid id' }, 400)

    const result = await c.env.DB.prepare(
      'DELETE FROM custom_fields WHERE tenant_id = ?1 AND id = ?2'
    ).bind(tenant_id, fieldId).run()

    if (result.meta.changes === 0) return c.json({ error: 'not found' }, 404)
    return c.json({ ok: true })
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

// ─── Automations (read + toggle active) ─────────────────────────────────────

app.get('/api/automations', async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const { results } = await c.env.DB.prepare(
      'SELECT id, name, active FROM automations WHERE tenant_id = ?1 ORDER BY id ASC'
    ).bind(tenant_id).all()
    return c.json(results ?? [])
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

app.patch('/api/automations/:id', requireRole(['owner', 'admin']), async (c) => {
  try {
    const tenant_id = c.get('tenant_id')
    const autoId = Number(c.req.param('id'))
    if (!Number.isFinite(autoId)) return c.json({ error: 'invalid id' }, 400)

    const body = await c.req.json<{ active?: boolean; name?: string }>()
    const fields: string[] = []
    const values: unknown[] = []
    let i = 1
    if (typeof body.active === 'boolean') {
      fields.push(`active = ?${i++}`)
      values.push(body.active ? 1 : 0)
    }
    if (typeof body.name === 'string' && body.name.trim()) {
      fields.push(`name = ?${i++}`)
      values.push(body.name.trim())
    }
    if (fields.length === 0) return c.json({ error: 'no fields to update' }, 400)

    values.push(tenant_id, autoId)
    const result = await c.env.DB.prepare(
      `UPDATE automations SET ${fields.join(', ')} WHERE tenant_id = ?${i++} AND id = ?${i++}`
    ).bind(...values).run()

    if (result.meta.changes === 0) return c.json({ error: 'not found' }, 404)
    return c.json({ ok: true })
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

export default app