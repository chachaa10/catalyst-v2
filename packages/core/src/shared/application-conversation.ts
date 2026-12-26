export const applicationConversationSummaryOnlyStatuses = [
  "rejected",
  "withdrawn",
  "closed",
  "expired",
] as const;

export const applicationConversationTakedownStatuses = [
  "taken_down",
  "pending_review",
  "returned",
] as const;

export const applicationConversationSummaryOnly = (status: string) =>
  applicationConversationSummaryOnlyStatuses.some((value) => value === status);

export const applicationConversationTakedownActive = (
  status: string | null | undefined
) => applicationConversationTakedownStatuses.some((value) => value === status);

export interface ApplicationConversationCompanyFacts {
  readonly archivedAt: Date | null;
  readonly employerUserId: string | null;
  readonly status: string;
  readonly vacantAt: Date | null;
}

export interface ApplicationConversationFacts {
  readonly activeRepresentativeUserIds: readonly string[];
  readonly approvedClaimantUserIds: readonly string[];
  readonly company: ApplicationConversationCompanyFacts;
  readonly status: string;
  readonly studentId: string;
  readonly takedownStatus: string | null;
}

export interface ApplicationConversationActor {
  readonly role: string;
  readonly userId: string;
}

export interface ApplicationConversationAccess {
  readonly authorized: boolean;
  readonly canAttach: boolean;
  readonly canReply: boolean;
  readonly currentRepresentativeId: string | null;
  readonly participantIds: readonly string[];
  readonly summaryOnly: boolean;
}

export const applicationConversationCompanyAvailable = (
  company: ApplicationConversationCompanyFacts
) =>
  company.archivedAt === null &&
  company.vacantAt === null &&
  company.status !== "archived";

export const applicationConversationRepresentativeIds = (
  facts: ApplicationConversationFacts
) => {
  if (!applicationConversationCompanyAvailable(facts.company)) {
    return [];
  }

  const ids = new Set<string>();

  if (facts.company.employerUserId !== null) {
    ids.add(facts.company.employerUserId);
  }

  for (const id of facts.activeRepresentativeUserIds) {
    ids.add(id);
  }

  for (const id of facts.approvedClaimantUserIds) {
    ids.add(id);
  }

  return [...ids];
};

const deniedAccess = (summaryOnly: boolean) =>
  ({
    authorized: false,
    canAttach: false,
    canReply: false,
    currentRepresentativeId: null,
    participantIds: [],
    summaryOnly,
  }) satisfies ApplicationConversationAccess;

export const applicationConversationAccessFor = (input: {
  actor: ApplicationConversationActor;
  facts: ApplicationConversationFacts;
}) => {
  const { actor, facts } = input;
  const summaryOnly = applicationConversationSummaryOnly(facts.status);
  const takedown = applicationConversationTakedownActive(facts.takedownStatus);
  const representativeIds = applicationConversationRepresentativeIds(facts);
  const currentRepresentativeId = representativeIds[0] ?? null;
  const participantIds = [facts.studentId, ...representativeIds];

  if (actor.role === "student") {
    if (actor.userId !== facts.studentId) {
      return deniedAccess(summaryOnly);
    }

    const canReply =
      !summaryOnly && !takedown && currentRepresentativeId !== null;

    return {
      authorized: true,
      canAttach: canReply,
      canReply,
      currentRepresentativeId,
      participantIds,
      summaryOnly,
    } satisfies ApplicationConversationAccess;
  }

  if (actor.role === "company_representative") {
    if (!representativeIds.includes(actor.userId) || summaryOnly) {
      return deniedAccess(summaryOnly);
    }

    const canReply = !takedown;

    return {
      authorized: true,
      canAttach: canReply,
      canReply,
      currentRepresentativeId,
      participantIds,
      summaryOnly,
    } satisfies ApplicationConversationAccess;
  }

  return deniedAccess(summaryOnly);
};
