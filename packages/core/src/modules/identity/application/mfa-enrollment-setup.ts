import { Effect } from "effect";

import { IdentityRepository } from "./ports/identity-repository";

const identifierFor = (token: string) => `catalyst-mfa-setup:${token}`;

export interface SaveMfaEnrollmentSetupInput {
  encryptedValue: string;
  expiresAt: Date;
  token: string;
}

export const saveMfaEnrollmentSetup = Effect.fn(
  "identity.saveMfaEnrollmentSetup"
)(function* saveMfaEnrollmentSetup(input: SaveMfaEnrollmentSetupInput) {
  const repository = yield* IdentityRepository;

  yield* repository.storeMfaEnrollmentSetup({
    expiresAt: input.expiresAt,
    identifier: identifierFor(input.token),
    value: input.encryptedValue,
  });
});

export interface LoadMfaEnrollmentSetupInput {
  now: Date;
  token: string;
}

export const loadMfaEnrollmentSetup = Effect.fn(
  "identity.loadMfaEnrollmentSetup"
)(function* loadMfaEnrollmentSetup(input: LoadMfaEnrollmentSetupInput) {
  const repository = yield* IdentityRepository;

  return yield* repository.readMfaEnrollmentSetup({
    identifier: identifierFor(input.token),
    now: input.now,
  });
});

export const clearMfaEnrollmentSetup = Effect.fn(
  "identity.clearMfaEnrollmentSetup"
)(function* clearMfaEnrollmentSetup(input: { token: string }) {
  const repository = yield* IdentityRepository;

  yield* repository.deleteMfaEnrollmentSetup(identifierFor(input.token));
});
