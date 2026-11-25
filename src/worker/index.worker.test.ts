import { describe, it, expect, beforeEach } from 'vitest'
import app from './index'

type D1Prepared = {
  bind: (...args: unknown[]) => D1Prepared
  all: () => Promise<{ results: unknown[] }>
  run: () => Promise<{ meta?: unknown }>
  first: () => Promise<unknown | null>
}

type D1Mock = {
  prepare: (sql: string) => D1Prepared
}

interface MockUser {
  id: string
  tenant_id: string
  email: string
  password_hash: string
  name: string
  role: string
  status: string
}

interface MockSession {
  id: string
  user_id: string
  tenant_id: string
  created_at: number
  last_active_at: number
  idle_expires_at: number
  absolute_expires_at: number
  user_agent?: string | null
  ip?: string | null
}

interface MockLead {
  id: number
  tenant_id: string
  company: string
}

interface MockJob {
  id: number
  tenant_id: string
  title: string
}

const EMPTY = { results: [] } as { results: unknown[] }

function prepared(overrides: Partial<{
  all: () => Promise<{ results: unknown[] }>
  run: () => Promise<{ meta?: unknown }>
  first: () => Promise<unknown | null>
}> = {}): D1Prepared {
  return {
    bind: () => prepared(),
    all: overrides.all ?? (() => Promise.resolve(EMPTY)),
    run: overrides.run ?? (() => Promise.resolve({})),
    first: overrides.first ?? (() => Promise.resolve(null)),
  }
}

