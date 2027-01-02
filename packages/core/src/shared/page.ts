export interface PageInput {
  readonly page: number;
  readonly size: number;
}

export interface PageResult<T> {
  readonly page: number;
  readonly pageCount: number;
  readonly rows: T[];
  readonly size: number;
  readonly total: number;
}

export const pageWindowOf = (input: PageInput, total: number) => {
  const size = Math.max(1, Math.trunc(input.size));
  const pageCount = Math.max(1, Math.ceil(total / size));
  const page = Math.min(Math.max(1, Math.trunc(input.page)), pageCount);

  return {
    limit: size,
    offset: (page - 1) * size,
    page,
    pageCount,
    size,
    total,
  };
};

export const pageSliceOf = <T>(
  rows: readonly T[],
  input: PageInput
): PageResult<T> => {
  const window = pageWindowOf(input, rows.length);

  return {
    page: window.page,
    pageCount: window.pageCount,
    rows: rows.slice(window.offset, window.offset + window.size),
    size: window.size,
    total: window.total,
  };
};

export const pageResultOf = <T>(
  rows: T[],
  input: PageInput,
  total: number,
  window: ReturnType<typeof pageWindowOf>
): PageResult<T> => ({
  page: window.page,
  pageCount: window.pageCount,
  rows,
  size: window.size,
  total,
});
