import type { NotificationPreferencesView } from "#lib/features/student/account/notification-preferences/types.ts";

export const readNotificationPreferences = () =>
  ({
    categories: [
      {
        detail:
          "Security alerts, sign-in changes and account correction decisions.",
        emailPolicy: "required",
        key: "account",
        label: "Account",
      },
      {
        detail:
          "Interview changes, offers, offer expiry and rejection decisions. Application submission emails follow school policy.",
        emailPolicy: "required",
        key: "applications",
        label: "Applications",
      },
      {
        detail:
          "Registration decisions and review updates for external placements.",
        emailPolicy: "required",
        key: "external-internship",
        label: "External internship",
      },
      {
        detail:
          "Placement confirmation, deployment clearance, suspension and termination notices.",
        emailPolicy: "required",
        key: "placement",
        label: "Placement",
      },
      {
        detail: "Returned requirements and document corrections.",
        emailPolicy: "required",
        key: "requirements",
        label: "Requirements",
      },
      {
        detail: "Time record corrections and attendance decisions.",
        emailPolicy: "required",
        key: "attendance",
        label: "Attendance",
      },
      {
        detail:
          "Returned weekly reports. Weekly report approval emails follow school policy.",
        emailPolicy: "required",
        key: "weekly-reports",
        label: "Weekly reports",
      },
      {
        detail: "Completion decisions and official completion notices.",
        emailPolicy: "required",
        key: "completion",
        label: "Completion",
      },
      {
        detail:
          "Replies in authorized conversations. The school configures email for conversation replies.",
        emailPolicy: "configurable",
        key: "messages",
        label: "Messages",
      },
      {
        detail:
          "Important school announcements by email. Routine announcements are optional under school policy.",
        emailPolicy: "school",
        key: "announcements",
        label: "Announcements",
      },
      {
        detail:
          "Support replies and request updates. Email follows school policy.",
        emailPolicy: "school",
        key: "support",
        label: "Support",
      },
    ],
    conversationRule:
      "Authorized conversation reply emails are configurable by the school.",
    essentialRule:
      "Essential academic and security communications stay enabled in-app and by email under school policy.",
    inAppRule:
      "Every event in the categories below is recorded in your Notifications. Reading a notice never completes its related task.",
    optionalRule:
      "Optional email events such as application submission, document approval and routine announcements follow school policy.",
  }) satisfies NotificationPreferencesView;