function createMockD1(): D1Mock {
  const users: Record<string, MockUser> = {}
  const sessions: Record<string, MockSession> = {}
  const leads: MockLead[] = []
  const jobs: MockJob[] = []

  users['usr_demo1'] = {
    id: 'usr_demo1', tenant_id: 'tenant_1', email: 'demo1@example.test',
    password_hash: 'pbkdf2$sha256$100000$758d90382958a0256a1f84ec0f1859c6$b930505ccceaa73253eaee6d62e60fb79edb64590a9c2558eaebc83a7d9239c1',
    name: 'Demo Owner 1', role: 'owner', status: 'active',
  }
  users['usr_demo2'] = {
    id: 'usr_demo2', tenant_id: 'tenant_2', email: 'demo2@example.test',
    password_hash: 'pbkdf2$sha256$100000$2c36106836b362d2d98f2eb2c9f28dcc$db7495192b9a8e802f0533faf7df476ee7a1320a0b1c535c8484e36ddc0fd636',
    name: 'Demo Owner 2', role: 'owner', status: 'active',
  }

  leads.push(
    { id: 1, tenant_id: 'tenant_1', company: 'Sparkle Cleaning Co.' },
    { id: 2, tenant_id: 'tenant_1', company: 'Modern Design Studio' },
    { id: 3, tenant_id: 'tenant_1', company: 'Elite Renovations' },
    { id: 10, tenant_id: 'tenant_2', company: 'Beacon Hill Townhome' },
    { id: 11, tenant_id: 'tenant_2', company: 'The Kessler Loft' },
    { id: 12, tenant_id: 'tenant_2', company: 'Oaks Family Residence' }
  )

  jobs.push(
    { id: 1, tenant_id: 'tenant_1', title: 'Deep Clean - Office' },
    { id: 10, tenant_id: 'tenant_2', title: 'Site Measurement — Beacon Hill' }
  )

  const db: D1Mock = {
    prepare: (sql: string): D1Prepared => {
      const norm = sql.trim().replace(/\s+/g, ' ')

      // ── Login: SELECT user by email ──
      if (norm.startsWith("SELECT id, tenant_id, email, password_hash, name, role, status FROM users WHERE email = ?1")) {
        return {
          bind: (...args: unknown[]) => {
            const email = args[0] as string
            const user = Object.values(users).find((u) => u.email === email)
            return prepared({
              all: () => Promise.resolve({ results: user ? [user] : [] }),
              first: () => Promise.resolve(user || null),
            })
          },
          all: () => Promise.resolve(EMPTY),
          run: () => Promise.resolve({}),
          first: () => Promise.resolve(null),
        }
      }

      // ── Register: CHECK existing user by email ──
      if (norm.startsWith('SELECT id FROM users WHERE email = ?1')) {
        return {
          bind: (...args: unknown[]) => {
            const email = args[0] as string
            const user = Object.values(users).find((u) => u.email === email)
            return prepared({
              all: () => Promise.resolve({ results: user ? [{ id: user.id }] : [] }),
              first: () => Promise.resolve(user || null),
            })
          },
          all: () => Promise.resolve(EMPTY),
          run: () => Promise.resolve({}),
          first: () => Promise.resolve(null),
        }
      }

      // ── Auth middleware: VALIDATE SESSION ──
      if (norm.includes('FROM sessions s JOIN users u ON u.id = s.user_id')) {
        return {
          bind: (...args: unknown[]) => {
            const sessionId = args[0] as string
            const now = Date.now()
            const session = sessions[sessionId]
            const user = session ? users[session.user_id] : null
            if (session && session.absolute_expires_at > now && session.idle_expires_at > now && user) {
              return prepared({
                all: () => Promise.resolve({
                  results: [{
                    session_id: session.id, user_id: session.user_id, tenant_id: session.tenant_id,
                    email: user.email, name: user.name, role: user.role, user_status: user.status,
                  }],
                }),
                first: () => Promise.resolve(null),
              })
            }
            return prepared({
              all: () => Promise.resolve(EMPTY),
            })
          },
          all: () => Promise.resolve(EMPTY),
          run: () => Promise.resolve({}),
          first: () => Promise.resolve(null),
        }
      }

      // ── Register: INSERT INTO users ──
      if (norm.startsWith('INSERT INTO users')) {
        return {
          bind: (...args: unknown[]) => {
            const [id, tenantId, email, passwordHash, name, role, status] = args as [string, string, string, string, string, string, string]
            users[id as string] = {
              id, tenant_id: tenantId, email, password_hash: passwordHash, name, role, status,
            }
            return prepared({
              run: () => Promise.resolve({ meta: { changes: 1 } }),
            })
          },
          all: () => Promise.resolve(EMPTY),
          run: () => Promise.resolve({}),
          first: () => Promise.resolve(null),
        }
      }

      // ── Create session: INSERT INTO sessions ──
      if (norm.startsWith('INSERT INTO sessions')) {
        return {
          bind: (...args: unknown[]) => {
            // SQL uses ?4 twice (created_at + last_active_at), so 8 bind values map to 9 columns
            const [id, userId, tenantId, createdAt, idleExp, absExp] = args as [string, string, string, number, number, number]
            sessions[id as string] = {
              id, user_id: userId, tenant_id: tenantId,
              created_at: createdAt, last_active_at: createdAt,
              idle_expires_at: idleExp, absolute_expires_at: absExp,
            }
            return prepared({
              run: () => Promise.resolve({ meta: { changes: 1 } }),
            })
          },
          all: () => Promise.resolve(EMPTY),
          run: () => Promise.resolve({}),
          first: () => Promise.resolve(null),
        }
      }

      // ── Logout: DELETE FROM sessions ──
      if (norm.startsWith('DELETE FROM sessions')) {
        return {
          bind: (...args: unknown[]) => {
            const sessionId = args[0] as string
            delete sessions[sessionId]
            return prepared({
              run: () => Promise.resolve({ meta: { changes: 1 } }),
            })
          },
          all: () => Promise.resolve(EMPTY),
          run: () => Promise.resolve({}),
          first: () => Promise.resolve(null),
        }
      }

      // ── SELECT leads (tenant-scoped) ──
      if (norm.startsWith('SELECT * FROM leads WHERE tenant_id = ?1')) {
        return {
          bind: (...args: unknown[]) => {
            const tenantId = args[0] as string
            return prepared({
              all: () => Promise.resolve({ results: leads.filter((l) => l.tenant_id === tenantId) }),
            })
          },
          all: () => Promise.resolve(EMPTY),
          run: () => Promise.resolve({}),
          first: () => Promise.resolve(null),
        }
      }

      // ── SELECT jobs (tenant-scoped) ──
      if (norm.startsWith('SELECT * FROM jobs WHERE tenant_id = ?1')) {
        return {
          bind: (...args: unknown[]) => {
            const tenantId = args[0] as string
            return prepared({
              all: () => Promise.resolve({ results: jobs.filter((j) => j.tenant_id === tenantId) }),
            })
          },
          all: () => Promise.resolve(EMPTY),
          run: () => Promise.resolve({}),
          first: () => Promise.resolve(null),
        }
      }

      // ── SELECT job_tasks ──
      if (norm.startsWith('SELECT * FROM job_tasks WHERE job_id = ?1')) {
        return {
          bind: () => prepared({
            all: () => Promise.resolve(EMPTY),
          }),
          all: () => Promise.resolve(EMPTY),
          run: () => Promise.resolve({}),
          first: () => Promise.resolve(null),
        }
      }

      return prepared()
    },
  }

  return db
}

