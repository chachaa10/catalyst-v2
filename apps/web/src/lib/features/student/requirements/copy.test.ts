import type {
  RequirementBlockedReasonCode,
  RequirementFileProblemFacts,
  RequirementFolderSummary,
} from "@catalyst-v2/core/requirements";
import { describe, expect, it } from "vite-plus/test";

import {
  requirementFileProblemCopy,
  requirementFolderSummaryCopy,
  requirementMinutesLabel,
  requirementReasonCodeCopyFor,
  requirementReasonCopyFor,
  uploadErrorForFormats,
} from "./copy.js";

const facts = {
  label: "Company Acceptance Form",
  officialMinutes: 0,
  targetMinutes: 18_000,
};

const emptyFacts = {
  label: null,
  officialMinutes: null,
  targetMinutes: null,
};

describe("requirements copy", () => {
  it("formats minutes", () => {
    expect([0, 45, 180, 195].map(requirementMinutesLabel)).toStrictEqual([
      "0 min",
      "45 min",
      "3 h",
      "3 h 15 min",
    ]);
  });

  it("maps hours reasons", () => {
    expect(
      (
        [
          "hours_no_placement",
          "hours_no_target",
          "hours_below_target",
          "hours_gate_not_open",
        ] satisfies readonly RequirementBlockedReasonCode[]
      ).map((code) => requirementReasonCopyFor({ code, facts }))
    ).toStrictEqual([
      "Confirm your placement to see the approved hours gate.",
      "The school has not confirmed the hours target for this program.",
      "Official approved hours are 0 min of 300 h. Final requirements open when official hours reach 300 h.",
      "Final requirements open when official approved hours reach the target.",
    ]);
  });

  it("maps template and lock reasons", () => {
    expect(
      (
        [
          "pef_no_placement",
          "pef_no_target",
          "pef_below_target",
          "placement_required",
          "placement_closed",
          "requirement_superseded",
          "requirement_waived",
        ] satisfies readonly RequirementBlockedReasonCode[]
      ).map((code) => requirementReasonCopyFor({ code, facts }))
    ).toStrictEqual([
      "The evaluation form opens after your placement is cleared and approved hours reach the target.",
      "The evaluation form opens after your school confirms the hours target. Official approved hours are 0 min.",
      "The evaluation form opens after approved hours reach the target. Official approved hours are 0 min of 300 h.",
      "Requirements open after placement confirmation.",
      "This placement is closed. Records are read-only.",
      "This requirement was superseded.",
      "This requirement was waived.",
    ]);
  });

  it("maps folder reasons with labels", () => {
    expect(
      (
        [
          "folder_slot_missing",
          "folder_slot_needs_revision",
          "folder_slot_superseded",
          "folder_slot_waived",
          "folder_slot_rejected",
          "folder_slot_not_ready",
        ] satisfies readonly RequirementBlockedReasonCode[]
      ).map((code) => requirementReasonCopyFor({ code, facts }))
    ).toStrictEqual([
      "Company Acceptance Form is missing. Upload a draft first.",
      "Company Acceptance Form needs a corrected file after the adviser's feedback.",
      "Company Acceptance Form was superseded.",
      "Company Acceptance Form was waived.",
      "Company Acceptance Form was rejected. Request a correction through Help and requests.",
      "Company Acceptance Form is not ready for folder submission.",
    ]);
  });

  it("maps folder placement reasons and summaries", () => {
    expect(
      [
        requirementReasonCopyFor({
          code: "folder_all_ready",
          facts: emptyFacts,
        }),
        requirementReasonCopyFor({
          code: "folder_placement_required",
          facts: emptyFacts,
        }),
        requirementReasonCopyFor({
          code: "folder_placement_closed",
          facts: emptyFacts,
        }),
        requirementReasonCodeCopyFor("folder_slot_not_ready"),
      ].join("\n")
    ).toBe(
      [
        "All required initial documents are already submitted or approved.",
        "Confirm your placement before submitting the initial folder.",
        "This placement is closed. Records are read-only.",
        "Document is not ready for folder submission.",
      ].join("\n")
    );

    expect(
      (
        [
          { code: "folder_summary_ready", readyCount: 0, total: 5 },
          { code: "folder_summary_submit", readyCount: 5, total: 5 },
        ] satisfies readonly RequirementFolderSummary[]
      ).map((summary) => requirementFolderSummaryCopy(summary))
    ).toStrictEqual([
      "0 of 5 initial documents are ready.",
      "5 of 5 initial documents are ready. Submit the folder to send drafts and corrections for review.",
    ]);
  });

  it("maps file problems and format labels", () => {
    expect(
      (
        [
          "file_failed_safety_check",
          "file_infected_scan",
          "file_empty",
          "file_too_large",
          "file_type_invalid",
        ] satisfies readonly RequirementFileProblemFacts["kind"][]
      ).map((kind) =>
        requirementFileProblemCopy({
          allowedFormatsLabel: "PDF",
          kind,
        })
      )
    ).toStrictEqual([
      "This file failed the safety check. Upload a clean PDF before submitting.",
      "The file failed the safety scan. Upload another file.",
      "The file is empty.",
      "The file is larger than 10 MB.",
      "Upload a PDF file.",
    ]);

    expect(uploadErrorForFormats("PDF, JPG or PNG")).toBe(
      "Upload a PDF, JPG or PNG file."
    );
  });
});
