const dateOnlyPattern = /^\d{4}-\d{2}-\d{2}$/u;

export const journalHref = (date: string | null, query: string) => {
  const params = new URLSearchParams();

  if (date !== null && date.length > 0) {
    params.set("date", date);
  }

  if (query.length > 0) {
    params.set("q", query);
  }

  const search = params.toString();

  return search.length > 0 ? `/student/journal?${search}` : "/student/journal";
};

export const weekStartFor = (date: string) => {
  if (!dateOnlyPattern.test(date)) {
    return date;
  }

  const [year = 1970, month = 1, day = 1] = date.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  const weekday = (utc.getUTCDay() + 6) % 7;
  const monday = new Date(utc.getTime() - weekday * 86_400_000);
  const monthText = String(monday.getUTCMonth() + 1).padStart(2, "0");
  const dayText = String(monday.getUTCDate()).padStart(2, "0");

  return `${monday.getUTCFullYear()}-${monthText}-${dayText}`;
};

export const copyHrefFor = (entryId: string, date: string) =>
  `/student/war?week=${weekStartFor(date)}&copyJournal=${encodeURIComponent(entryId)}`;

export const clipBody = (body: string, limit = 96) => {
  const compact = body.replaceAll(/\s+/gu, " ").trim();

  return compact.length <= limit ? compact : `${compact.slice(0, limit - 1)}…`;
};
