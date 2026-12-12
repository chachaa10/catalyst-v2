import { command } from "$app/server";
import { Schema } from "effect";

type SubmitDemoNameResult =
  | { status: "ok"; name: string }
  | { status: "error"; message: string };

const submitDemoNameHandler: (input: string) => SubmitDemoNameResult = (
  input
) => {
  const name = input.trim();

  if (!name) {
    return { message: "Name is required.", status: "error" };
  }

  return { name, status: "ok" };
};

export const submitDemoName = command(
  Schema.toStandardSchemaV1(Schema.String),
  submitDemoNameHandler
);
