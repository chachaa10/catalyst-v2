import {
  compareOffersSchema,
  compareStudentOffers,
  getStudentOfferDetail,
  listStudentOffers,
} from "@catalyst-v2/core/applications";
import type {
  StudentOfferDetail,
  StudentOfferRow,
} from "@catalyst-v2/core/applications";
import { error } from "@sveltejs/kit";
import { Option, Schema } from "effect";

import { offerBlockedReasonLabelFor } from "#lib/features/student/recruitment/shared/application-copy.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

export type OfferDetailPageData =
  | {
      kind: "error";
      message: string;
      offerId: string;
    }
  | {
      kind: "ready";
      offer: StudentOfferDetail;
      offerId: string;
    };

export type OfferComparePageData =
  | {
      allOffers: StudentOfferRow[];
      errorMessage: string | null;
      kind: "ready";
      offers: StudentOfferRow[];
      selected: string[];
    }
  | {
      kind: "error";
      message: string;
    };

export const loadOfferDetailPageData = async (
  locals: App.Locals,
  offerId: string
) => {
  const actor = await requireStudent(locals);

  const result = await runServerEffect(
    getStudentOfferDetail({ actor, offerId })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);

    if (failure.code === "NOT_FOUND") {
      error(404, "Offer not found.");
    }

    return {
      kind: "error",
      message: failure.message,
      offerId,
    } satisfies OfferDetailPageData;
  }

  return {
    kind: "ready",
    offer: {
      ...result.value,
      preview: {
        ...result.value.preview,
        blockedReasons: result.value.preview.blockedReasons.map(
          offerBlockedReasonLabelFor
        ),
      },
    },
    offerId,
  } satisfies OfferDetailPageData;
};

export const parseCompareOfferIds = (url: URL) => {
  const candidate = {
    offerIds: [
      ...new Set(
        url.searchParams
          .getAll("offers")
          .flatMap((value) => value.split(","))
          .map((value) => value.trim())
          .filter((value) => value.length > 0)
      ),
    ],
  };

  const decoded = Schema.decodeOption(compareOffersSchema)(candidate);

  return Option.isSome(decoded) ? [...decoded.value.offerIds] : [];
};

export const loadOfferComparePageData = async (
  locals: App.Locals,
  url: URL
) => {
  const actor = await requireStudent(locals);
  const selected = parseCompareOfferIds(url);
  const listResult = await runServerEffect(listStudentOffers({ actor }));

  if (!listResult.ok) {
    return {
      kind: "error",
      message: diagnose(listResult.error).message,
    } satisfies OfferComparePageData;
  }

  if (selected.length > 3) {
    return {
      allOffers: listResult.value,
      errorMessage: "Choose up to 3 offers to compare.",
      kind: "ready",
      offers: [],
      selected: selected.slice(0, 3),
    } satisfies OfferComparePageData;
  }

  if (selected.length === 0) {
    return {
      allOffers: listResult.value,
      errorMessage: null,
      kind: "ready",
      offers: [],
      selected,
    } satisfies OfferComparePageData;
  }

  const compareResult = await runServerEffect(
    compareStudentOffers({ actor, offerIds: selected })
  );

  if (!compareResult.ok) {
    return {
      allOffers: listResult.value,
      errorMessage: diagnose(compareResult.error).message,
      kind: "ready",
      offers: [],
      selected,
    } satisfies OfferComparePageData;
  }

  return {
    allOffers: listResult.value,
    errorMessage: null,
    kind: "ready",
    offers: compareResult.value,
    selected,
  } satisfies OfferComparePageData;
};
