import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import type { CompanyIdentity } from "./ports/organizations-repository";
import { OrganizationsRepository } from "./ports/organizations-repository";

const normalize = (value: string) =>
  value.trim().replaceAll(/\s+/gu, " ").toLocaleLowerCase("en-PH");

export const sameCompanyIdentity = (
  left: CompanyIdentity,
  right: Pick<CompanyIdentity, "address" | "name">
) =>
  normalize(left.name) === normalize(right.name) &&
  normalize(left.address) === normalize(right.address);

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
