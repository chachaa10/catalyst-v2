ALTER TABLE "posting_branches"
  ADD COLUMN "target_reached_at" TIMESTAMPTZ(6),
  ADD COLUMN "kept_open_at" TIMESTAMPTZ(6);

WITH ranked AS (
  SELECT branch_id, posting_id, confirmed_at,
    row_number() OVER (PARTITION BY posting_id, branch_id ORDER BY confirmed_at, id) AS ordinal
  FROM placements
  WHERE source = 'internal' AND branch_id IS NOT NULL
    AND status IN ('pending_requirements', 'pending_deployment', 'active', 'inactive', 'pending_completion_review', 'completed')
)
UPDATE posting_branches b SET target_reached_at = r.confirmed_at
FROM ranked r WHERE b.id = r.branch_id AND b.posting_id = r.posting_id AND b.target = r.ordinal;

INSERT INTO jobs (
  job_type, status, idempotency_key, subject_type, subject_id, subject_slug, next_attempt_at
)
SELECT 'posting_deadline', 'pending', concat('posting-target:', b.id, ':', event.kind),
  'posting', p.id, p.slug, event.due
FROM posting_branches b
JOIN postings p ON p.id = b.posting_id
CROSS JOIN LATERAL (SELECT (b.target_reached_at AT TIME ZONE 'Asia/Manila')::date AS reached) d
CROSS JOIN LATERAL (VALUES
  ('grace', b.target_reached_at),
  ('reminder', (d.reached + 6)::timestamp AT TIME ZONE 'Asia/Manila'),
  ('close', (d.reached + 8)::timestamp AT TIME ZONE 'Asia/Manila')
) AS event(kind, due)
WHERE p.status = 'published' AND p.archived_at IS NULL AND b.closed_at IS NULL
  AND d.reached < p.deadline AND (event.kind = 'close' OR event.due >= CURRENT_TIMESTAMP)
ON CONFLICT (idempotency_key) DO NOTHING;
