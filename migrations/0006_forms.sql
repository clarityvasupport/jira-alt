-- 0006_forms.sql — Phase 19 (H1)
CREATE TABLE forms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  fields TEXT NOT NULL,
  active BOOLEAN DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id)
);
CREATE INDEX idx_forms_tenant ON forms(tenant_id);

CREATE TABLE form_submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL,
  form_id INTEGER NOT NULL,
  data TEXT NOT NULL,
  submitted_by TEXT,
  lead_id INTEGER,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  FOREIGN KEY (form_id) REFERENCES forms(id) ON DELETE CASCADE,
  FOREIGN KEY (lead_id) REFERENCES leads(id)
);
CREATE INDEX idx_form_submissions_form ON form_submissions(tenant_id, form_id, created_at);
