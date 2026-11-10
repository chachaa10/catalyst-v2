import type { Database } from "@catalyst-v2/db";
import { Layer } from "effect";

import type { IdentityRepository } from "./modules/identity/application/ports/identity-repository";
import { IdentityLayer } from "./modules/identity/identity.layer";
import { DatabaseService } from "./shared/database";

export const createAppLayer = (database: Database) => {
  const databaseLayer = Layer.succeed(
    DatabaseService,
    DatabaseService.of({ db: database })
  );

  return IdentityLayer.pipe(Layer.provide(databaseLayer));
};

export type AppLayer = ReturnType<typeof createAppLayer>;
export type AppServices = IdentityRepository;
