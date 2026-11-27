/**
 * Ticket #40. The Employer application screen.
 *
 * The screen shows the next valid action for one application. A costly action
 * confirms with the record and the effect before the employer commits.
 */
import { describe, expect, it } from "vitest";

import {
  employerActionConfirm,
  employerNextAction,
} from "../src/lib/ojt/employer-application-guidance";

describe("the next application action", () => {
  it("asks for a review while no answer exists", () => {
    const next = employerNextAction({
      offerDeadline: null,
      offerStatus: null,
      status: "submitted",
    });
    expect(next.key).toBe("review");
    expect(next.label).toBe("New");
    expect(next.action).toBe("Review the application.");
    expect(next.detail).toContain("shortlist");
  });

  it("asks for the interview or the offer after a shortlist", () => {
    const next = employerNextAction({
      offerDeadline: null,
      offerStatus: null,
      status: "shortlisted",
    });
    expect(next.key).toBe("interview");
    expect(next.action).toBe("Record the interview or send one offer.");
  });

  it("asks for the offer after the interview", () => {
    const next = employerNextAction({
      offerDeadline: null,
      offerStatus: null,
      status: "interview",
    });
    expect(next.key).toBe("offer");
    expect(next.action).toBe("Send one open offer.");
    expect(next.detail).toContain("not clearance to start");
  });

  it("waits for the student answer while the offer is open", () => {
    const next = employerNextAction({
      offerDeadline: "20 December 2026",
      offerStatus: "open",
      status: "offered",
    });
    expect(next.key).toBe("wait");
    expect(next.label).toBe("Offer open");
    expect(next.action).toBe("Wait for the student answer.");
    expect(next.detail).toContain("20 December 2026");
    expect(next.detail).toContain("withdraw");
  });

  it("asks for a decision when the offer is no longer open", () => {
    const next = employerNextAction({
      offerDeadline: null,
      offerStatus: "withdrawn",
      status: "offered",
    });
    expect(next.key).toBe("decide");
    expect(next.action).toBe("Decide the next state.");
  });

  it("hands the accepted application to the adviser", () => {
    const next = employerNextAction({
      offerDeadline: null,
      offerStatus: "accepted",
      status: "accepted",
    });
    expect(next.key).toBe("none");
    expect(next.action).toBe("No application action is left.");
    expect(next.detail).toContain("OJT Adviser");
  });

  it("closes a rejected or withdrawn application", () => {
    for (const status of ["rejected", "withdrawn"] as const) {
      const next = employerNextAction({
        offerDeadline: null,
        offerStatus: null,
        status,
      });
      expect(next.key).toBe("none");
      expect(next.action).toBe("This application is closed.");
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
    expect(confirm.detail).toContain("Marco Diaz");
    expect(confirm.detail).toContain("IT Support Intern");
    expect(confirm.detail).toContain("Northwind Systems Inc.");
    expect(confirm.detail).toContain("20 December 2026");
    expect(confirm.detail).toContain("not clearance to start OJT");
  });

  it("names the record and the effect for a withdrawn offer", () => {
    const confirm = employerActionConfirm({
      ...record,
      deadline: null,
      effect: "withdraw_offer",
    });
    expect(confirm.title).toBe("Withdraw this offer?");
    expect(confirm.confirmLabel).toBe("Withdraw the offer");
    expect(confirm.detail).toContain("Marco Diaz");
    expect(confirm.detail).toContain("returns to the shortlist");
  });

  it("names the record and the effect for a rejection", () => {
    const confirm = employerActionConfirm({
      ...record,
      deadline: null,
      effect: "reject_application",
    });
    expect(confirm.title).toBe("Reject this application?");
    expect(confirm.confirmLabel).toBe("Reject the application");
    expect(confirm.detail).toContain("Marco Diaz");
    expect(confirm.detail).toContain("cannot undo");
  });
});
