import type { Database } from "@catalyst-v2/db";
import { Context } from "effect";

export class DatabaseService extends Context.Service<
  DatabaseService,
  { readonly db: Database }
>()("catalyst-v2/shared/DatabaseService") {}
