export interface StudentSummary {
  accountStatus: string;
  email: string;
  placementStatus: string;
  program: string;
  section: string;
  sectionCourse: string;
  studentId: string;
  term: string;
  yearLevel: string;
}

export interface RecordStep {
  description: string;
  label: string;
  state: "done" | "current" | "pending";
}

export interface AccountRow {
  label: string;
  value: string;
}

const placementStateFor = (status: string): "done" | "current" | "pending" => {
  if (status === "completed") {
    return "done";
  }
  if (status === "active") {
    return "current";
  }
  return "pending";
};

const placementDescriptionFor = (status: string): string => {
  if (status === "active") {
    return "Placement is active.";
  }
  if (status === "completed") {
    return "Placement is complete.";
  }
  if (status === "ended") {
    return "Placement ended.";
  }
  return "No company assigned yet.";
};

export const stepsFor = (student: StudentSummary): RecordStep[] => [
  {
    description: "Identity record is present.",
    label: "Student record",
    state: "done",
  },
  {
    description: placementDescriptionFor(student.placementStatus),
    label: "Placement",
    state: placementStateFor(student.placementStatus),
  },
  {
    description: "Weekly report tracking is not connected yet.",
    label: "Weekly reports",
    state: "pending",
  },
  {
    description:
      student.placementStatus === "completed"
        ? "Placement requirements are complete."
        : "Completion stays open until the placement finishes.",
    label: "Completion",
    state: student.placementStatus === "completed" ? "done" : "pending",
  },
];

export const accountRowsFor = (student: StudentSummary): AccountRow[] => [
  { label: "Student ID", value: student.studentId },
  { label: "Email", value: student.email || "No email" },
  { label: "Year level", value: student.yearLevel },
  { label: "Term", value: student.term },
];

export const messageFor = (form: unknown): string => {
  if (form && typeof form === "object" && "message" in form) {
    return String((form as { message: unknown }).message ?? "");
  }
  return "";
};

export interface StudentView {
  accountRows: AccountRow[];
  message: string;
  steps: RecordStep[];
}

export interface AssignmentView {
  message: string;
  saved: boolean;
}

export const assignmentFor = (form: unknown): AssignmentView => {
  if (!form || typeof form !== "object") {
    return { message: "", saved: false };
  }
  const value = form as { assignMessage?: unknown; assigned?: unknown };
  return {
    message: typeof value.assignMessage === "string" ? value.assignMessage : "",
    saved: value.assigned === true,
  };
};

export const studentView = (
  student: StudentSummary,
  form: unknown
): StudentView => ({
  accountRows: accountRowsFor(student),
  message: messageFor(form),
  steps: stepsFor(student),
});
