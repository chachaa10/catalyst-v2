import { createHash } from "node:crypto";

import { Result, Schema } from "effect";

import {
  builtInTerms,
  builtInUpdated,
  builtInVersion,
} from "./built-in-copy.js";
import type { BuiltInCopy, TermsSection } from "./built-in-copy.js";

export { builtInUpdated, builtInVersion } from "./built-in-copy.js";

interface PublishedTerms {
  readonly effectiveAt: Date;
  readonly publishedAt: Date;
  readonly version: string;
}

const compareTerms = (left: PublishedTerms, right: PublishedTerms) =>
  left.effectiveAt.getTime() - right.effectiveAt.getTime() ||
  left.publishedAt.getTime() - right.publishedAt.getTime() ||
  left.version.localeCompare(right.version, "en");

export const termsToAccept = <A extends PublishedTerms>(
  current: A | null,
  latestMaterial: A | null,
  latestAccepted: PublishedTerms | null
) => {
  if (latestAccepted === null) {
    return current;
  }

  if (
    latestMaterial !== null &&
    compareTerms(latestAccepted, latestMaterial) < 0
  ) {
    return current;
  }

  return null;
};

export const completeCopyWordCount = 120;

const copyTextSchema = Schema.String;

export const wordsIn = (text: string) =>
  text.trim().split(/\s+/u).filter(Boolean).length;

export const isCompleteCopy = (text: string | null | undefined) => {
  const parsed = Schema.decodeUnknownResult(copyTextSchema)(text);

  return (
    Result.isSuccess(parsed) && wordsIn(parsed.success) >= completeCopyWordCount
  );
};

export interface ApprovedCopy {
  readonly title: string;
  readonly summary: string;
  readonly sections: readonly TermsSection[];
  readonly body: string | null;
  readonly version: string;
  readonly updated: string;
}

export interface TermsHold {
  readonly token: string;
  readonly version: string;
}

export interface TermsAcknowledgement {
  readonly passes: boolean;
  readonly copy: ApprovedCopy;
  readonly hold: TermsHold | null;
}

const utcDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
  year: "numeric",
});

export const stampCopy = (
  copy: BuiltInCopy,
  version: string,
  effectiveAt: Date
) => ({
  body: null,
  sections: copy.sections,
  summary: copy.summary,
  title: copy.title,
  updated: utcDate.format(effectiveAt),
  version,
});

const builtInCopy: ApprovedCopy = {
  body: null,
  sections: builtInTerms.sections,
  summary: builtInTerms.summary,
  title: builtInTerms.title,
  updated: builtInUpdated,
  version: builtInVersion,
};

export const termsHoldToken = (
  userId: string,
  version: string,
  effectiveAt: Date
) =>
  createHash("sha256")
    .update(`${userId}:${version}:${effectiveAt.toISOString()}`)
    .digest("hex");

export interface AcknowledgementSnapshot {
  readonly effective: {
    readonly body: string | null;
    readonly effectiveAt: Date;
    readonly publishedAt: Date;
    readonly version: string;
  } | null;
  readonly accepted: PublishedTerms | null;
}

export const buildTermsAcknowledgement = (
  snapshot: AcknowledgementSnapshot,
  userId: string | null
) => {
  const { effective } = snapshot;

  const copy =
    effective === null
      ? builtInCopy
      : {
          ...stampCopy(builtInTerms, effective.version, effective.effectiveAt),
          body: isCompleteCopy(effective.body) ? effective.body : null,
        };

  const pending =
    effective === null || userId === null
      ? null
      : termsToAccept(effective, effective, snapshot.accepted);

  const hold: TermsHold | null =
    pending === null || effective === null || userId === null
      ? null
      : {
          token: termsHoldToken(userId, copy.version, effective.effectiveAt),
          version: copy.version,
        };

  const result: TermsAcknowledgement = {
    copy,
    hold,
    passes: hold === null,
  };

  return result;
};
