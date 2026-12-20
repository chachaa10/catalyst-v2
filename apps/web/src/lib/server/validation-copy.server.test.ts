import { describe, expect, it } from "vite-plus/test";

import { validationSentenceFor } from "./validation-copy.server.js";

describe("validation copy", () => {
  it("maps every validation code to its sentence", () => {
    const codes = [
      "validation:attachment_mime_invalid",
      "validation:break_minutes_integer",
      "validation:break_minutes_negative",
      "validation:break_minutes_too_long",
      "validation:end_time_required",
      "validation:explanation_too_long",
      "validation:journal_entry_date_invalid",
      "validation:journal_entry_too_long",
      "validation:message_required",
      "validation:message_too_long",
      "validation:notice_required",
      "validation:start_time_required",
      "validation:time_intervals_too_many",
      "validation:war_accomplishments_too_long",
      "validation:war_content_hash_invalid",
      "validation:week_date_invalid",
      "validation:work_date_invalid",
    ];

    expect(codes.map(validationSentenceFor)).toStrictEqual([
      "Upload a PDF, JPG, or PNG file.",
      "Enter break minutes as a whole number.",
      "Break minutes cannot be negative.",
      "Break minutes must be one day or less.",
      "Enter an end time.",
      "Keep the explanation to 1000 characters or fewer.",
      "Enter a valid entry date.",
      "Keep the journal entry to 4000 characters or fewer.",
      "Enter a message.",
      "Keep the message to 4000 characters or fewer.",
      "No notice was selected.",
      "Enter a start time.",
      "Use up to 6 work intervals.",
      "Keep each day's accomplishments to 2000 characters or fewer.",
      "Print the report summary again to load the current version hash.",
      "Choose a valid week date.",
      "Enter a valid work date.",
    ]);
  });

  it("keeps plain messages and humanizes unknown codes", () => {
    expect(
      [
        validationSentenceFor("Choose a valid slot."),
        validationSentenceFor("validation:unknown"),
      ].join("\n")
    ).toBe("Choose a valid slot.\nCheck this entry and try again.");
  });
});
