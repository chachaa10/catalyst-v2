/**
 * The exact feedback text from the admin action feedback register.
 * Source: docs/uiux/01-admin/04-action-feedback-register.md
 * A variable sits in angle brackets.
 */
export interface FeedbackEntry {
  /** The action key, for example `term.save`. */
  id: string;
  /** The screen ID, for example `ADM-SC-003`. */
  screen: string;
  /** The action name from the register. */
  action: string;
  /** The exact success text. */
  success: string;
  /** The exact failure text. */
  failure: string;
  /** The text that the live region announces. */
  announce: string;
}

/** The register key for one action. */
export const feedback = {
  resendFailedNotice: {
    action: "Resend a failed notice",
    announce: "Notice sent.",
    failure: "The notice was not sent. The email service refused it. [Retry]",
    id: "ADM-AF-001",
    screen: "ADM-SC-001",
    success: "Notice sent. [View the notice]",
  },
  createTerm: {
    action: "Create a term",
    announce: "Create a term form.",
    failure: "The form did not open. [Retry]",
    id: "ADM-AF-002",
    screen: "ADM-SC-002",
    success: "The form opens with the focus on the code field.",
  },
  saveTerm: {
    action: "Save a term",
    announce: "Term saved.",
    failure:
      "The term was not saved. `<field error>`. Fix the field and save again.",
    id: "ADM-AF-003",
    screen: "ADM-SC-003",
    success: "Term saved. [View the term]",
  },
  setTermActive: {
    action: "Set a term active",
    announce: "Term set active.",
    failure: "The term was not set active. `<reason>`. [Retry]",
    id: "ADM-AF-004",
    screen: "ADM-SC-003",
    success: "Term set active. The current term is closed.",
  },
  closeTerm: {
    action: "Close a term",
    announce: "Term closed.",
    failure: "The term was not closed. `<reason>`. [Retry]",
    id: "ADM-AF-005",
    screen: "ADM-SC-003",
    success: "Term closed.",
  },
  createSection: {
    action: "Create a section",
    announce: "Create a section form.",
    failure: "The form did not open. [Retry]",
    id: "ADM-AF-006",
    screen: "ADM-SC-004",
    success: "The form opens with the focus on the code field.",
  },
  saveSection: {
    action: "Save a section",
    announce: "Section saved.",
    failure:
      "The section was not saved. `<field error>`. Fix the field and save again.",
    id: "ADM-AF-007",
    screen: "ADM-SC-005",
    success: "Section saved.",
  },
  createSectionCourse: {
    action: "Create a section course",
    announce: "Create a section course form.",
    failure: "The form did not open. [Retry]",
    id: "ADM-AF-008",
    screen: "ADM-SC-006",
    success: "The form opens with the focus on the course field.",
  },
  saveSectionCourse: {
    action: "Save a section course",
    announce: "Section course saved.",
    failure:
      "The section course was not saved. `<field error>`. Fix the field and save again.",
    id: "ADM-AF-009",
    screen: "ADM-SC-007",
    success: "Section course saved.",
  },
  changeAdviser: {
    action: "Change the adviser",
    announce: "Adviser changed.",
    failure: "The adviser was not changed. `<reason>`. [Retry]",
    id: "ADM-AF-010",
    screen: "ADM-SC-007",
    success: "Adviser changed to `<name>`.",
  },
  addHoliday: {
    action: "Add a holiday",
    announce: "Holiday added. Undo.",
    failure:
      "The holiday was not added. The date is already a holiday. [Choose another date]",
    id: "ADM-AF-011",
    screen: "ADM-SC-008",
    success: "Holiday added. [Undo]",
  },
  removeHoliday: {
    action: "Remove a holiday",
    announce: "Holiday removed. Undo.",
    failure: "The holiday was not removed. `<reason>`. [Retry]",
    id: "ADM-AF-012",
    screen: "ADM-SC-008",
    success: "Holiday removed. [Undo]",
  },
  filterStudents: {
    action: "Filter the students",
    announce: "12 students match.",
    failure: "The filter did not apply. [Retry]",
    id: "ADM-AF-013",
    screen: "ADM-SC-009",
    success: "12 students match.",
  },
  selectRows: {
    action: "Select rows",
    announce: "3 selected.",
    failure: "None. The checkbox is local.",
    id: "ADM-AF-014",
    screen: "ADM-SC-009",
    success: "3 selected.",
  },
  importStudents: {
    action: "Import students",
    announce: "Import students.",
    failure: "The import did not open. [Retry]",
    id: "ADM-AF-015",
    screen: "ADM-SC-009",
    success: "The import opens at step 1.",
  },
  createAccounts: {
    action: "Create accounts",
    announce: "18 of 20 accounts created.",
    failure: "The accounts were not created. `<reason>`. [Retry]",
    id: "ADM-AF-016",
    screen: "ADM-SC-009",
    success: "18 of 20 accounts created. 2 rows hold no email. [View the rows]",
  },
  saveStudent: {
    action: "Save a student",
    announce: "Student saved.",
    failure:
      "The student was not saved. `<field error>`. Fix the field and save again.",
    id: "ADM-AF-017",
    screen: "ADM-SC-010",
    success: "Student saved.",
  },
  uploadCsv: {
    action: "Upload the CSV",
    announce: "File loaded. 20 rows.",
    failure: "The file was not loaded. `<error>`. [Choose another file]",
    id: "ADM-AF-018",
    screen: "ADM-SC-011",
    success: "File loaded. 20 rows. [Preview]",
  },
  previewRows: {
    action: "Preview the rows",
    announce: "18 valid. 2 errors.",
    failure: "The preview did not load. [Retry]",
    id: "ADM-AF-019",
    screen: "ADM-SC-011",
    success: "18 valid. 2 errors. [Save valid rows]",
  },
  saveValidRows: {
    action: "Save the valid rows",
    announce: "18 students created. 2 failed.",
    failure: "The save did not run. `<reason>`. [Retry]",
    id: "ADM-AF-020",
    screen: "ADM-SC-011",
    success: "18 students created. 2 failed. [Download the error file]",
  },
  inviteStaffAccount: {
    action: "Invite a staff account",
    announce: "Invite a staff account.",
    failure: "The form did not open. [Retry]",
    id: "ADM-AF-021",
    screen: "ADM-SC-012",
    success: "The invitation form opens.",
  },
  deactivateAccount: {
    action: "Deactivate an account",
    announce: "Account deactivated.",
    failure: "The account was not deactivated. `<reason>`. [Retry]",
    id: "ADM-AF-022",
    screen: "ADM-SC-012",
    success: "Account deactivated.",
  },
  sendInvitation: {
    action: "Send an invitation",
    announce: "Invitation sent.",
    failure: "The invitation was not sent. `<reason>`. [Retry]",
    id: "ADM-AF-023",
    screen: "ADM-SC-013",
    success: "Invitation sent to `<email>`.",
  },
  togglePermission: {
    action: "Toggle a permission",
    announce: "term: create for Adviser is on.",
    failure: "The cell did not change. [Retry]",
    id: "ADM-AF-024",
    screen: "ADM-SC-014",
    success: "term: create for Adviser is on.",
  },
  saveMatrix: {
    action: "Save the matrix",
    announce: "Permissions saved.",
    failure:
      "The permissions were not saved. The save would lock out every admin. [Fix the cells]",
    id: "ADM-AF-025",
    screen: "ADM-SC-014",
    success: "Permissions saved.",
  },
  approveCompany: {
    action: "Approve a company",
    announce: "Company approved.",
    failure: "The company was not approved. `<reason>`. [Retry]",
    id: "ADM-AF-026",
    screen: "ADM-SC-016",
    success: "Company approved. The employer is told.",
  },
  rejectCompany: {
    action: "Reject a company",
    announce: "Company rejected.",
    failure: "The company was not rejected. `<reason>`. [Retry]",
    id: "ADM-AF-027",
    screen: "ADM-SC-016",
    success: "Company rejected. The employer sees the reason.",
  },
  suspendCompany: {
    action: "Suspend a company",
    announce: "Company suspended.",
    failure: "The company was not suspended. `<reason>`. [Retry]",
    id: "ADM-AF-028",
    screen: "ADM-SC-016",
    success: "Company suspended. The employer is told.",
  },
  reinstateCompany: {
    action: "Reinstate a company",
    announce: "Company reinstated.",
    failure: "The company was not reinstated. `<reason>`. [Retry]",
    id: "ADM-AF-029",
    screen: "ADM-SC-016",
    success: "Company reinstated. The employer is told.",
  },
  readCompanyFile: {
    action: "Read a company file",
    announce: "File opened.",
    failure: "The file did not open. [Download]",
    id: "ADM-AF-030",
    screen: "ADM-SC-016",
    success: "The file opens in the viewer.",
  },
  approveMembership: {
    action: "Approve a membership",
    announce: "Membership approved.",
    failure:
      "The membership was not approved. The employer holds an active membership. [View it]",
    id: "ADM-AF-031",
    screen: "ADM-SC-017",
    success: "Membership approved. The employer is told.",
  },
  rejectMembership: {
    action: "Reject a membership",
    announce: "Membership rejected.",
    failure: "The membership was not rejected. `<reason>`. [Retry]",
    id: "ADM-AF-032",
    screen: "ADM-SC-017",
    success: "Membership rejected. The employer sees the reason.",
  },
  revokeMembership: {
    action: "Revoke a membership",
    announce: "Membership revoked.",
    failure: "The membership was not revoked. `<reason>`. [Retry]",
    id: "ADM-AF-033",
    screen: "ADM-SC-017",
    success: "Membership revoked. The employer is told.",
  },
  assignAuditor: {
    action: "Assign an auditor",
    announce: "Case assigned.",
    failure: "The case was not assigned. `<reason>`. [Retry]",
    id: "ADM-AF-034",
    screen: "ADM-SC-018",
    success: "Case assigned to `<name>`. The auditor is told.",
  },
  reassignAuditor: {
    action: "Reassign an auditor",
    announce: "Case reassigned.",
    failure: "The case was not reassigned. `<reason>`. [Retry]",
    id: "ADM-AF-035",
    screen: "ADM-SC-018",
    success: "Case reassigned to `<name>`.",
  },
  reopenCase: {
    action: "Reopen a case",
    announce: "Case reopened.",
    failure:
      "The case was not reopened. The case is not submitted. [View the case]",
    id: "ADM-AF-036",
    screen: "ADM-SC-018",
    success: "Case reopened. The auditor is told.",
  },
  endPlacement: {
    action: "End a placement",
    announce: "Placement ended.",
    failure: "The placement was not ended. `<reason>`. [Retry]",
    id: "ADM-AF-037",
    screen: "ADM-SC-019",
    success: "Placement ended. The student and the employer are told.",
  },
  movePlacement: {
    action: "Hand the placement to another adviser",
    announce: "Placement handed over.",
    failure: "The placement was not moved. `<reason>` [Choose another adviser]",
    id: "ADM-AF-038",
    screen: "ADM-SC-019",
    success: "Placement handed to `<name>`. The former adviser lost access.",
  },
  openEvaluationTab: {
    action: "Open the evaluation tab",
    announce: "Evaluation tab.",
    failure: "The evaluation did not load. [Retry]",
    id: "ADM-AF-039",
    screen: "ADM-SC-019",
    success: "The evaluation opens.",
  },
  openCompletionTab: {
    action: "Open the completion tab",
    announce: "Completion tab.",
    failure: "The completion did not load. [Retry]",
    id: "ADM-AF-040",
    screen: "ADM-SC-019",
    success: "The completion opens.",
  },
  reopenEvaluation: {
    action: "Reopen an evaluation",
    announce: "Evaluation reopened.",
    failure:
      "The evaluation was not reopened. The evaluation is not submitted. [View it]",
    id: "ADM-AF-041",
    screen: "ADM-SC-019",
    success: "Evaluation reopened. The adviser is told.",
  },
  overrideCompletion: {
    action: "Override the completion",
    announce: "Completion overridden.",
    failure:
      "The completion was not overridden. The approved hours are short. [View the hours]",
    id: "ADM-AF-042",
    screen: "ADM-SC-019",
    success: "Completion overridden. The student is told.",
  },
  filterAuditTrail: {
    action: "Filter the audit trail",
    announce: "12 rows match.",
    failure: "The audit did not load. [Retry]",
    id: "ADM-AF-043",
    screen: "ADM-SC-020",
    success: "12 rows match.",
  },
  exportReport: {
    action: "Export the report",
    announce: "Export started.",
    failure: "The export did not start. [Retry]",
    id: "ADM-AF-044",
    screen: "ADM-SC-021",
    success: "The export started. [Download]",
  },
  filterReport: {
    action: "Filter the report",
    announce: "12 rows match.",
    failure: "The filter did not apply. [Retry]",
    id: "ADM-AF-045",
    screen: "ADM-SC-022",
    success: "12 rows match.",
  },
  sortReport: {
    action: "Sort the report",
    announce: "Sorted by `<column>`, `<direction>`.",
    failure: "The sort did not apply. [Retry]",
    id: "ADM-AF-046",
    screen: "ADM-SC-022",
    success: "Sorted by `<column>`, `<direction>`.",
  },
  exportReportDetail: {
    action: "Export the report detail",
    announce: "Export started.",
    failure: "The export did not start. [Retry]",
    id: "ADM-AF-047",
    screen: "ADM-SC-022",
    success: "The export started. [Download]",
  },
  filterArchive: {
    action: "Filter the archive",
    announce: "12 rows match.",
    failure: "The filter did not apply. [Retry]",
    id: "ADM-AF-048",
    screen: "ADM-SC-023",
    success: "12 rows match.",
  },
  approveDataRequest: {
    action: "Approve a data request",
    announce: "Request approved.",
    failure: "The request was not approved. `<reason>`. [Retry]",
    id: "ADM-AF-049",
    screen: "ADM-SC-024",
    success: "Request approved. The student is told.",
  },
  rejectDataRequest: {
    action: "Reject a data request",
    announce: "Request rejected.",
    failure: "The request was not rejected. `<reason>`. [Retry]",
    id: "ADM-AF-050",
    screen: "ADM-SC-024",
    success: "Request rejected. The student sees the reason.",
  },
  saveOjtHours: {
    action: "Save the OJT hours",
    announce: "OJT hours saved.",
    failure: "The hours were not saved. `<reason>`. [Retry]",
    id: "ADM-AF-051",
    screen: "ADM-SC-025",
    success: "OJT hours saved.",
  },
} as const satisfies Record<string, FeedbackEntry>;

export type FeedbackKey = keyof typeof feedback;

/** Replace one `<name>` placeholder in a feedback string. */
export const fill = (text: string, values: Record<string, string>): string => {
  let result = text;
  for (const [key, value] of Object.entries(values)) {
    result = result.replaceAll(`<${key}>`, value);
  }
  return result;
};
