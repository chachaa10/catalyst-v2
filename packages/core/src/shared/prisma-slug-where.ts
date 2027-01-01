import type { Condition } from "@catalyst-v2/db";
import { or } from "@catalyst-v2/db";
import type { Contract } from "@catalyst-v2/db/generated8";
import { isNumericId } from "@core/shared/keys";

interface SlugIdFields {
  id: { eq: (value: bigint) => Condition<Contract> };
  slug: { eq: (value: string) => Condition<Contract> };
}

export const slugOrIdWhere = (value: string) => (row: SlugIdFields) =>
  isNumericId(value)
    ? or(row.slug.eq(value), row.id.eq(BigInt(value)))
    : row.slug.eq(value);
