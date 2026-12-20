import { createExternalRegistrationService } from "@catalyst-v2/core/placements";

import { db } from "@/services";

export const externalRegistrationService =
  createExternalRegistrationService(db);
