import { Option, Schema } from "effect";

const audienceSchema = Schema.Literals(["all", "school", "adviser"]);
const viewSchema = Schema.Literals(["active", "archive"]);
const searchSchema = Schema.String.pipe(Schema.check(Schema.isMaxLength(120)));

export interface AnnouncementListQuery {
  audience: "all" | "school" | "adviser";
  q: string;
  view: "active" | "archive";
}

export const parseAnnouncementListQuery = (url: URL) => {
  const audience = Option.getOrElse(
    Schema.decodeUnknownOption(audienceSchema)(
      url.searchParams.get("audience") ?? ""
    ),
    () => "all" as const
  );

  const view = Option.getOrElse(
    Schema.decodeUnknownOption(viewSchema)(url.searchParams.get("view") ?? ""),
    () => "active" as const
  );

  const rawSearch = (url.searchParams.get("q") ?? "").trim();

  const q = Option.getOrElse(
    Schema.decodeOption(searchSchema)(rawSearch),
    () => ""
  );

  return { audience, q, view };
};

export const announcementListHref = (
  state: AnnouncementListQuery,
  overrides: Partial<AnnouncementListQuery> = {}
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
