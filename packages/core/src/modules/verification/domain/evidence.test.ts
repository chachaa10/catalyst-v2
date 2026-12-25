import { describe, expect, it } from "vite-plus/test";

import {
  evidenceCorrectionEnd,
  evidenceDateKey,
  evidenceGraceEnd,
  evidenceReminderDayFor,
  evidenceRestrictedAt,
  evidenceReturnState,
  evidenceStatusAt,
  evidenceToday,
} from "./evidence";

const day = 86_400_000;
const date = (value: string) => new Date(`${value}T00:00:00.000Z`);

const facts = (
  overrides: Partial<Parameters<typeof evidenceRestrictedAt>[0]> = {}
) => ({
  corrections: 0,
  expiry: date("2026-01-01"),
  extensionStart: null,
  pending: false,
  required: true,
  submitted: null,
  ...overrides,
});

describe("evidence renewal clock", () => {
  it("keeps the grace period through day 30 and restricts on day 31", () => {
    const obligation = facts();

    expect(
      evidenceRestrictedAt(obligation, evidenceGraceEnd(date("2026-01-01")))
    ).toBeFalsy();
    expect(
      evidenceRestrictedAt(
        obligation,
        new Date(evidenceGraceEnd(date("2026-01-01")).getTime() + day)
      )
    ).toBeTruthy();
  });

  it("preserves eligibility for a timely renewal under review after day 30", () => {
    const obligation = facts({
      pending: true,
      submitted: date("2026-01-31"),
    });

    const day31 = date("2026-02-01");

    expect(evidenceRestrictedAt(obligation, day31)).toBeFalsy();
    expect(evidenceStatusAt(obligation, day31)).toBe("under_review");
  });

  it("restricts a late renewal while it is under review", () => {
    const obligation = facts({
      pending: true,
      submitted: date("2026-02-01"),
    });

    expect(evidenceRestrictedAt(obligation, date("2026-02-01"))).toBeTruthy();
    expect(evidenceStatusAt(obligation, date("2026-02-01"))).toBe("restricted");
  });

  it("grants one seven-calendar-day correction window after a timely return after day 30", () => {
    const returnedOn = date("2026-02-10");

    const updated = evidenceReturnState(
      facts({ pending: true, submitted: date("2026-01-31") }),
      returnedOn
    );

    const returned = facts({
      ...updated,
      pending: false,
    });

    expect(updated).toStrictEqual({
      corrections: 1,
      extensionStart: returnedOn,
    });
    expect(evidenceDateKey(evidenceCorrectionEnd(returnedOn))).toBe(
      "2026-02-17"
    );
    expect(evidenceRestrictedAt(returned, date("2026-02-17"))).toBeFalsy();
    expect(evidenceRestrictedAt(returned, date("2026-02-18"))).toBeTruthy();
    expect(evidenceStatusAt(returned, date("2026-02-11"))).toBe(
      "correction_window"
    );
  });

  it("keeps eligibility while a correction submitted inside the window awaits review", () => {
    const extensionStart = date("2026-02-10");

    const correction = facts({
      corrections: 1,
      extensionStart,
      pending: true,
      submitted: date("2026-02-17"),
    });

    expect(evidenceRestrictedAt(correction, date("2026-03-01"))).toBeFalsy();
    expect(evidenceStatusAt(correction, date("2026-03-01"))).toBe(
      "correction_review"
    );
  });

  it("grants no new window on a second return", () => {
    const first = evidenceReturnState(
      facts({ pending: true, submitted: date("2026-01-31") }),
      date("2026-02-10")
    );

    const second = evidenceReturnState(
      facts({
        corrections: first.corrections,
        extensionStart: first.extensionStart,
        pending: true,
        submitted: date("2026-02-12"),
      }),
      date("2026-02-12")
    );

    const returned = facts({
      corrections: second.corrections,
      extensionStart: second.extensionStart,
      pending: false,
      submitted: date("2026-02-12"),
    });

    expect(second.corrections).toBe(2);
    expect(second.extensionStart).toStrictEqual(date("2026-02-10"));
    expect(evidenceRestrictedAt(returned, date("2026-02-12"))).toBeTruthy();
  });

  it("does not grant an extension when a return happens inside the grace period", () => {
    const updated = evidenceReturnState(
      facts({ pending: true, submitted: date("2026-01-10") }),
      date("2026-01-20")
    );

    expect(updated).toStrictEqual({
      corrections: 1,
      extensionStart: null,
    });
  });

  it("reminds exactly 30, 14 and 7 days before expiry", () => {
    const expiry = date("2026-03-01");

    expect(evidenceReminderDayFor(expiry, date("2026-01-30"))).toBe(30);
    expect(evidenceReminderDayFor(expiry, date("2026-02-15"))).toBe(14);
    expect(evidenceReminderDayFor(expiry, date("2026-02-22"))).toBe(7);
    expect(evidenceReminderDayFor(expiry, date("2026-02-23"))).toBeNull();
  });

  it("uses Philippine calendar days", () => {
    expect(
      evidenceDateKey(evidenceToday(new Date("2026-01-01T16:30:00.000Z")))
    ).toBe("2026-01-02");
  });
});
