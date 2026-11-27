import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { authorize } from "../../identity/identity.public";
import type { CompanyIdentity } from "./ports/organizations-repository";
import { OrganizationsRepository } from "./ports/organizations-repository";

/** The same name and address, ignoring case and runs of spaces. */
const normalize = (value: string): string =>
  value.trim().replaceAll(/\s+/gu, " ").toLocaleLowerCase("en-PH");

/**
 * BR-024: the school holds one record for one company.
 * A business name and address that a record already holds is that record.
 */
export const sameCompanyIdentity = (
  left: CompanyIdentity,
  right: Pick<CompanyIdentity, "address" | "name">
): boolean =>
  normalize(left.name) === normalize(right.name) &&
  normalize(left.address) === normalize(right.address);

/**
 * The company that already holds this name and address, or `null`.
 * The employer screen reads it to send the person to the existing record
 * instead of a second one.
 */
export const findMatchingCompany = Effect.fn(
  "organizations.findMatchingCompany"
)(function* findMatchingCompany(input: {
  actor: Actor;
  address: string;
  name: string;
}) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "company",
    targetType: "company",
  });
  const repository = yield* OrganizationsRepository;
  const rows = yield* repository.findCompaniesByAddress({
    address: input.address,
  });
  const match = rows.find((row) => sameCompanyIdentity(row, input));
  return match ? { id: match.id, name: match.name } : null;
});
