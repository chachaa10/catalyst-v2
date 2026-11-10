import { createAppLayer } from "@catalyst-v2/core/layers";
import { ManagedRuntime } from "effect";

import { db } from "../../services";

export const runtime = ManagedRuntime.make(createAppLayer(db));
