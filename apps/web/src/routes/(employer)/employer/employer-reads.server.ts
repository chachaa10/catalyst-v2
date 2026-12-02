import { applicationStatuses } from "@catalyst-v2/core/applications";
import type { ApplicationStatus } from "@catalyst-v2/core/applications";
import type { Actor } from "@catalyst-v2/core/identity";
import { publishBlockOf } from "@catalyst-v2/core/internships";

import { toManilaDateInput, todayManilaDate } from "#lib/ojt/manila.js";
import { editLockOf, publishBlockFixFor } from "#lib/ojt/posting-guidance.js";
import {
  getOwnCompany,
  listCompanyPlacements,
  listOwnMembershipRequests,
} from "#lib/server/ojt/employer.server.js";
import {
  getCompanyApplication,
  getOwnPosting,
  listCompanyApplications,
  listOwnPostings,
  listPrograms,
  readPublishBlock,
  requireOjt,
} from "#lib/server/ojt/marketplace.server.js";
import {
  listOwnNoticesFor,
  readOwnNoticeCounts,
} from "#lib/server/ojt/notices.server.js";

/**
 * One read per employer screen. Both `load` and the matching data endpoint
 * call these functions, so the first render and an interactive refresh return
 * the same shape. Every read stays request scoped and starts from the actor.
 */

export const readNotices = async (actor: Actor) => {
  const [notices, counts] = await Promise.all([
    listOwnNoticesFor({ actor, limit: 5 }),
    readOwnNoticeCounts({ actor }),
  ]);
  return {
    counts: counts.ok ? counts.value : { failed: 0, unread: 0 },
    notices,
  };
};

export const readDashboard = async (actor: Actor) => {
  const [company, postings, applications, placements, notices] =
    await Promise.all([
      getOwnCompany({ actor }),
      listOwnPostings({ actor, search: "" }),
      listCompanyApplications({ actor, search: "" }),
      listCompanyPlacements({ actor, search: "" }),
      readNotices(actor),
    ]);
  return {
    applications,
    company,
    counts: notices.counts,
    notices: notices.notices,
    placements,
    postings,
  };
};

export const readCompany = async (actor: Actor) => {
  const [company, memberships] = await Promise.all([
    getOwnCompany({ actor }),
    listOwnMembershipRequests({ actor }),
  ]);
  return { company, memberships };
};

export const readPostings = async (actor: Actor, search: string) => {
  const [postings, programs] = await Promise.all([
    listOwnPostings({ actor, search }),
    listPrograms({ actor }),
  ]);
  return { postings, programs, search, today: todayManilaDate() };
};

export const readPosting = async (actor: Actor, postingId: string) => {
  const posting = requireOjt(await getOwnPosting({ actor, postingId }));
  const [programs, companyBlock] = await Promise.all([
    listPrograms({ actor }),
    readPublishBlock({ actor, companyId: posting.companyId }),
  ]);
  const recruitmentBlock = companyBlock.ok ? companyBlock.value : null;
  const block = publishBlockOf(
    {
      applicationCount: posting.applicationCount,
      applicationDeadline: new Date(posting.applicationDeadline),
      companyId: posting.companyId,
      filledSlots: posting.filledSlots,
      slots: posting.slots,
      status: posting.status,
      termState: posting.termState,
    },
    new Date()
  );
  return {
    canEdit: !editLockOf(posting).locked,
    lock: editLockOf(posting),
    posting,
    programLabel: programs.ok
      ? (programs.value.find((row) => row.id === posting.programId)?.name ?? "")
      : "",
    publishBlock: block
      ? { message: block.message, fix: publishBlockFixFor(block.code) }
      : null,
    recruitmentBlock,
    values: {
      applicationDeadline: toManilaDateInput(posting.applicationDeadline),
      conditions: posting.conditions ?? "",
      description: posting.description,
      endsAt: toManilaDateInput(posting.endsAt),
      location: posting.location,
      slots: posting.slots,
      startsAt: toManilaDateInput(posting.startsAt),
      title: posting.title,
    },
  };
};

export const toApplicationStatus = (
  value: string
): ApplicationStatus | undefined =>
  applicationStatuses.find((status) => status === value);

export const readApplications = async (
  actor: Actor,
  search: string,
  status?: ApplicationStatus
) => ({
  applications: await listCompanyApplications({ actor, search, status }),
  search,
  status: status ?? "",
});

export const readApplication = async (actor: Actor, applicationId: string) => {
  const application = requireOjt(
    await getCompanyApplication({ actor, applicationId })
  );
  return { application, offerId: application.offerId };
};

export const readPlacements = async (actor: Actor, search: string) => ({
  placements: await listCompanyPlacements({ actor, search }),
  search,
});
