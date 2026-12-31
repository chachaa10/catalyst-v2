import { Result, Schema } from "effect";

const text = (body: FormData, name: string) => {
  const value = Schema.decodeUnknownResult(Schema.String)(body.get(name));

  return Result.isSuccess(value) ? value.success : "";
};

export const postingFormValuesOf = (body: FormData) => ({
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
