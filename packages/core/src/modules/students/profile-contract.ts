import { Effect, Schema } from "effect";

const textField = Schema.String.pipe(
  Schema.check(Schema.isMaxLength(4000)),
  Schema.optional,
  Schema.withDecodingDefault(Effect.succeed(""))
);

export const profilePersonalSchema = Schema.Struct({
  address: textField,
  bio: textField,
  phoneNumber: textField,
  postalCode: textField,
});

export const onboardingPersonalSchema = Schema.Struct({
  address: textField,
  phoneNumber: textField,
  postalCode: textField,
});

export const profileSkillsSchema = Schema.Struct({
  preferredLocations: textField,
  skills: Schema.Array(Schema.String),
});

export const profileCorrectionSchema = Schema.Struct({
  birthday: textField,
  email: textField,
  extensionName: textField,
  gender: textField,
  givenName: textField,
  middleName: textField,
  reason: textField,
  studentId: textField,
  surname: textField,
});

export type ProfilePersonalPayload = Schema.Schema.Type<
  typeof profilePersonalSchema
>;
export type OnboardingPersonalPayload = Schema.Schema.Type<
  typeof onboardingPersonalSchema
>;
export type ProfileSkillsPayload = Schema.Schema.Type<
  typeof profileSkillsSchema
>;
export type ProfileCorrectionPayload = Schema.Schema.Type<
  typeof profileCorrectionSchema
>;
