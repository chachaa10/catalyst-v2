import { randomUUID } from "node:crypto";

const DAY_IN_MS = 86_400_000;

export const newId = () => randomUUID();

export const addDays = (date: Date, days: number) =>
  new Date(date.getTime() + days * DAY_IN_MS);

export const startOfUtcDay = (date: Date) =>
  new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );

export const startOfUtcWeek = (date: Date) => {
  const day = date.getUTCDay();
  const offset = day === 0 ? -6 : 1 - day;
  return startOfUtcDay(addDays(date, offset));
};

export const getOrThrow = <T>(map: Map<string, T>, key: string): T => {
  const value = map.get(key);

  if (value === undefined) {
    throw new Error(`Seed reference is missing: ${key}`);
  }

  return value;
};

export const getAt = <T>(items: readonly T[], index: number): T => {
  const item = items[index];

  if (item === undefined) {
    throw new Error(`Seed item is missing at index: ${index}`);
  }

  return item;
};

export const quoteIdentifier = (identifier: string) =>
  `"${identifier.replaceAll('"', '""')}"`;
