/**
 * The values that the posting form keeps after a failed send.
 *
 * SvelteKit does not restore a plain form after a failed action, so the action
 * returns the raw fields and the screen renders them again. The employer never
 * retypes an opening after one wrong field.
 */
export interface PostingFormValues {
  applicationDeadline: string;
  conditions: string;
  description: string;
  endsAt: string;
  location: string;
  programId: string;
  slots: string;
  startsAt: string;
  title: string;
  workMode: string;
}

const text = (body: FormData, name: string): string =>
  String(body.get(name) ?? "");

export const postingFormValuesOf = (body: FormData): PostingFormValues => ({
  applicationDeadline: text(body, "applicationDeadline"),
  conditions: text(body, "conditions"),
  description: text(body, "description"),
  endsAt: text(body, "endsAt"),
  location: text(body, "location"),
  programId: text(body, "programId"),
  slots: text(body, "slots"),
  startsAt: text(body, "startsAt"),
  title: text(body, "title"),
  workMode: text(body, "workMode") || "onsite",
});
