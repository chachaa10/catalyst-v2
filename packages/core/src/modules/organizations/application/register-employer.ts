import { sameCompanyIdentity } from "@core/modules/organizations/application/find-matching-company";
import type { CompanyProfileInput } from "@core/modules/organizations/application/ports/organizations-repository";
import { OrganizationsRepository } from "@core/modules/organizations/application/ports/organizations-repository";
import { conflictError, validationError } from "@core/shared/errors";
import { Effect } from "effect";

export const registerEmployer = Effect.fn("organizations.registerEmployer")(
  function* registerEmployer(input: {
    company: CompanyProfileInput;
    userId: string;
  }) {
    const name = input.company.name.trim();
    const address = input.company.address.trim();

    if (name.length === 0 || address.length === 0) {
      return yield* validationError("Enter the company name and address.");
    }

    const repository = yield* OrganizationsRepository;

    const rows = yield* repository.findCompaniesByAddress({ address });

    const held = rows.find((row) =>
      sameCompanyIdentity(row, { address, name })
    );

    if (held) {
      return yield* conflictError(
        `The school already holds ${held.name} at that address. Ask to join it instead of adding a second record.`
      );
    }

    return yield* repository.registerEmployer({
      actorId: input.userId,
      actorRole: "employer",
      company: { ...input.company, address, name },
    });
  }
);
