import { Hono } from 'hono'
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

// ─── Auth routes (public — register / login) ────────────────────────────────

app.post('/api/auth/register', async (c) => {
  try {
    const { email, password, name } = await c.req.json<{
      email: string
      password: string
      name: string
    }>()

    if (!email || !password || !name) {
      return c.json({ error: 'email, password, and name are required' }, 400)
    }

    const secret = resolveSecret(c.env)

    const { results: existing } = await c.env.DB.prepare(
      'SELECT id FROM users WHERE email = ?1'
    ).bind(email).all()

    if (existing && existing.length > 0) {
      return c.json({ error: 'User already exists' }, 409)
    }

    // Default tenant until tenant selection/onboarding is wired (Phase 5)
    const tenantId = 'tenant_1'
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
    return c.json(results)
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
  'company', 'contact', 'location', 'value', 'status', 'description', 'contact_id',
])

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

    const status = body.status ?? 'New Lead'
    const result = await c.env.DB.prepare(
      `INSERT INTO leads (tenant_id, company, contact, location, value, status, description, contact_id)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`
    ).bind(
      tenant_id,
      body.company,
      body.contact,
      body.location ?? null,
      body.value ?? null,
      status,
      body.description ?? null,
      body.contact_id ?? null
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
      fields.push(`${k} = ?${i++}`)
      values.push(v)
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

app.post('/api/pipeline-stages', async (c) => {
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

app.delete('/api/pipeline-stages/:id', async (c) => {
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

app.patch('/api/pipeline-stages/:id', async (c) => {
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

export default app