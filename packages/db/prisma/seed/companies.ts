import type { Database } from "../../src/index";
import type { Prisma } from "../generated/client";
import { CompanyStatus, MembershipStatus } from "../generated/client";
import { COMPANIES, EMPLOYERS } from "./fixtures";
import type { CompanyView, EmployerView, SeedPeople } from "./types";
import { addDays, getOrThrow, newId, numberedKey, slugify } from "./utils";

export const seedCompanies = async (
  db: Database,
  people: SeedPeople,
  now: Date
): Promise<{
  companies: Map<string, CompanyView>;
  employers: EmployerView[];
}> => {
  const employersByCompany = new Map(
    people.employers.map((employer) => [employer.fixture.companyKey, employer])
  );
  const employersByKey = new Map(
    people.employers.map((employer) => [employer.fixture.key, employer])
  );
  const companies = new Map<string, CompanyView>();
  const membershipIdByUser = new Map<string, string>();
  const companyRows: Prisma.CompanyCreateManyInput[] = [];
  const membershipRows: Prisma.CompanyMembershipCreateManyInput[] = [];
  const slugCounts = new Map<string, number>();

  for (const fixture of COMPANIES) {
    const id = newId();
    const employer = getOrThrow(employersByCompany, fixture.key);
    const approved = fixture.status === CompanyStatus.approved;
    const membershipId = newId();
    const baseSlug = slugify(fixture.name);
    const slugPosition = (slugCounts.get(baseSlug) ?? 0) + 1;
    slugCounts.set(baseSlug, slugPosition);

    companies.set(fixture.key, {
      employer: employer.user,
      fixture,
      id,
    });
    companyRows.push({
      address: fixture.address,
      approvedAt: approved ? addDays(now, -100) : null,
      approvedById: approved ? people.admin.id : null,
      contactEmail: employer.user.email,
      contactName: employer.user.name,
      contactPhone: fixture.phone,
      createdById: people.admin.id,
      description: fixture.description,
      id,
      industry: fixture.industry,
      name: fixture.name,
      slug: numberedKey(baseSlug, slugPosition),
      status: fixture.status,
      website: fixture.website,
    });
    membershipRows.push({
      companyId: id,
      decidedAt: approved ? addDays(now, -108) : null,
      decidedById: approved ? people.admin.id : null,
      id: membershipId,
      reason: null,
      requestedAt: addDays(now, -110),
      status: approved ? MembershipStatus.active : MembershipStatus.pending,
      userId: employer.user.id,
    });
    membershipIdByUser.set(employer.user.id, membershipId);
  }

  await db.company.createMany({ data: companyRows });
  await db.companyMembership.createMany({ data: membershipRows });

  return {
    companies,
    employers: EMPLOYERS.map((fixture) => {
      const company = getOrThrow(companies, fixture.companyKey);
      const employer = getOrThrow(employersByKey, fixture.key);
      const membershipId = getOrThrow(membershipIdByUser, employer.user.id);

      return {
        company,
        fixture,
        membershipId,
        user: employer.user,
      };
    }),
  };
};
