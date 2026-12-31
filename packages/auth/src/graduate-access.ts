import { and } from "@catalyst-v2/db";
import type { Condition } from "@catalyst-v2/db";
import type { Contract } from "@catalyst-v2/db/generated8";

export const graduationCutoff = (now: Date) => {
  const local = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth();
  const day = local.getUTCDate();
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const sourceEnd = new Date(Date.UTC(year, month - 5, 0)).getUTCDate();

  return new Date(
    Date.UTC(
      year,
      month - 6,
      day === lastDay ? sourceEnd : Math.min(day, sourceEnd)
    )
  );
};

export const expiredGraduation = (now: Date) => {
  const cutoff = graduationCutoff(now).toISOString().slice(0, 10);

  return (enrollment: {
    graduationDate: { lte: (value: string) => Condition<Contract> };
    status: { eq: (value: "graduated") => Condition<Contract> };
  }) =>
    and(
      enrollment.status.eq("graduated"),
      enrollment.graduationDate.lte(cutoff)
    );
};
