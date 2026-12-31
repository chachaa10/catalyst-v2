import type { DatabaseClient } from "./transaction";

export const resolveInstitutionId = async (
  db: DatabaseClient,
  account: { readonly institutionId: bigint | null } | null
) => {
  if (account?.institutionId !== null && account?.institutionId !== undefined) {
    return account.institutionId;
  }

  const fallback = await db.orm.public.Institution.select("id")
    .orderBy((row) => row.id.asc())
    .first();

  return fallback?.id ?? null;
};
