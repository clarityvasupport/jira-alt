import { describe, it, expect, beforeEach } from 'vitest'
import app from './index'
import { signSessionCookie } from '../lib/auth'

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

interface MockCustomField {
  id: number
  tenant_id: string
  name: string
  type: string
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

function createMockD1(): { db: D1Mock; sessions: Record<string, MockSession> } {
  const users: Record<string, MockUser> = {}
  const sessions: Record<string, MockSession> = {}
  const leads: MockLead[] = []
  const jobs: MockJob[] = []
  const customFields: MockCustomField[] = []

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
  // Staff user for role enforcement tests
  users['usr_staff1'] = {
    id: 'usr_staff1', tenant_id: 'tenant_1', email: 'staff1@example.test',
    password_hash: 'pbkdf2$sha256$100000$saltstaff$hashstaff',
    name: 'Staff User 1', role: 'staff', status: 'active',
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

      // ── Register: INSERT INTO tenants ──
      if (norm.startsWith('INSERT INTO tenants')) {
        return {
          bind: () => prepared(),
          all: () => Promise.resolve(EMPTY),
          run: () => Promise.resolve({ meta: { changes: 1 } }),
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

      // ── SELECT COUNT custom_fields (plan limit check) ──
      if (norm.startsWith('SELECT COUNT(*) AS n FROM custom_fields WHERE tenant_id = ?1')) {
        return {
          bind: (...args: unknown[]) => {
            const tenantId = args[0] as string
            const n = customFields.filter((f) => f.tenant_id === tenantId).length
            return prepared({
              first: () => Promise.resolve({ n }),
            })
          },
          all: () => Promise.resolve(EMPTY),
          run: () => Promise.resolve({}),
          first: () => Promise.resolve(null),
        }
      }

      // ── SELECT custom_fields by name (dup check) ──
      if (norm.startsWith('SELECT id FROM custom_fields WHERE tenant_id = ?1 AND name = ?2')) {
        return {
          bind: (...args: unknown[]) => {
            const tenantId = args[0] as string
            const name = args[1] as string
            const existing = customFields.find((f) => f.tenant_id === tenantId && f.name === name)
            return prepared({
              first: () => Promise.resolve(existing || null),
            })
          },
          all: () => Promise.resolve(EMPTY),
          run: () => Promise.resolve({}),
          first: () => Promise.resolve(null),
        }
      }

      // ── INSERT INTO custom_fields ──
      if (norm.startsWith('INSERT INTO custom_fields')) {
        return {
          bind: (...args: unknown[]) => {
            const [tenantId, name, type] = args as [string, string, string]
            const id = customFields.length + 1
            customFields.push({ id, tenant_id: tenantId, name, type })
            return prepared({
              run: () => Promise.resolve({ meta: { last_row_id: id, changes: 1 } }),
            })
          },
          all: () => Promise.resolve(EMPTY),
          run: () => Promise.resolve({}),
          first: () => Promise.resolve(null),
        }
      }

      // ── UPDATE automations (toggle active) ──
      if (norm.startsWith('UPDATE automations SET')) {
        return {
          bind: () => prepared({
            run: () => Promise.resolve({ meta: { changes: 1 } }),
          }),
          all: () => Promise.resolve(EMPTY),
          run: () => Promise.resolve({ meta: { changes: 1 } }),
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

  return { db, sessions }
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
  db?: D1Mock | { db: D1Mock; sessions: Record<string, MockSession> }
) {
  const init: RequestInit = { method, headers }
  if (body) {
    init.headers = { ...init.headers, 'Content-Type': 'application/json' }
    init.body = JSON.stringify(body)
  }
  const dbInstance = db && 'db' in db ? db.db : db
  const env: Bindings = { DB: dbInstance ?? createMockD1().db, SESSION_SECRET }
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
  let sessions: Record<string, MockSession>

  beforeEach(() => {
    const mock = createMockD1()
    db = mock.db
    sessions = mock.sessions
  })

  /** Create a signed session cookie for a given user id. */
  async function createSessionForUser(userId: string): Promise<string> {
    const now = Date.now()
    const sessionId = `sess_test_${userId}`
    sessions[sessionId] = {
      id: sessionId,
      user_id: userId,
      tenant_id: 'tenant_1',
      created_at: now,
      last_active_at: now,
      idle_expires_at: now + 7 * 24 * 60 * 60 * 1000,
      absolute_expires_at: now + 30 * 24 * 60 * 60 * 1000,
    }
    const signed = await signSessionCookie(sessionId, 'test-secret-do-not-use-in-production')
    return `session_id=${signed}`
  }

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
      business_type: 'Cleaning',
    }, {}, db)
    expect(res.status).toBe(201)
    const json = await res.json()
    expect(json.user.email).toBe('newuser@example.test')
    expect(json.user.role).toBe('owner')
    expect(json.tenant.business_type).toBe('Cleaning')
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
      business_type: 'Cleaning',
    }, {}, db)
    const res = await req('POST', '/api/auth/register', {
      email: 'dup@example.test', password: 'securepass123', name: 'Dup User 2',
      business_type: 'Cleaning',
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

  // ─── Role enforcement tests ───

  it('rejects staff creating custom field (403 insufficient role)', async () => {
    const cookie = await createSessionForUser('usr_staff1')
    const res = await req('POST', '/api/custom-fields', {
      name: 'Property Type',
      type: 'Dropdown',
    }, { Cookie: cookie }, db)
    expect(res.status).toBe(403)
    const json = await res.json()
    expect(json.error).toContain('Forbidden')
  })

  it('allows owner creating custom field (201)', async () => {
    const cookie = await createSessionForUser('usr_demo1')
    const res = await req('POST', '/api/custom-fields', {
      name: 'Property Type',
      type: 'Dropdown',
    }, { Cookie: cookie }, db)
    expect(res.status).toBe(201)
    const json = await res.json()
    expect(json.name).toBe('Property Type')
    expect(json.type).toBe('Dropdown')
  })

  it('rejects staff toggling automation (403 insufficient role)', async () => {
    const cookie = await createSessionForUser('usr_staff1')
    const res = await req('PATCH', '/api/automations/1', {
      active: false,
    }, { Cookie: cookie }, db)
    expect(res.status).toBe(403)
  })

  it('allows owner toggling automation (200)', async () => {
    const cookie = await createSessionForUser('usr_demo1')
    const res = await req('PATCH', '/api/automations/1', {
      active: false,
    }, { Cookie: cookie }, db)
    expect(res.status).toBe(200)
  })

  // ─── Free plan limit tests (max 5 custom fields) ───

  it('rejects 6th custom field (403 plan limit)', async () => {
    const cookie = await createSessionForUser('usr_demo1')
    // Create 5 custom fields (owner can create)
    for (let i = 1; i <= 5; i++) {
      const res = await req('POST', '/api/custom-fields', {
        name: `Field ${i}`,
        type: 'Text',
      }, { Cookie: cookie }, db)
      expect(res.status).toBe(201)
    }
    // 6th field should be rejected
    const res = await req('POST', '/api/custom-fields', {
      name: 'Field 6',
      type: 'Text',
    }, { Cookie: cookie }, db)
    expect(res.status).toBe(403)
    const json = await res.json()
    expect(json.error).toContain('Free plan limit')
  })
})
