import { workPageSchema } from "@catalyst-v2/core/ojt-records";
import { Option, Schema } from "effect";

export const workPageSize = 20;

export const workPageRequest = (url: URL, key: string) => {
  const page = Option.getOrElse(
    Schema.decodeUnknownOption(workPageSchema)(url.searchParams.get(key)),
    () => 1
  );

  const link = (number: number) => {
    const search = new URLSearchParams(url.search);
    search.set(key, String(number));

    return `?${search.toString()}`;
  };

  return {
    query: {
      limit: workPageSize + 1,
      offset: (page - 1) * workPageSize,
    },
    links: (length: number) => ({
      next: length > workPageSize ? link(page + 1) : null,
      page,
      previous: page > 1 ? link(page - 1) : null,
    }),
  };
};
