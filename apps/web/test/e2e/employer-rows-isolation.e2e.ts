import { expect, test } from "@playwright/test";

import { fixtures } from "./e2e.fixture";
import {
  closeEmployerDatabase,
  createEmployerOpening,
  programOfPosting,
  programOfStudent,
  touchSeededProgram,
} from "./employer-rows";

test.afterAll(async () => {
  await closeEmployerDatabase();
});

test("the synthetic opening stays out of the seeded programs", async () => {
  await touchSeededProgram();
  const written = await createEmployerOpening();

  const ninaProgram = await programOfPosting(
    fixtures().studentOffers.nina.applyPostingId
  );

  const noaProgram = await programOfStudent(
    fixtures().studentOffers.noa.profileId
  );

  expect(ninaProgram).not.toBe(noaProgram);

  const programs = await Promise.all(
    [written.draftPostingId, written.lockedPostingId].map(
      async (postingId) => await programOfPosting(postingId)
    )
  );

  for (const program of programs) {
    expect(program).not.toBe(ninaProgram);
    expect(program).not.toBe(noaProgram);
  }
});
