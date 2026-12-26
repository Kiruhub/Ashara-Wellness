-- Run once after migrations to make AuditLog append-only at the database level.
-- psql "$DATABASE_URL" -f prisma/sql/immutable_audit_log.sql

CREATE OR REPLACE FUNCTION ashara_forbid_audit_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog is append-only (attempted %)', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_log_immutable ON "AuditLog";

CREATE TRIGGER trg_audit_log_immutable
  BEFORE UPDATE OR DELETE ON "AuditLog"
  FOR EACH ROW
  EXECUTE FUNCTION ashara_forbid_audit_mutation();
