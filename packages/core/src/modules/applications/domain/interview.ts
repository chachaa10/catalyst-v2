import {
  defaultInterviewDurationMinutes,
  interviewReminderLeadMinutes,
  maxInterviewDurationMinutes,
  minInterviewDurationMinutes,
} from "./application-policy";

export const interviewDurationValue = (value: number | null | undefined) => {
  if (value === null || value === undefined) {
    return defaultInterviewDurationMinutes;
  }

  if (
    !Number.isInteger(value) ||
    value < minInterviewDurationMinutes ||
    value > maxInterviewDurationMinutes
  ) {
    return null;
  }

  return value;
};

export const requestedInterviewDuration = (
  value: number | null | undefined
) => {
  if (value === null || value === undefined) {
    return null;
  }

  return interviewDurationValue(value);
};

export const intervalsOverlap = (input: {
  leftDurationMinutes: number;
  leftStartsAt: Date;
  rightDurationMinutes: number;
  rightStartsAt: Date;
}) => {
  const leftEnd =
    input.leftStartsAt.getTime() + input.leftDurationMinutes * 60_000;

  const rightEnd =
    input.rightStartsAt.getTime() + input.rightDurationMinutes * 60_000;

  return (
    input.leftStartsAt.getTime() < rightEnd &&
    input.rightStartsAt.getTime() < leftEnd
  );
};

export const reminderLeadTimesFor = (input: { now: Date; startsAt: Date }) =>
  interviewReminderLeadMinutes.flatMap((leadMinutes) => {
    const reminderAt = new Date(
      input.startsAt.getTime() - leadMinutes * 60_000
    );

    if (reminderAt.getTime() < input.now.getTime()) {
      return [];
    }

    return [{ leadMinutes, reminderAt }];
  });

export const interviewRescheduleOpen = (status: string) =>
  status === "pending" || status === "alternative_proposed";

export const interviewIsActive = (round: { cancelledAt: Date | null }) =>
  round.cancelledAt === null;

export const interviewIsUpcoming = (input: {
  cancelledAt: Date | null;
  now: Date;
  startsAt: Date;
}) =>
  input.cancelledAt === null && input.startsAt.getTime() > input.now.getTime();

export const attendanceOutcomeLabel = (outcome: string | null | undefined) => {
  if (outcome === "completed") {
    return "Completed";
  }

  if (outcome === "absent") {
    return "Absent";
  }

  return "Not recorded";
};
