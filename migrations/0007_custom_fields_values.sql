-- 0007_custom_fields_values.sql — Phase 26 (C1)
-- Adds per-entity custom field values (JSON) and per-field options (JSON array)
ALTER TABLE custom_fields ADD COLUMN options TEXT;
ALTER TABLE leads ADD COLUMN custom_fields TEXT;

-- Dev seed: give the pre-existing Property Type dropdown sensible options
UPDATE custom_fields SET options = '["Office","Retail","Residential","Industrial"]'
 WHERE tenant_id = 'tenant_1' AND name = 'Property Type' AND type = 'Dropdown' AND options IS NULL;
