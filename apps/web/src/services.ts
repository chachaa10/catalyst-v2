import { createAuth } from "@catalyst-v2/auth";
import { createPrismaClient } from "@catalyst-v2/db";

import { ENV } from "./env.server";

export const db = createPrismaClient(ENV);
export const auth = createAuth(ENV, db);
