const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const opaqueToken = /^[0-9a-z]{20,}$/iu;

export const isOpaqueId = (value: string) =>
  uuid.test(value) || opaqueToken.test(value);
