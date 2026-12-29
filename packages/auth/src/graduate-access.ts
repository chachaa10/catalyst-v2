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

export const expiredGraduation = (now: Date) => ({
  status: "graduated" as const,
  graduationDate: { lte: graduationCutoff(now) },
});
