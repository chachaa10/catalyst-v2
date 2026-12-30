import { readFile } from "node:fs/promises";

import { Effect, Option, Schema } from "effect";

export const requirements = {
  terms: {
    owner: "School administration",
    evidence: "Approved Terms text, version and effective date",
  },
  privacy: {
    owner: "School DPO",
    evidence: "Approved privacy notice, version and effective date",
  },
  responsibility: {
    owner: "School administration and DPO",
    evidence: "Named privacy contacts, handling duties and escalation process",
  },
  retention: {
    owner: "School records officer and DPO",
    evidence: "Approved retention and disposal schedule",
  },
  hosting: {
    owner: "School IT and DPO",
    evidence: "Approved providers, data locations and processing arrangements",
  },
  recovery: {
    owner: "School IT",
    evidence: "Named recovery operator, alternate and hosted restore evidence",
  },
  programs: {
    owner: "Program heads",
    evidence: "Per-program and term settings for each participating cohort",
  },
  weekOne: {
    owner: "OJT coordinator",
    evidence: "Decision on revised Week 1 dates and existing signed records",
  },
  modes: {
    owner: "OJT coordinator",
    evidence: "Decision on submission mode changes for work in progress",
  },
} as const;

const approval = Schema.Struct({
  status: Schema.String,
  reference: Schema.String,
  approver: Schema.String,
  date: Schema.String,
});

const isCurrent = (value: typeof approval.Type | undefined) => {
  if (value?.status !== "approved") {
    return false;
  }

  const reference = value.reference.trim();

  return (
    Boolean(value.approver.trim() && reference) &&
    !/(?:archive|draft|unpublished|built-in|Catalyst-(?:Terms-and-Conditions|Data-Privacy-Notice)\.md)/iu.test(
      reference
    ) &&
    /^\d{4}-\d{2}-\d{2}$/u.test(value.date) &&
    Number.isFinite(Date.parse(value.date)) &&
    new Date(value.date).toISOString().startsWith(value.date) &&
    Date.parse(value.date) <= Date.now()
  );
};

export const reviewSchoolEvidence = (
  records: Readonly<Record<string, typeof approval.Type>>
) => {
  const missing = Object.entries(requirements).flatMap(([key, requirement]) =>
    isCurrent(records[key]) ? [] : [{ key, ...requirement }]
  );

  return { status: missing.length ? "hold" : "ready for review", missing };
};

if (import.meta.main) {
  const file = process.argv.at(2);

  const input =
    file === undefined
      ? Option.some("{}")
      : await Effect.runPromise(
          Effect.tryPromise(async () => await readFile(file, "utf-8")).pipe(
            Effect.option
          )
        );

  const decoded = input.pipe(
    Option.flatMap(
      Schema.decodeUnknownOption(
        Schema.fromJsonString(Schema.Record(Schema.String, approval))
      )
    )
  );

  if (Option.isNone(decoded)) {
    console.error(
      "Cannot read valid approval metadata. All checks remain on hold."
    );
  }

  const result = reviewSchoolEvidence(Option.getOrElse(decoded, () => ({})));
  console.log(JSON.stringify(result, null, 2));

  if (result.status === "hold") {
    process.exitCode = 1;
  }
}
