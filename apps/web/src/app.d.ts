import type { Session } from "@catalyst-v2/auth";
import type { AppRouterClient } from "@catalyst-v2/core/transport/orpc";
import type { RequestLogger } from "evlog";

// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
  var $client: AppRouterClient | undefined;

  namespace App {
    // interface Error {}
    interface Locals {
      log: RequestLogger;
      session: Session | null;
    }
    // interface PageData {}
    // interface PageState {}
    // interface Platform {}
  }
}
