import type {
  OfferLetterSnapshot,
  OfferTargetSummary,
  OfferTargetWarning,
  OfferTermsSnapshot,
} from "./application";

const hourMs = 3_600_000;
const dayMs = 24 * hourMs;

export const offerDefaultValidityDays = 7;

export const offerReminderLeadHours = [24, 2] as const;

export type OfferReminderKind = "24h" | "2h";

export const offerReminderKindFor = (hours: number) =>
  hours === 24 ? ("24h" as const) : ("2h" as const);

export const defaultOfferResponseDeadline = (now: Date) =>
  new Date(now.getTime() + offerDefaultValidityDays * dayMs);

export const offerExpiredAt = (deadline: Date | null | undefined, now: Date) =>
  deadline !== null &&
  deadline !== undefined &&
  now.getTime() >= deadline.getTime();

export const offerExtensionDeadlineValid = (input: {
  currentDeadline: Date;
  nextDeadline: Date;
  now: Date;
}) =>
  input.nextDeadline.getTime() > input.now.getTime() &&
  input.nextDeadline.getTime() > input.currentDeadline.getTime();

export const offerReminderAt = (deadline: Date, hours: number) =>
  new Date(deadline.getTime() - hours * hourMs);

export const offerReminderSchedule = (deadline: Date, now: Date) =>
  offerReminderLeadHours.flatMap((hours) => {
    const runAt = offerReminderAt(deadline, hours);

    return runAt.getTime() >= now.getTime()
      ? [{ hours, kind: offerReminderKindFor(hours), runAt } as const]
      : [];
  });

export const offerReminderJobPrefix = (offerSlug: string) =>
  `offer-reminder:${offerSlug}:`;

export const offerReminderJobKey = (input: {
  deadline: Date;
  kind: string;
  offerSlug: string;
}) =>
  `${offerReminderJobPrefix(input.offerSlug)}${input.deadline.toISOString()}:${input.kind}`;

export const alternateBranchConsentTextFor = (input: {
  appliedLocation: string;
  companyName: string;
  offeredLocation: string;
  role: string;
}) =>
  `I agree to proceed at the alternate ${input.companyName} location for ${input.role}: ${input.offeredLocation}. My original application location was ${input.appliedLocation}.`;

const philippineDateTimeLabel = (value: string) =>
  new Intl.DateTimeFormat("en-PH", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Asia/Manila",
  }).format(new Date(value));

const allowanceLineFor = (terms: OfferTermsSnapshot) => {
  if (terms.allowanceCategory === "without_allowance") {
    return "This internship is without allowance.";
  }

  if (terms.allowanceCategory === "to_be_discussed") {
    return "The allowance will be discussed with the company.";
  }

  if (terms.allowanceCentavos === null) {
    return terms.allowanceContext;
  }

  return `${terms.allowanceContext} (${new Intl.NumberFormat("en-PH", {
    currency: "PHP",
    style: "currency",
  }).format(terms.allowanceCentavos / 100)}).`;
};

export const buildOfferLetter = (input: {
  studentName: string;
  terms: OfferTermsSnapshot;
}) => {
  const { terms } = input;
  const deadlineLabel = philippineDateTimeLabel(terms.responseDeadline);

  const locationLine = terms.alternateLocation
    ? `Your proposed location is ${terms.offeredLocation}. Your original application location was ${terms.appliedLocation}.`
    : `Your location is ${terms.offeredLocation}.`;

  const acceptanceText = terms.alternateLocation
    ? `Accepting confirms one placement at ${terms.offeredLocation}, closes competing paths and records your express consent to the alternate location.`
    : "Accepting confirms one placement, closes competing paths and records your decision.";

  const body = [
    `Dear ${input.studentName},`,
    `${terms.companyName} is pleased to offer you the ${terms.role} internship. ${locationLine}`,
    `Schedule: ${terms.schedule ?? "Not stated"}. Expected start: ${terms.expectedStartDate ?? "Not stated"}. ${allowanceLineFor(terms)}`,
    `Respond by ${deadlineLabel}. The offer expires at that exact time, even if a scheduled job runs later.`,
    terms.alternateBranchConsentText ?? "",
  ]
    .filter((line) => line.length > 0)
    .join("\n\n");

  return {
    acceptanceText,
    body,
    companyName: terms.companyName,
    issuedAt: terms.issuedAt,
    responseDeadline: terms.responseDeadline,
    role: terms.role,
    studentName: input.studentName,
    title: `Internship Offer Letter · ${terms.role}`,
    version: "1",
  } satisfies OfferLetterSnapshot;
};

export const offerTargetWarningFor = (input: {
  confirmedPlacements: number;
  pendingOffers: number;
  proposedOffers: number;
  target: number;
}) => {
  const projectedTotal =
    input.confirmedPlacements + input.pendingOffers + input.proposedOffers;

  return {
    confirmedPlacements: input.confirmedPlacements,
    exceedsTarget: projectedTotal > input.target,
    pendingOffers: input.pendingOffers,
    projectedTotal,
    proposedOffers: input.proposedOffers,
    target: input.target,
  } satisfies OfferTargetWarning;
};

export const offerTargetSummaryFor = (input: {
  confirmedPlacements: number;
  pendingOffers: number;
  target: number;
}) => {
  const projectedIfAccepted = input.confirmedPlacements + 1;

  return {
    confirmedPlacements: input.confirmedPlacements,
    exceedsTarget: projectedIfAccepted > input.target,
    pendingOffers: input.pendingOffers,
    projectedIfAccepted,
    target: input.target,
  } satisfies OfferTargetSummary;
};
