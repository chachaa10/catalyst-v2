/**
 * The admin screens name a record by a human label, never by its row id.
 * Seeded rows use a UUID and rows inserted at runtime use a cuid, so both
 * shapes count as an opaque id. A segment that a person can read, such as
 * `new` or a term code, stays readable.
 */
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const opaqueToken = /^[0-9a-z]{20,}$/iu;

/** True when a value is a row id and not a label a person should read. */
export const isOpaqueId = (value: string): boolean =>
  uuid.test(value) || opaqueToken.test(value);
