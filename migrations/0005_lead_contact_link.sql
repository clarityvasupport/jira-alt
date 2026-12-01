-- 0005_lead_contact_link.sql — Phase 15 (K)
-- Link leads to contacts (nullable; legacy leads keep free-text contact field)
ALTER TABLE leads ADD COLUMN contact_id INTEGER;
CREATE INDEX IF NOT EXISTS idx_leads_contact ON leads(tenant_id, contact_id);
