-- scripts/seed.sql
-- Idempotent seed for 2 tenants. Run AFTER `wrangler d1 migrations apply DB --local`.
-- Uses fixed IDs + INSERT OR REPLACE — re-running is safe.
--
-- NOTE: Corrects inconsistency from migration 0002 — lead 3 was 'Proposal Sent'
-- but pipeline_stages uses 'Proposal'. Re-aligned here.

-- ── Tenant 1: Demo Agency (cleaning / renovation mix) ─────────────────────
INSERT OR REPLACE INTO tenants (id, name) VALUES
  ('tenant_1', 'Demo Agency');

INSERT OR REPLACE INTO leads (id, tenant_id, company, contact, location, value, status, description) VALUES
  (1, 'tenant_1', 'Sparkle Cleaning Co.', 'Sarah Jenkins', 'Austin, TX', '$1,200/mo', 'New Lead', 'Looking for weekly commercial cleaning for a 5,000 sq ft office space.'),
  (2, 'tenant_1', 'Modern Design Studio', 'David Chen', 'Seattle, WA', '$8,500', 'Qualified', 'Full interior renovation for a new downtown office. Needs quote by Friday.'),
  (3, 'tenant_1', 'Elite Renovations', 'Mike Ross', 'Denver, CO', '$15,000', 'Proposal', 'Kitchen and bathroom remodel. Follow up on contract status.');

INSERT OR REPLACE INTO pipeline_stages (id, tenant_id, name, position) VALUES
  (1, 'tenant_1', 'New Lead', 1),
  (2, 'tenant_1', 'Qualified', 2),
  (3, 'tenant_1', 'Proposal', 3),
  (4, 'tenant_1', 'Closed Won', 4);

INSERT OR REPLACE INTO jobs (id, tenant_id, title, client, type, frequency, interval, status, progress) VALUES
  (1, 'tenant_1', 'Deep Clean - Office', 'Sparkle Cleaning Co.', 'Recurring', 'Weeks', 2, 'In Progress', 50);

INSERT OR REPLACE INTO job_tasks (id, job_id, title, completed) VALUES
  (1, 1, 'Initial site visit', 1),
  (2, 1, 'Deep clean main floor', 1),
  (3, 1, 'Clean executive offices', 0);

INSERT OR REPLACE INTO custom_fields (id, tenant_id, name, type) VALUES
  (1, 'tenant_1', 'Property Type', 'Dropdown'),
  (2, 'tenant_1', 'Square Footage', 'Number');

INSERT OR REPLACE INTO automations (id, tenant_id, name, active) VALUES
  (1, 'tenant_1', 'Auto-assign new leads', 1),
  (2, 'tenant_1', 'Send welcome email', 1),
  (3, 'tenant_1', 'Create task on stage change', 0);

-- ── Tenant 2: Interior Design Co. (isolation-test second tenant) ──────────
INSERT OR REPLACE INTO tenants (id, name) VALUES
  ('tenant_2', 'Interior Design Co.');

INSERT OR REPLACE INTO leads (id, tenant_id, company, contact, location, value, status, description) VALUES
  (10, 'tenant_2', 'Beacon Hill Townhome', 'Priya Kapoor', 'Boston, MA', '$22,000', 'New Lead', 'Full interior design for a 3,200 sq ft townhome. Wants mood board by end of month.'),
  (11, 'tenant_2', 'The Kessler Loft', 'Marcus Kessler', 'Brooklyn, NY', '$18,500', 'Qualified', 'Loft renovation — open plan kitchen, custom shelving, lighting redesign.'),
  (12, 'tenant_2', 'Oaks Family Residence', 'Elena Oaks', 'Portland, OR', '$9,750', 'Proposal', 'Living room and primary suite refresh. Budget-conscious, wants phased timeline.');

INSERT OR REPLACE INTO pipeline_stages (id, tenant_id, name, position) VALUES
  (10, 'tenant_2', 'New Lead', 1),
  (11, 'tenant_2', 'Qualified', 2),
  (12, 'tenant_2', 'Proposal', 3),
  (13, 'tenant_2', 'Closed Won', 4);

INSERT OR REPLACE INTO jobs (id, tenant_id, title, client, type, frequency, interval, status, progress) VALUES
  (10, 'tenant_2', 'Site Measurement — Beacon Hill', 'Beacon Hill Townhome', 'One-time', NULL, NULL, 'Pending', 0),
  (11, 'tenant_2', 'Weekly Vendor Sync', 'Interior Design Co.', 'Recurring', 'Weeks', 1, 'In Progress', 33);

INSERT OR REPLACE INTO job_tasks (id, job_id, title, completed) VALUES
  (10, 10, 'Confirm access time with client', 0),
  (11, 11, 'Review vendor deliverables', 1),
  (12, 11, 'Update project tracker', 0),
  (13, 11, 'Email weekly summary', 0);

INSERT OR REPLACE INTO custom_fields (id, tenant_id, name, type) VALUES
  (10, 'tenant_2', 'Property Type', 'Dropdown');

INSERT OR REPLACE INTO automations (id, tenant_id, name, active) VALUES
  (10, 'tenant_2', 'Auto-assign new leads', 1);
