import type { RoleKey } from "#lib/navigation/work-nav.ts";
import { roleLabels } from "#lib/navigation/work-nav.ts";

export interface RoleVocabularyEntry {
  readonly description: string;
  readonly label: string;
}

const roleDescriptions: Record<RoleKey, string> = {
  admin: "Manages accounts, school configuration and governance.",
  adviser:
    "The school official responsible for MOA records, deployment clearance, official hours, formal holds and completion.",
  auditor:
    "The school reviewer for business legitimacy, representative authority, replacement and posting takedowns.",
  company_representative:
    "The one person authorized to manage a company's recruitment in Catalyst.",
  student:
    "The learner who applies for or independently arranges an internship and completes the academic requirements.",
};

export const roleVocabulary: Record<RoleKey, RoleVocabularyEntry> = {
  admin: {
    description: roleDescriptions.admin,
    label: roleLabels.admin,
  },
  adviser: {
    description: roleDescriptions.adviser,
    label: roleLabels.adviser,
  },
  auditor: {
    description: roleDescriptions.auditor,
    label: roleLabels.auditor,
  },
  company_representative: {
    description: roleDescriptions.company_representative,
    label: roleLabels.company_representative,
  },
  student: {
    description: roleDescriptions.student,
    label: roleLabels.student,
  },
};
