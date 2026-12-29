ALTER TABLE pef_events ADD COLUMN slug uuid NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX pef_events_slug_key ON pef_events(slug);
CREATE INDEX graduate_expiry ON enrollments(graduation_date, student_id) WHERE status='graduated';
ALTER TABLE pef_events ADD COLUMN file_slug varchar(160) UNIQUE REFERENCES files(slug) ON DELETE RESTRICT;
UPDATE pef_events AS event SET file_slug = files.slug FROM files WHERE event.storage_key = files.storage_key;
