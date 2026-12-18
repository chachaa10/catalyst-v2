import type { RoleKey } from "#lib/navigation/work-nav.ts";

export type RoleHomeRole = Exclude<RoleKey, "admin">;

export interface RoleHomeAccount {
  email: string;
  name: string;
  role: RoleHomeRole;
}

export type RoleHomeRead<T> =
  | { kind: "ready"; value: T }
  | { kind: "empty" }
  | { kind: "error"; message: string };

const dateFormat = new Intl.DateTimeFormat("en-PH", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

export const formatHomeDate = (value: string | null | undefined) => {
  if (value === null || value === undefined || value.length === 0) {
    return "Not recorded";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not recorded";
  }

  if (/^\d{4}-\d{2}-\d{2}/u.test(value)) {
    const [year = 0, month = 0, day = 0] = value
      .slice(0, 10)
      .split("-")
      .map(Number);

    return dateFormat.format(new Date(Date.UTC(year, month - 1, day)));
  }

  return dateFormat.format(date);
};

export const formatMinutes = (minutes: number | null | undefined) => {
  if (minutes === null || minutes === undefined) {
    return "Not recorded";
  }

  const whole = Math.max(0, Math.round(minutes));
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;

  if (hours === 0) {
    return `${rest} min`;
  }

  if (rest === 0) {
    return `${hours} h`;
  }

  return `${hours} h ${rest} min`;
};

export const statusLabel = (value: string) => {
  const spaced = value
    .replaceAll(/[_-]+/gu, " ")
    .replaceAll(/\s+/gu, " ")
    .trim()
    .toLowerCase();

  if (spaced.length === 0) {
    return "Not recorded";
  }

  return `${spaced.charAt(0).toUpperCase()}${spaced.slice(1)}`;
};
