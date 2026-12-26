INSERT INTO jobs (
  job_type, status, idempotency_key, subject_type, subject_id, subject_slug, next_attempt_at
)
SELECT 'posting_deadline', 'pending',
  concat('posting-deadline:', p.id, ':', to_char(p.deadline, 'YYYY-MM-DD'), ':', event.kind),
  'posting', p.id, p.slug,
  (p.deadline + event.days_after)::timestamp AT TIME ZONE 'Asia/Manila'
FROM postings p
CROSS JOIN (VALUES ('grace', 1), ('reminder', 6), ('close', 8)) AS event(kind, days_after)
WHERE p.status = 'published'
  AND p.archived_at IS NULL
  AND ((p.deadline + 8)::timestamp AT TIME ZONE 'Asia/Manila') >= CURRENT_TIMESTAMP
  AND ((p.deadline + event.days_after)::timestamp AT TIME ZONE 'Asia/Manila') >= CURRENT_TIMESTAMP
ON CONFLICT (idempotency_key) DO NOTHING;