type Bindings = {
  DB: D1Mock
  SESSION_SECRET?: string
}

const SESSION_SECRET = 'test-secret-do-not-use-in-production'

async function req(
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
  db?: D1Mock
) {
  const init: RequestInit = { method, headers }
  if (body) {
    init.headers = { ...init.headers, 'Content-Type': 'application/json' }
    init.body = JSON.stringify(body)
  }
  const env: Bindings = { DB: db ?? createMockD1(), SESSION_SECRET }
  return app.fetch(
    new Request(`http://localhost${path}`, init),
    env,
    undefined
  )
}

async function extractSetCookie(res: Response): Promise<string | null> {
  const cookie = res.headers.get('Set-Cookie')
  if (!cookie) return null
  // Extract just "session_id=<value>" from "session_id=<value>; HttpOnly; ..."
  const match = cookie.match(/session_id=([^;]+)/)
  return match ? `session_id=${match[1]}` : null
}

describe('Auth + Tenant Isolation (worker)', () => {
  let db: D1Mock

  beforeEach(() => {
    db = createMockD1()
  })

  it('rejects unauthenticated access to /api/leads', async () => {
    const res = await req('GET', '/api/leads', undefined, {}, db)
    expect(res.status).toBe(401)
    const json = await res.json()
    expect(json.error).toBe('Unauthorized')
  })

  it('rejects unauthenticated access to /api/jobs', async () => {
    const res = await req('GET', '/api/jobs', undefined, {}, db)
    expect(res.status).toBe(401)
  })

  it('rejects registration with missing fields', async () => {
    const res = await req('POST', '/api/auth/register', { email: 'a@b.com' }, {}, db)
    expect(res.status).toBe(400)
  })

  it('rejects login with missing fields', async () => {
    const res = await req('POST', '/api/auth/login', { email: 'a@b.com' }, {}, db)
    expect(res.status).toBe(400)
  })

  it('rejects login with invalid credentials', async () => {
    const res = await req('POST', '/api/auth/login', {
      email: 'nonexistent@example.test', password: 'wrong',
    }, {}, db)
    expect(res.status).toBe(401)
  })

  it('rejects login with wrong password', async () => {
    const res = await req('POST', '/api/auth/login', {
      email: 'demo1@example.test', password: 'wrongpassword',
    }, {}, db)
    expect(res.status).toBe(401)
  })

  it('successfully registers a new user and returns session cookie', async () => {
    const res = await req('POST', '/api/auth/register', {
      email: 'newuser@example.test', password: 'securepass123', name: 'New User',
    }, {}, db)
    expect(res.status).toBe(201)
    const json = await res.json()
    expect(json.user.email).toBe('newuser@example.test')
    expect(json.user.role).toBe('owner')
    const cookie = await extractSetCookie(res)
    expect(cookie).toBeTruthy()
    // Verify cookie attributes on the raw Set-Cookie header
    const rawCookie = res.headers.get('Set-Cookie')
    expect(rawCookie).toContain('HttpOnly')
    expect(rawCookie).toContain('SameSite=Lax')
    expect(rawCookie).toContain('Path=/')
  })

  it('rejects duplicate registration', async () => {
    await req('POST', '/api/auth/register', {
      email: 'dup@example.test', password: 'securepass123', name: 'Dup User',
    }, {}, db)
    const res = await req('POST', '/api/auth/register', {
      email: 'dup@example.test', password: 'securepass123', name: 'Dup User 2',
    }, {}, db)
    expect(res.status).toBe(409)
  })

  it('successfully logs in and returns session cookie', async () => {
    const res = await req('POST', '/api/auth/login', {
      email: 'demo1@example.test', password: 'demo1234',
    }, {}, db)
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.user.email).toBe('demo1@example.test')
    expect(json.user.tenant_id).toBe('tenant_1')
    const cookie = await extractSetCookie(res)
    expect(cookie).toBeTruthy()
  })

  it('allows authenticated access to /api/leads with session cookie', async () => {
    const loginRes = await req('POST', '/api/auth/login', {
      email: 'demo1@example.test', password: 'demo1234',
    }, {}, db)
    expect(loginRes.status).toBe(200)
    const cookie = await extractSetCookie(loginRes)
    expect(cookie).toBeTruthy()

    const res = await req('GET', '/api/leads', undefined, { Cookie: cookie! }, db)
    expect(res.status).toBe(200)
    const json = (await res.json()) as { tenant_id: string }[]
    expect(Array.isArray(json)).toBe(true)
    json.forEach((lead) => { expect(lead.tenant_id).toBe('tenant_1') })
  })

  it('enforces tenant isolation — tenant_2 cannot see tenant_1 leads', async () => {
    const loginRes = await req('POST', '/api/auth/login', {
      email: 'demo2@example.test', password: 'demo1234',
    }, {}, db)
    expect(loginRes.status).toBe(200)
    const cookie = await extractSetCookie(loginRes)
    expect(cookie).toBeTruthy()

    const res = await req('GET', '/api/leads', undefined, { Cookie: cookie! }, db)
    expect(res.status).toBe(200)
    const json = (await res.json()) as { tenant_id: string }[]
    expect(Array.isArray(json)).toBe(true)
    json.forEach((lead) => { expect(lead.tenant_id).toBe('tenant_2') })
    const tenant1Leads = json.filter((lead) => lead.tenant_id === 'tenant_1')
    expect(tenant1Leads.length).toBe(0)
  })

  it('allows logout and clears session', async () => {
    const loginRes = await req('POST', '/api/auth/login', {
      email: 'demo1@example.test', password: 'demo1234',
    }, {}, db)
    const cookie = await extractSetCookie(loginRes)
    expect(cookie).toBeTruthy()

    const res = await req('POST', '/api/auth/logout', undefined, { Cookie: cookie! }, db)
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.ok).toBe(true)
    const clearCookie = res.headers.get('Set-Cookie')
    expect(clearCookie).toContain('Max-Age=0')
  })

  it('rejects access after logout', async () => {
    const loginRes = await req('POST', '/api/auth/login', {
      email: 'demo1@example.test', password: 'demo1234',
    }, {}, db)
    const cookie = await extractSetCookie(loginRes)
    expect(cookie).toBeTruthy()

    await req('POST', '/api/auth/logout', undefined, { Cookie: cookie! }, db)

    const res = await req('GET', '/api/leads', undefined, { Cookie: cookie! }, db)
    expect(res.status).toBe(401)
  })

  it('returns current user from /api/auth/me', async () => {
    const loginRes = await req('POST', '/api/auth/login', {
      email: 'demo1@example.test', password: 'demo1234',
    }, {}, db)
    const cookie = await extractSetCookie(loginRes)
    expect(cookie).toBeTruthy()

    const res = await req('GET', '/api/auth/me', undefined, { Cookie: cookie! }, db)
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.user.email).toBe('demo1@example.test')
    expect(json.user.tenant_id).toBe('tenant_1')
  })
})
