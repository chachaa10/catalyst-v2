import { inboxBodyMaxLength } from "@catalyst-v2/core/notifications/contract";
import {
  explanationMaxLength,
  journalBodyMaxLength,
  maxTimeIntervals,
  warAccomplishmentMaxLength,
} from "@catalyst-v2/core/ojt-records/contract";

const validationCopy = new Map<string, string>([
  ["validation:attachment_mime_invalid", "Upload a PDF, JPG, or PNG file."],
  [
    "validation:break_minutes_integer",
    "Enter break minutes as a whole number.",
  ],
  ["validation:break_minutes_negative", "Break minutes cannot be negative."],
  [
    "validation:break_minutes_too_long",
    "Break minutes must be one day or less.",
  ],
  ["validation:end_time_required", "Enter an end time."],
  [
    "validation:explanation_too_long",
    `Keep the explanation to ${explanationMaxLength} characters or fewer.`,
  ],
  ["validation:journal_entry_date_invalid", "Enter a valid entry date."],
  [
    "validation:journal_entry_too_long",
    `Keep the journal entry to ${journalBodyMaxLength} characters or fewer.`,
  ],
  ["validation:message_required", "Enter a message."],
  [
    "validation:message_too_long",
    `Keep the message to ${inboxBodyMaxLength} characters or fewer.`,
  ],
  ["validation:notice_required", "No notice was selected."],
  ["validation:start_time_required", "Enter a start time."],
  [
    "validation:time_intervals_too_many",
    `Use up to ${maxTimeIntervals} work intervals.`,
  ],
  [
    "validation:war_accomplishments_too_long",
    `Keep each day's accomplishments to ${warAccomplishmentMaxLength} characters or fewer.`,
  ],
  [
    "validation:war_content_hash_invalid",
    "Print the report summary again to load the current version hash.",
  ],
  ["validation:week_date_invalid", "Choose a valid week date."],
  ["validation:work_date_invalid", "Enter a valid work date."],
]);

export const validationSentenceFor = (code: string) => {
  if (!code.startsWith("validation:")) {
    return code;
  }

  return validationCopy.get(code) ?? "Check this entry and try again.";
};
