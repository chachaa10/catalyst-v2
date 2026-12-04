import type { Session } from "@catalyst-v2/auth";
import type { RequestLogger } from "evlog";

declare global {
  namespace App {
    interface Locals {
      log: RequestLogger;
      session: Session | null;
    }
  }
}
