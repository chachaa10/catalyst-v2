CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE OR REPLACE FUNCTION placement_daily_limit_minutes() RETURNS integer
LANGUAGE plpgsql STABLE AS $$
DECLARE
  minutes text;
  result integer;
BEGIN
  EXECUTE $q$
    SELECT COALESCE(setting_value ->> 'minutes', setting_value #>> '{}')
    FROM system_settings
    WHERE setting_key = 'hours.daily_limit'
  $q$ INTO minutes;

  IF minutes ~ '^[0-9]{1,9}$' THEN
    result := NULLIF(minutes::integer, 0);
  END IF;

  RETURN COALESCE(result, 480);
END;
$$;