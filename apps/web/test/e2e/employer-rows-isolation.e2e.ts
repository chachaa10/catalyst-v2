/**
 * The Employer fixture isolation.
 *
 * The synthetic employer row must join the program that the seed keeps for the
 * shared postings. Another spec saves the hours target of that program, and an
 * UPDATE moves the row, so an unordered pick reads the second program. The
 * second program holds no posting, and the student offer journey reads that
 * empty state.
 */
import { expect, test } from "@playwright/test";

import {
  closeEmployerDatabase,
  createEmployerOpening,
  programOfPosting,
  programOfStudent,
  touchSeededProgram,
} from "./employer-rows";
import { fixtures } from "./fixtures";

test.afterAll(async () => {
  await closeEmployerDatabase();
});

test("the synthetic opening stays out of the seeded programs", async () => {
  // Move the row that an unordered pick reads first.
  await touchSeededProgram();
  const written = await createEmployerOpening();

  // The seeded programs hold the student journeys. A synthetic posting in
  // either one changes the posting list that a seeded student reads.
  const ninaProgram = await programOfPosting(
    fixtures().studentOffers.nina.applyPostingId
  );
  const noaProgram = await programOfStudent(
    fixtures().studentOffers.noa.profileId
  );
  expect(ninaProgram).not.toBe(noaProgram);

  const programs = await Promise.all(
    [written.draftPostingId, written.lockedPostingId].map((postingId) =>
      programOfPosting(postingId)
    )
  );
  for (const program of programs) {
    expect(program).not.toBe(ninaProgram);
    expect(program).not.toBe(noaProgram);
  }
});
