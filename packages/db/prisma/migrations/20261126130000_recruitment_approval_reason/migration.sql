-- An approval may omit a reason. A return or a rejection names the item to
-- correct and the reason. The earlier check demanded a reason on every
-- decision, so an approval without one failed at the database.
BEGIN;

ALTER TABLE "recruitment_submission" DROP CONSTRAINT "recruitment_submission_decision_check";

ALTER TABLE "recruitment_submission" ADD CONSTRAINT "recruitment_submission_decision_check" CHECK (
    "revision" > 0 AND (
        ("status" = 'in_review' AND "decidedAt" IS NULL AND "decidedById" IS NULL AND "decisionReason" IS NULL AND "decisionItem" IS NULL)
        OR (
            "status" = 'approved' AND "decidedAt" IS NOT NULL AND "decidedById" IS NOT NULL AND "decisionItem" IS NULL
        )
        OR (
            "status" IN ('returned', 'rejected') AND "decidedAt" IS NOT NULL AND "decidedById" IS NOT NULL
            AND NULLIF(BTRIM("decisionReason"), '') IS NOT NULL
            AND NULLIF(BTRIM("decisionItem"), '') IS NOT NULL
        )
    )
);

COMMIT;
