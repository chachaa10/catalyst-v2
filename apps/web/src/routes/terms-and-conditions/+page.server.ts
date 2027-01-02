import {
  builtInTerms,
  builtInUpdated,
  builtInVersion,
} from "@catalyst-v2/core/identity";
import type { ApprovedCopy, TermsHold } from "@catalyst-v2/core/identity";
import type { ServerLoad } from "@sveltejs/kit";

import { loadRequestTerms } from "#lib/server/request-identity.server.ts";

const builtInCopy: ApprovedCopy = {
  body: null,
  sections: builtInTerms.sections,
  summary: builtInTerms.summary,
  title: builtInTerms.title,
  updated: builtInUpdated,
  version: builtInVersion,
};

interface TermsLoadData {
  readonly copy: ApprovedCopy;
  readonly error: string | null;
  readonly hold: TermsHold | null;
  readonly signedIn: boolean;
}

const loadData = (
  copy: ApprovedCopy,
  error: string | null,
  hold: TermsHold | null,
  signedIn: boolean
) => ({ copy, error, hold, signedIn }) satisfies TermsLoadData;

export const load: ServerLoad = ({ locals }) => {
  const { session } = locals;
  const signedIn = session?.user.emailVerified === true;
  const userId = signedIn ? session.user.id : null;

  const deferred = (async () => {
    const read = await loadRequestTerms(userId);

    if (!read.ok) {
      locals.log.error(
        read.error instanceof Error ? read.error : new Error(String(read.error))
      );

      return loadData(
        builtInCopy,
        signedIn ? "Could not load the Terms. Try again later." : null,
        null,
        signedIn
      );
    }

    return loadData(
      signedIn ? read.value.copy : builtInCopy,
      null,
      signedIn ? read.value.hold : null,
      signedIn
    );
  })();

  return { deferred, signedIn };
};
