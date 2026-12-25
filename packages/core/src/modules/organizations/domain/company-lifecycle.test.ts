import assert from "node:assert/strict";

import { describe, it } from "vite-plus/test";

import {
  archiveBlockerLabels,
  archiveBlockersFor,
  companyLifecycleStateLabels,
  lifecycleStateOf,
  restorationEvidenceGaps,
  restorationPlanFor,
} from "./company-lifecycle";

describe("company lifecycle policy", () => {
  it("maps database statuses and archival into five directory states", () => {
    assert.deepEqual(companyLifecycleStateLabels, {
      archived: "Archived",
      needs_revision: "Needs revision",
      pending_verification: "Pending verification",
      rejected: "Rejected",
      verified: "Verified",
    });
    assert.equal(
      lifecycleStateOf({ archivedAt: null, status: "pending_verification" }),
      "pending_verification"
    );
    assert.equal(
      lifecycleStateOf({ archivedAt: null, status: "needs_revision" }),
      "needs_revision"
    );
    assert.equal(
      lifecycleStateOf({ archivedAt: null, status: "verified" }),
      "verified"
    );
    assert.equal(
      lifecycleStateOf({ archivedAt: null, status: "rejected" }),
      "rejected"
    );
    assert.equal(
      lifecycleStateOf({
        archivedAt: new Date("2026-12-27"),
        status: "verified",
      }),
      "archived"
    );
  });

  it("lists every archival blocker in stable order", () => {
    const blockers = archiveBlockersFor({
      activePostings: 1,
      ongoingExternalPlacements: 1,
      ongoingInternalPlacements: 0,
      pendingReplacementRequests: 1,
      pendingVerificationRequests: 0,
      unresolvedApplications: 1,
      unresolvedOffers: 1,
    });

    assert.deepEqual(blockers, [
      "active_posting",
      "unresolved_application",
      "unresolved_offer",
      "ongoing_external_placement",
      "pending_replacement_request",
    ]);
    assert.match(archiveBlockerLabels.active_posting, /posting/u);
    assert.match(archiveBlockerLabels.unresolved_application, /application/u);
    assert.match(archiveBlockerLabels.unresolved_offer, /offer/u);
    assert.match(
      archiveBlockerLabels.ongoing_internal_placement,
      /internal placement/u
    );
    assert.match(
      archiveBlockerLabels.ongoing_external_placement,
      /external placement/u
    );
    assert.match(
      archiveBlockerLabels.pending_verification_request,
      /verification/u
    );
    assert.match(
      archiveBlockerLabels.pending_replacement_request,
      /replacement/u
    );
  });

  it("requests only missing, expired and outdated applicable evidence", () => {
    const today = new Date("2026-12-27T00:00:00.000Z");

    const gaps = restorationEvidenceGaps({
      obligations: [
        {
          expiry: new Date("2027-01-30T00:00:00.000Z"),
          id: "valid",
          name: "Permit",
          required: true,
          ruleId: "permit-2",
          submitted: null,
        },
        {
          expiry: new Date("2026-12-26T00:00:00.000Z"),
          id: "expired",
          name: "Tax",
          required: true,
          ruleId: "tax-1",
          submitted: null,
        },
      ],
      rules: [
        {
          applicability: "all",
          id: "permit-2",
          name: "Permit",
          organizationTypes: "*",
          required: true,
          trackExpiry: true,
          version: 2,
        },
        {
          applicability: "all",
          id: "tax-2",
          name: "Tax",
          organizationTypes: "*",
          required: true,
          trackExpiry: true,
          version: 2,
        },
        {
          applicability: "existing_company",
          id: "insurance-1",
          name: "Insurance",
          organizationTypes: "*",
          required: true,
          trackExpiry: true,
          version: 1,
        },
      ],
      today,
    });

    assert.deepEqual(
      gaps.map((gap) => ({
        name: gap.name,
        reason: gap.reason,
        ruleId: gap.ruleId,
      })),
      [
        { name: "Insurance", reason: "missing", ruleId: "insurance-1" },
        { name: "Tax", reason: "outdated", ruleId: "tax-2" },
      ]
    );
  });

  it("reuses verified approval only when every applicable evidence item is valid", () => {
    assert.deepEqual(
      restorationPlanFor({ evidenceGaps: [], previousStatus: "verified" }),
      {
        approvalReused: true,
        outcome: "reuse_approval",
        restorationPending: false,
        status: "verified",
      }
    );
    assert.deepEqual(
      restorationPlanFor({
        evidenceGaps: [
          {
            name: "Tax",
            obligationId: "expired",
            reason: "expired",
            ruleId: "tax-1",
            ruleVersion: 1,
          },
        ],
        previousStatus: "verified",
      }),
      {
        approvalReused: false,
        outcome: "request_evidence",
        restorationPending: true,
        status: "needs_revision",
      }
    );
    assert.deepEqual(
      restorationPlanFor({ evidenceGaps: [], previousStatus: "rejected" }),
      {
        approvalReused: false,
        outcome: "restore_previous",
        restorationPending: false,
        status: "rejected",
      }
    );
  });
});
