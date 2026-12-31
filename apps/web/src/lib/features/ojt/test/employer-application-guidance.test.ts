import { describe, expect, it } from "vite-plus/test";

import {
  employerActionConfirm,
  employerNextAction,
} from "@/lib/features/ojt/employer-application-guidance";

describe("the next application action", () => {
  it("asks for a review while no answer exists", () => {
    const next = employerNextAction({
      offerDeadline: null,
      offerStatus: null,
      status: "submitted",
    });

    expect(next.key).toBe("review");
  });

  it("asks for a review while the application is under review", () => {
    const next = employerNextAction({
      offerDeadline: null,
      offerStatus: null,
      status: "under_review",
    });

    expect(next.key).toBe("review");
  });

  it("asks for the interview or the offer after a shortlist", () => {
    const next = employerNextAction({
      offerDeadline: null,
      offerStatus: null,
      status: "shortlisted",
    });

    expect(next.key).toBe("interview");
  });

  it("asks for the offer after the interview", () => {
    const next = employerNextAction({
      offerDeadline: null,
      offerStatus: null,
      status: "interview",
    });

    expect(next.key).toBe("offer");
    expect(next.detail).toMatch(/not clearance to start/u);
  });

  it("waits for the student answer while the offer is open", () => {
    const next = employerNextAction({
      offerDeadline: "20 December 2026",
      offerStatus: "open",
      status: "offered",
    });

    expect(next.key).toBe("wait");
    expect(next.detail).toContain("20 December 2026");
  });

  it("asks for a decision when the offer is no longer open", () => {
    const next = employerNextAction({
      offerDeadline: null,
      offerStatus: "withdrawn",
      status: "offered",
    });

    expect(next.key).toBe("decide");
  });

  it("hands the accepted application to the adviser", () => {
    const next = employerNextAction({
      offerDeadline: null,
      offerStatus: "accepted",
      status: "accepted",
    });

    expect(next.key).toBe("none");
  });

  it("closes a rejected or withdrawn application", () => {
    for (const status of ["rejected", "withdrawn"] as const) {
      const next = employerNextAction({
        offerDeadline: null,
        offerStatus: null,
        status,
      });

      expect(next.key).toBe("none");
    }
  });
});

describe("the costly action confirm", () => {
  const record = {
    companyName: "Northwind Systems Inc.",
    postingTitle: "IT Support Intern",
    studentName: "Marco Diaz",
  };

  it("names the record and the effect for a sent offer", () => {
    const confirm = employerActionConfirm({
      ...record,
      deadline: "20 December 2026",
    });

    expect(confirm.title).toBe("Send this offer?");
    expect(confirm.confirmLabel).toBe("Send the offer");
    expect(
      [
        "Marco Diaz",
        "IT Support Intern",
        "Northwind Systems Inc.",
        "20 December 2026",
        "not clearance to start OJT",
      ].map((part) => confirm.detail.includes(part))
    ).toStrictEqual([true, true, true, true, true]);
  });

  it("names the record and the effect for a withdrawn offer", () => {
    const confirm = employerActionConfirm({
      ...record,
      deadline: null,
      effect: "withdraw_offer",
    });

    expect(confirm.title).toBe("Withdraw this offer?");
    expect(confirm.confirmLabel).toBe("Withdraw the offer");
    expect(
      [
        "Marco Diaz",
        "IT Support Intern",
        "Northwind Systems Inc.",
        "returns to the shortlist",
      ].map((part) => confirm.detail.includes(part))
    ).toStrictEqual([true, true, true, true]);
  });

  it("names the record and the effect for a rejection", () => {
    const confirm = employerActionConfirm({
      ...record,
      deadline: null,
      effect: "reject_application",
    });

    expect(confirm.title).toBe("Reject this application?");
    expect(confirm.confirmLabel).toBe("Reject the application");
    expect(
      [
        "Marco Diaz",
        "IT Support Intern",
        "Northwind Systems Inc.",
        "cannot undo",
      ].map((part) => confirm.detail.includes(part))
    ).toStrictEqual([true, true, true, true]);
  });
});
