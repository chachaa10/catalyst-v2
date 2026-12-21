import { Effect, Schedule } from "effect";
import type { Duration } from "effect";

export interface ResiliencePolicy {
  readonly baseDelay: Duration.Input;
  readonly retries: number;
  readonly timeout: Duration.Input;
}

export interface TransientFailure {
  readonly transient: boolean;
}

export const defaultResiliencePolicy = {
  baseDelay: "250 millis",
  retries: 2,
  timeout: "10 seconds",
} as const satisfies ResiliencePolicy;

export const withPortResilience = <A, E extends TransientFailure, R>(
  effect: Effect.Effect<A, E, R>,
  options: {
    readonly onTimeout: () => E;
    readonly policy: ResiliencePolicy;
  }
) => {
  const schedule = Schedule.exponential(options.policy.baseDelay).pipe(
    Schedule.jittered,
    Schedule.upTo({ times: options.policy.retries }),
    Schedule.setInputType<E>(),
    Schedule.while(({ input }) => input.transient)
  );

  const timed = Effect.timeoutOrElse(effect, {
    duration: options.policy.timeout,
    orElse: () => Effect.fail(options.onTimeout()),
  });

  return Effect.retry(timed, schedule);
};
