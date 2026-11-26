/**
 * Issue 35: the screen names the next actor and the posting eligibility.
 * These helpers turn the record state into short, honest copy. The server
 * keeps the rules. The copy never promises a start before clearance.
 */
import { describe, expect, it } from "vitest";

import {
  applicationGuidance,
  offerResponseGuidance,
} from "../src/lib/ojt/application-guidance";
import { postingEligibilityNote } from "../src/lib/ojt/posting-eligibility";

describe("application guidance", () => {
  it("names the company while the application waits for a decision", () => {
    const guidance = applicationGuidance({
      offerStatus: null,
      status: "under_review",
    });

    expect(guidance.nextActor).toBe("company");
    expect(guidance.nextActorLabel).toBe("The company");
    expect(guidance.nextAction).toMatch(/review/u);
  });

  it("names the student while an offer waits for an answer", () => {
    const guidance = applicationGuidance({
      offerStatus: "open",
      status: "offered",
    });

    expect(guidance.nextActor).toBe("student");
    expect(guidance.nextActorLabel).toBe("You");
    expect(guidance.nextAction).toMatch(/answer the offer/u);
  });

  it("names the adviser after an accepted offer and denies a start", () => {
    const guidance = applicationGuidance({
      offerStatus: "accepted",
      status: "accepted",
    });

    expect(guidance.nextActor).toBe("adviser");
    expect(guidance.nextAction).toMatch(/initial folder/u);
    expect(guidance.nextAction).toMatch(/not clearance to start/u);
  });

  it("gives no next actor after a rejection or a withdrawal", () => {
    for (const status of ["rejected", "withdrawn"] as const) {
      const guidance = applicationGuidance({ offerStatus: null, status });
      expect(guidance.nextActor).toBe("none");
      expect(guidance.nextActorLabel).toBe("No action");
    }
  });
});

describe("offer response guidance", () => {
  it("names the record and the effect before an acceptance", () => {
    const guidance = offerResponseGuidance({
      companyName: "Northwind Systems Inc.",
      postingTitle: "IT Support Intern",
      response: "accept",
    });

    expect(guidance.title).toBe("Accept this offer?");
    expect(guidance.detail).toContain("Northwind Systems Inc.");
    expect(guidance.detail).toContain("IT Support Intern");
    expect(guidance.detail).toMatch(/other open applications/u);
    expect(guidance.detail).toMatch(/does not clear you to start/u);
  });

  it("names the record and the effect before a decline", () => {
    const guidance = offerResponseGuidance({
      companyName: "Northwind Systems Inc.",
      postingTitle: "IT Support Intern",
      response: "decline",
    });

    expect(guidance.title).toBe("Decline this offer?");
    expect(guidance.detail).toContain("Northwind Systems Inc.");
    expect(guidance.detail).toMatch(/company sees your answer/u);
  });
});

describe("posting eligibility note", () => {
  it("states that the student applied already", () => {
    const note = postingEligibilityNote({
      alreadyApplied: true,
      hasActivePlacement: false,
      ojtStartYear: 4,
      yearLevel: 4,
    });

    expect(note.state).toBe("applied");
    expect(note.label).toBe("You applied");
  });

  it("states the active placement blocker", () => {
    const note = postingEligibilityNote({
      alreadyApplied: false,
      hasActivePlacement: true,
      ojtStartYear: 4,
      yearLevel: 4,
    });

    expect(note.state).toBe("blocked");
    expect(note.label).toBe("Not eligible now");
    expect(note.detail).toMatch(/active placement/u);
  });

  it("states the year level blocker", () => {
    const note = postingEligibilityNote({
      alreadyApplied: false,
      hasActivePlacement: false,
      ojtStartYear: 4,
      yearLevel: 3,
    });

    expect(note.state).toBe("blocked");
    expect(note.detail).toContain("year 4");
    expect(note.detail).toContain("year 3");
  });

  it("names the rule when the own year level is unknown", () => {
    const note = postingEligibilityNote({
      alreadyApplied: false,
      hasActivePlacement: false,
      ojtStartYear: 4,
      yearLevel: null,
    });

    expect(note.state).toBe("unknown");
    expect(note.label).toBe("Check eligibility");
    expect(note.detail).toContain("year 4");
  });

  it("confirms the simple open case", () => {
    const note = postingEligibilityNote({
      alreadyApplied: false,
      hasActivePlacement: false,
      ojtStartYear: 4,
      yearLevel: 4,
    });

    expect(note.state).toBe("open");
    expect(note.label).toBe("Eligible to apply");
  });
});
