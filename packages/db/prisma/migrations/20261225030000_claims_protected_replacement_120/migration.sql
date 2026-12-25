CREATE UNIQUE INDEX "uq_company_representatives_active_authorized_company_120"
ON "company_representatives" ("company_id")
WHERE "status" = 'active' AND "is_authorized_representative" = true AND "user_id" IS NOT NULL;

CREATE UNIQUE INDEX "uq_company_representatives_active_authorized_user_120"
ON "company_representatives" ("user_id")
WHERE "status" = 'active' AND "is_authorized_representative" = true AND "user_id" IS NOT NULL;
