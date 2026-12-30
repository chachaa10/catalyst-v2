import { error } from "@sveltejs/kit";

const allowed = new Set([
  "view",
  "search",
  "industry",
  "location",
  "presence",
  "status",
  "page",
]);

export const companyFilters = (url: URL) => {
  const params = url.searchParams;

  for (const key of params.keys()) {
    if (!allowed.has(key) || params.getAll(key).length > 1) {
      error(403, "This report option is unavailable.");
    }
  }

  return {
    view: params.get("view") ?? "registry",
    search: params.get("search") ?? "",
    industry: params.get("industry") ?? "",
    location: params.get("location") ?? "",
    presence:
      params.get("presence") === "all" ? "" : (params.get("presence") ?? ""),
    status: params.get("status") === "all" ? "" : (params.get("status") ?? ""),
  };
};
