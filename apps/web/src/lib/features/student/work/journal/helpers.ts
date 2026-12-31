import { isValidIsoDate, weekStartOf } from "#lib/features/ojt/week.ts";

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

export const weekStartFor = (date: string) =>
  isValidIsoDate(date) ? weekStartOf(date) : date;

export const copyHrefFor = (entryId: string, date: string) =>
  `/student/war?week=${weekStartFor(date)}&copyJournal=${encodeURIComponent(entryId)}`;

export const clipBody = (body: string, limit = 96) => {
  const compact = body.replaceAll(/\s+/gu, " ").trim();

  return compact.length <= limit ? compact : `${compact.slice(0, limit - 1)}…`;
};
