export type NotificationEmailPolicy = "configurable" | "required" | "school";

export interface NotificationPreferenceCategory {
  detail: string;
  emailPolicy: NotificationEmailPolicy;
  key: string;
  label: string;
}

export interface NotificationPreferencesView {
  categories: NotificationPreferenceCategory[];
  conversationRule: string;
  essentialRule: string;
  inAppRule: string;
  optionalRule: string;
}
