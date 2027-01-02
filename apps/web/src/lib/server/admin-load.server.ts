import { error, fail } from "@sveltejs/kit";

import type { ServerEffectResult } from "./effect-result.server";
import { diagnose } from "./error-message.server";

export type ReadResult<T> =
  | { ok: true; value: T }
  | { message: string; ok: false };

export const readOf = <T>(result: ServerEffectResult<T>) => {
  const read: ReadResult<T> = result.ok
    ? { ok: true, value: result.value }
    : { message: diagnose(result.error).message, ok: false };

  return read;
};

export const failureOf = (cause: unknown) => {
  const failure = diagnose(cause);
  const status = failure.status ?? 500;

  if (status < 500) {
    error(status, failure.message);
  }

  return failure.message;
};

export const failWith = (cause: unknown) => {
  const failure = diagnose(cause);
  const status = failure.status ?? 500;
  const statusCode = status >= 400 && status < 600 ? status : 500;

  return fail(statusCode, { error: failure.message });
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

export const pageWindow = (total: number, page: number, size: number) => {
  const pageCount = Math.max(1, Math.ceil(total / size));
  const current = Math.min(page, pageCount);

  return { page: current, pageCount, size, total };
};

export const pageSlice = <T>(
  rows: readonly T[],
  page: number,
  size: number
) => {
  const window = pageWindow(rows.length, page, size);
  const start = (window.page - 1) * window.size;

  return {
    ...window,
    rows: [...rows].slice(start, start + window.size),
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
