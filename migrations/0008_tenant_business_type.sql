-- 0008_tenant_business_type.sql — Tenant Onboarding
-- Adds business_type column to tenants so new registrations can record
-- the tenant's business type (Cleaning / Renovation / Design / Other).
ALTER TABLE tenants ADD COLUMN business_type TEXT;
