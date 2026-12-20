import type { AnnouncementListFilterState } from "./types.ts";

export const announcementListHref = (
  state: AnnouncementListFilterState,
  overrides: Partial<AnnouncementListFilterState> = {}
) => {
  const next = { ...state, ...overrides };
  const params = new URLSearchParams();

  if (next.audience !== "all") {
    params.set("audience", next.audience);
  }

  if (next.view !== "active") {
    params.set("view", next.view);
  }

  if (next.q.length > 0) {
    params.set("q", next.q);
  }

  const search = params.toString();

  return search.length > 0
    ? `/student/announcements?${search}`
    : "/student/announcements";
};
