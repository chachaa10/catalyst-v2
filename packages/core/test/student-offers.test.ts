/**
 * Issue 35: a student compares postings and answers an offer with a current
 * state check. The list row carries the place and the OJT start year that the
 * screen shows. A repeated answer and a late answer are refused.
 */
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import {
  respondToOffer,
  sendOffer,
} from "../src/modules/applications/applications.public";
import { listPostings } from "../src/modules/internships/internships.public";
import { seedApplication } from "./harness/application-fixtures";
import { withTestDatabase } from "./harness/database";
import type { TestSuite } from "./harness/database";

const codeOf = <A, E extends { code: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error.code,
      onSuccess: () => "done",
    })
  );

const offerFor = (
  seed: Awaited<ReturnType<typeof seedApplication>>,
  run: TestSuite["run"]
) => {
  const applicationId = seed.applicationId ?? "";
  return run(
    sendOffer({
      actor: seed.recruitment.employerActor,
      applicationId,
      responseDeadline: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    })
  );
};

describe("student posting rows", () => {
  it("carries the place and the OJT start year for the comparison screen", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db);

      const rows = await run(
        listPostings({
          actor: seed.student,
          search: "",
          status: "published",
        })
      );

      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        location: "Cebu City",
        ojtStartYear: 3,
      });
    }));
});

describe("offer answers recheck the current state", () => {
  it("refuses a second answer and keeps the first decision", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db, {
        applicationStatus: "submitted",
      });
      const sent = await offerFor(seed, run);
      await run(
        respondToOffer({
          actor: seed.student,
          offerId: sent.offer.id,
          response: "accept",
        })
      );

      const second = await run(
        codeOf(
          respondToOffer({
            actor: seed.student,
            offerId: sent.offer.id,
            response: "decline",
          })
        )
      );

      expect(second).toBe("CONFLICT");
      const offer = await db.offer.findUniqueOrThrow({
        select: { status: true },
        where: { id: sent.offer.id },
      });
      const application = await db.application.findUniqueOrThrow({
        select: { status: true },
        where: { id: seed.applicationId ?? "" },
      });
      expect(offer.status).toBe("accepted");
      expect(application.status).toBe("accepted");
    }));

  it("refuses an answer after the response deadline passed", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplication(db, {
        applicationStatus: "submitted",
      });
      const sent = await offerFor(seed, run);
      await db.offer.update({
        data: { responseDeadline: new Date(Date.now() - 60_000) },
        where: { id: sent.offer.id },
      });

      const outcome = await run(
        codeOf(
          respondToOffer({
            actor: seed.student,
            offerId: sent.offer.id,
            response: "accept",
          })
        )
      );

      expect(outcome).toBe("CONFLICT");
      const offer = await db.offer.findUniqueOrThrow({
        select: { status: true },
        where: { id: sent.offer.id },
      });
      expect(offer.status).toBe("open");
    }));
});
