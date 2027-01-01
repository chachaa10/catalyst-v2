import type { Session } from "@catalyst-v2/auth";
import type { RequestLogger } from "evlog";

declare global {
  namespace App {
    interface TermsHoldState {
      readonly copy: {
        readonly summary: string;
        readonly title: string;
        readonly updated: string;
        readonly version: string;
      };
      readonly hold: {
        readonly token: string;
        readonly version: string;
      };
    }

    interface Locals {
      log: RequestLogger;
      session: Session | null;
      termsHold?: TermsHoldState | null | undefined;
    }
  }
}
