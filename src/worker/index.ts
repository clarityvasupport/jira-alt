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
  } catch (e: unknown) {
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
  } catch (e: unknown) {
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
  } catch (e: unknown) {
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
  } catch (e: unknown) {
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
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : String(e)
    return c.json({ error: message }, 500)
  }
})

export default app