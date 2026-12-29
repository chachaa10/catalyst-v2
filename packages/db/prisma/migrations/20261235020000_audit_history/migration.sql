CREATE FUNCTION reject_audit_rewrite() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Audit events cannot be rewritten' USING ERRCODE = '23514';
END;
$$;

CREATE TRIGGER audit_history_no_update
BEFORE UPDATE ON audit_logs
FOR EACH ROW EXECUTE FUNCTION reject_audit_rewrite();
