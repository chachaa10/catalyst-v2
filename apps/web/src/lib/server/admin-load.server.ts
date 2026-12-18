import { error, fail } from "@sveltejs/kit";

import { appErrorMessage, appErrorStatus } from "./admin.server";
import type { ServerEffectResult } from "./effect-result.server";

export type ReadResult<T> =
  | { ok: true; value: T }
  | { message: string; ok: false };

export const readOf = <T>(result: ServerEffectResult<T>) => {
  const read: ReadResult<T> = result.ok
    ? { ok: true, value: result.value }
    : { message: appErrorMessage(result.error), ok: false };

  return read;
};

export const failureOf = (cause: unknown) => {
  const status = appErrorStatus(cause);

  if (status < 500) {
    error(status, appErrorMessage(cause));
  }

  return appErrorMessage(cause);
};

export const failWith = (cause: unknown) => {
  const status = appErrorStatus(cause);
  const statusCode = status >= 400 && status < 600 ? status : 500;

  return fail(statusCode, { error: appErrorMessage(cause) });
};

export const paramOf = (url: URL, name: string) =>
  url.searchParams.get(name) ?? "";

export const pageOf = (raw: string | null) => {
  const page = Math.trunc(Number((raw ?? "").trim()));

  return Number.isFinite(page) && page > 0 ? page : 1;
};

const pageSizes = new Set([10, 20, 50, 100]);

export const sizeOf = (raw: string | null) => {
  const size = Math.trunc(Number((raw ?? "").trim()));

  return pageSizes.has(size) ? size : 20;
};

export const pageSlice = <T>(
  rows: readonly T[],
  page: number,
  size: number
) => {
  const total = rows.length;
  const pageCount = Math.max(1, Math.ceil(total / size));
  const current = Math.min(page, pageCount);
  const start = (current - 1) * size;

  return {
    page: current,
    pageCount,
    rows: [...rows].slice(start, start + size),
    size,
    total,
  };
};

export const textOf = (formData: FormData, name: string) => {
  const value = formData.get(name);

  return value instanceof File ? "" : (value ?? "").trim();
};

export const allOf = (formData: FormData, name: string) =>
  formData
    .getAll(name)
    .flatMap((value) => (value instanceof File ? [] : [value]));

export const formRecord = (formData: FormData) => {
  const entries: [string, string][] = [];

  for (const [key, value] of formData.entries()) {
    if (!(value instanceof File)) {
      entries.push([key, value]);
    }
  }

  return Object.fromEntries(entries);
};

export const csvResponse = (body: string, filename: string) =>
  new Response(body, {
    headers: {
      "content-disposition": `attachment; filename="${filename}"`,
      "content-type": "text/csv; charset=utf-8",
    },
  });
