import { z } from "zod";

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

const text = (body: FormData, name: string) => {
  const value = z.string().safeParse(body.get(name));

  return value.success ? value.data : "";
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
