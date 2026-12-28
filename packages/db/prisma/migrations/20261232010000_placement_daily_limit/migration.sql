CREATE FUNCTION placement_daily_limit_minutes() RETURNS integer
LANGUAGE sql STABLE AS $$
  SELECT COALESCE((
    SELECT CASE
      WHEN minutes ~ '^[0-9]{1,9}$' THEN NULLIF(minutes::integer, 0)
    END
    FROM (
      SELECT COALESCE(setting_value ->> 'minutes', setting_value #>> '{}') AS minutes
      FROM system_settings
      WHERE setting_key = 'hours.daily_limit'
    ) AS configured
  ), 480)
$$;

ALTER TABLE placements
  ADD COLUMN daily_limit_minutes_snapshot integer NOT NULL DEFAULT placement_daily_limit_minutes(),
  ADD CONSTRAINT placement_daily_limit_positive CHECK (daily_limit_minutes_snapshot > 0);
