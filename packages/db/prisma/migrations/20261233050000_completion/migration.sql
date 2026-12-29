ALTER TABLE placements ADD COLUMN ledger_approved_at timestamptz(6);

CREATE FUNCTION protect_completed_academics() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  target_id bigint;
  closed boolean;
BEGIN
  IF TG_TABLE_NAME = 'placements' THEN
    IF OLD.status = 'completed' THEN
      RAISE EXCEPTION 'Completed placement is read-only';
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND (to_jsonb(OLD)->TG_ARGV[0]) IS DISTINCT FROM (to_jsonb(NEW)->TG_ARGV[0]) THEN
    IF TG_TABLE_NAME = 'weekly_report_versions' THEN
      SELECT placement_id INTO target_id FROM weekly_reports WHERE id = OLD.report_id;
    ELSIF TG_TABLE_NAME = 'document_submission_versions' THEN
      SELECT placement_id INTO target_id FROM document_submissions WHERE id = OLD.submission_id;
    ELSE
      target_id := OLD.placement_id;
    END IF;
    SELECT status = 'completed' INTO closed FROM placements WHERE id = target_id FOR UPDATE;
    IF closed THEN RAISE EXCEPTION 'Completed placement is read-only'; END IF;
  END IF;
  IF TG_TABLE_NAME = 'weekly_report_versions' THEN
    SELECT placement_id INTO target_id FROM weekly_reports WHERE id = CASE WHEN TG_OP = 'DELETE' THEN OLD.report_id ELSE NEW.report_id END;
  ELSIF TG_TABLE_NAME = 'document_submission_versions' THEN
    SELECT placement_id INTO target_id FROM document_submissions WHERE id = CASE WHEN TG_OP = 'DELETE' THEN OLD.submission_id ELSE NEW.submission_id END;
  ELSE
    target_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.placement_id ELSE NEW.placement_id END;
  END IF;
  SELECT status = 'completed' INTO closed FROM placements WHERE id = target_id FOR UPDATE;
  IF closed THEN
    RAISE EXCEPTION 'Completed placement is read-only';
  END IF;
  IF TG_TABLE_NAME = 'placement_ledgers' THEN
    UPDATE placements SET ledger_approved_at = NULL WHERE id = target_id AND ledger_approved_at IS NOT NULL;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER protect_completion BEFORE UPDATE OR DELETE ON placements FOR EACH ROW EXECUTE FUNCTION protect_completed_academics();
DO $$
DECLARE item text;
BEGIN
  FOREACH item IN ARRAY ARRAY['weekly_reports','time_records','placement_ledgers','placement_holds','overtime_authorizations','document_submissions','certificate_receipts','pef_events','narrative_reviews','narrative_drafts','placement_change_requests','placement_moa_coverages','placement_moa_proposals','daily_journals']
  LOOP
    EXECUTE format('CREATE TRIGGER protect_academics BEFORE INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION protect_completed_academics(''placement_id'')',item);
  END LOOP;
END;
$$;

CREATE TRIGGER protect_war_versions BEFORE INSERT OR UPDATE OR DELETE ON weekly_report_versions FOR EACH ROW EXECUTE FUNCTION protect_completed_academics('report_id');
CREATE TRIGGER protect_submission_versions BEFORE INSERT OR UPDATE OR DELETE ON document_submission_versions FOR EACH ROW EXECUTE FUNCTION protect_completed_academics('submission_id');
