import type { NotificationError } from "@core/modules/notifications/application/notification-errors";
import type { Effect } from "effect";

export type RepositoryEffect<A> = Effect.Effect<A, NotificationError>;
