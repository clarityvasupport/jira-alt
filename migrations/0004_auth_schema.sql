-- 0004_auth_schema.sql — Phase 1a
-- Adds: users, sessions, contacts, activities, tasks, recurring_plans, audit_log
-- Fixes: lead id=3 status 'Proposal Sent' -> 'Proposal' (align with pipeline_stages)
--
-- NOTE: leads.status stores stage NAME, not FK. Per-tenant stable, but
-- stage renames will need a coordinated UPDATE in Phase 5.

-- ── Users ────────────────────────────────────────────────────────────────
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'staff',      -- 'owner' | 'admin' | 'staff'
  status TEXT NOT NULL DEFAULT 'active',   -- 'active' | 'invited' | 'disabled'
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (tenant_id, email),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id)
);
CREATE INDEX idx_users_tenant ON users(tenant_id);
CREATE INDEX idx_users_email ON users(email);

-- ── Sessions (revocable) ─────────────────────────────────────────────────
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  tenant_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,             -- unix ms
  last_active_at INTEGER NOT NULL,         -- unix ms, throttled update
  idle_expires_at INTEGER NOT NULL,        -- created_at + 7d
  absolute_expires_at INTEGER NOT NULL,    -- created_at + 30d
  user_agent TEXT,
  ip TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id)
);
CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_sessions_absolute_expires ON sessions(absolute_expires_at);

-- ── Contacts ─────────────────────────────────────────────────────────────
CREATE TABLE contacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT,
  email TEXT,
  phone TEXT,
  company TEXT,
  address TEXT,
  tags TEXT,                               -- JSON array
  custom_fields TEXT,                      -- JSON object
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id)
);
CREATE INDEX idx_contacts_tenant ON contacts(tenant_id);
CREATE INDEX idx_contacts_email ON contacts(tenant_id, email);

-- ── Activities (polymorphic subject) ─────────────────────────────────────
CREATE TABLE activities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL,
  subject_type TEXT NOT NULL,              -- 'contact' | 'lead' | 'job'
  subject_id INTEGER NOT NULL,
  type TEXT NOT NULL,                      -- 'call' | 'email' | 'note' | 'stage_change' | 'task'
  body TEXT,
  user_id TEXT,
  occurred_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE INDEX idx_activities_subject ON activities(tenant_id, subject_type, subject_id);
CREATE INDEX idx_activities_tenant ON activities(tenant_id, occurred_at);

-- ── Global Tasks (distinct from job_tasks checklist) ─────────────────────
CREATE TABLE tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL,
  title TEXT NOT NULL,
  due_date DATETIME,
  completed_at DATETIME,
  linked_type TEXT,                        -- 'contact' | 'lead' | 'job' | NULL
  linked_id INTEGER,
  assigned_user_id TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  FOREIGN KEY (assigned_user_id) REFERENCES users(id)
);
CREATE INDEX idx_tasks_tenant ON tasks(tenant_id);
CREATE INDEX idx_tasks_due ON tasks(tenant_id, due_date);
CREATE INDEX idx_tasks_assigned ON tasks(tenant_id, assigned_user_id);

-- ── Recurring Plans ──────────────────────────────────────────────────────
CREATE TABLE recurring_plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL,
  job_template_id INTEGER NOT NULL,
  frequency TEXT NOT NULL,                 -- 'Days' | 'Weeks' | 'Months'
  interval INTEGER NOT NULL DEFAULT 1,
  next_run_at DATETIME NOT NULL,
  end_date DATETIME,
  active INTEGER NOT NULL DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  FOREIGN KEY (job_template_id) REFERENCES jobs(id)
);
CREATE INDEX idx_recurring_next_run ON recurring_plans(active, next_run_at);

-- ── Audit Log (append-only; no UPDATE/DELETE routes) ─────────────────────
CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL,
  user_id TEXT,
  action TEXT NOT NULL,                    -- 'create' | 'update' | 'delete' | 'login' | 'logout'
  entity_type TEXT NOT NULL,               -- 'lead' | 'contact' | 'job' | 'user' | ...
  entity_id TEXT,
  meta TEXT,                               -- JSON
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id)
);
CREATE INDEX idx_audit_tenant ON audit_log(tenant_id, created_at);
CREATE INDEX idx_audit_entity ON audit_log(tenant_id, entity_type, entity_id);

-- ── Fix legacy status from migration 0002 ────────────────────────────────
UPDATE leads SET status = 'Proposal' WHERE status = 'Proposal Sent';
