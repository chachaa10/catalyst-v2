import type {
  StudentOfferDetail,
  StudentOfferRow,
} from "@catalyst-v2/core/applications";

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
