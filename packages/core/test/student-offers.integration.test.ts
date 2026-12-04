import {
  respondToOffer,
  sendOffer,
} from "@core/modules/applications/applications.public";
import { listPostings } from "@core/modules/internships/internships.public";
import { seedApplication } from "@core/test/harness/application.fixture";
import { withTestDatabase } from "@core/test/harness/database";
import type { TestSuite } from "@core/test/harness/database";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

const codeOf = <A, E extends { code: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error.code,
      onSuccess: () => "done",
    })
  );

const offerFor = async (
  seed: Awaited<ReturnType<typeof seedApplication>>,
  run: TestSuite["run"]
) => {
  const applicationId = seed.applicationId ?? "";

  return await run(
    sendOffer({
      actor: seed.recruitment.employerActor,
      applicationId,
      responseDeadline: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    })
  );
};

describe("student posting rows", () => {
  it("carries the place and the OJT start year for the comparison screen", async () => {
    await withTestDatabase(async ({ db, run }) => {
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
    });
  });
});

describe("offer answers recheck the current state", () => {
  it("refuses a second answer and keeps the first decision", async () => {
    await withTestDatabase(async ({ db, run }) => {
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
    });
  });

  it("refuses an answer after the response deadline passed", async () => {
    await withTestDatabase(async ({ db, run }) => {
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
    });
  });
});
