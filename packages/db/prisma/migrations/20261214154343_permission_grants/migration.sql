-- CreateTable
CREATE TABLE "permission_grants" (
    "id" BIGSERIAL NOT NULL,
    "role" "UserRole" NOT NULL,
    "resource" VARCHAR(40) NOT NULL,
    "action" VARCHAR(30) NOT NULL,
    "allowed" BOOLEAN NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "permission_grants_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "uq_permission_grant_role_resource_action" ON "permission_grants"("role", "resource", "action");
