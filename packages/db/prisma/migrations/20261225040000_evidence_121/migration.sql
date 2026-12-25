CREATE TABLE "evidence_rules" (
    "id" BIGSERIAL NOT NULL,
    "institution_id" BIGINT NOT NULL,
    "name" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "instructions" TEXT NOT NULL,
    "organization_types" TEXT NOT NULL,
    "applicability" TEXT NOT NULL,
    "required" BOOLEAN NOT NULL DEFAULT true,
    "track_expiry" BOOLEAN NOT NULL DEFAULT true,
    "alternatives" TEXT NOT NULL DEFAULT '',
    "formats" TEXT NOT NULL,
    "max_kb" INTEGER NOT NULL,
    "correction_instructions" TEXT NOT NULL,
    "justification" TEXT NOT NULL,
    "actor_id" BIGINT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "evidence_rules_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "evidence_rules_institution_id_name_version_key" ON "evidence_rules"("institution_id", "name", "version");
CREATE INDEX "evidence_rules_institution_id_name_idx" ON "evidence_rules"("institution_id", "name");

CREATE TABLE "evidence_obligations" (
    "id" BIGSERIAL NOT NULL,
    "company_id" BIGINT NOT NULL,
    "name" TEXT NOT NULL,
    "rule_id" BIGINT NOT NULL,
    "required" BOOLEAN NOT NULL DEFAULT true,
    "expiry" DATE,
    "submitted" DATE,
    "extension_start" DATE,
    "corrections" INTEGER NOT NULL DEFAULT 0,
    "pending" BOOLEAN NOT NULL DEFAULT false,
    "reference" TEXT,
    "feedback" TEXT,
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "evidence_obligations_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "evidence_obligations_company_id_name_key" ON "evidence_obligations"("company_id", "name");
CREATE UNIQUE INDEX "evidence_obligations_reference_key" ON "evidence_obligations"("reference");
CREATE INDEX "evidence_obligations_rule_id_idx" ON "evidence_obligations"("rule_id");
ALTER TABLE "evidence_obligations" ADD CONSTRAINT "evidence_obligations_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "evidence_obligations" ADD CONSTRAINT "evidence_obligations_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "evidence_rules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "evidence_versions" (
    "id" BIGSERIAL NOT NULL,
    "obligation_id" BIGINT NOT NULL,
    "reference" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "rule_id" BIGINT NOT NULL,
    "rule_version" INTEGER NOT NULL,
    "image" TEXT NOT NULL,
    "expiry" DATE,
    "status" TEXT NOT NULL DEFAULT 'submitted',
    "feedback" TEXT,
    "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMPTZ(3),
    CONSTRAINT "evidence_versions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "evidence_versions_reference_revision_key" ON "evidence_versions"("reference", "revision");
CREATE INDEX "evidence_versions_obligation_id_idx" ON "evidence_versions"("obligation_id");
CREATE INDEX "evidence_versions_rule_id_idx" ON "evidence_versions"("rule_id");
ALTER TABLE "evidence_versions" ADD CONSTRAINT "evidence_versions_obligation_id_fkey" FOREIGN KEY ("obligation_id") REFERENCES "evidence_obligations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "evidence_versions" ADD CONSTRAINT "evidence_versions_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "evidence_rules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "evidence_versions" ADD CONSTRAINT "evidence_versions_reference_fkey" FOREIGN KEY ("reference") REFERENCES "verification_requests"("reference") ON DELETE RESTRICT ON UPDATE CASCADE;
