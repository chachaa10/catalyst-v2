export const can =
  (grants: readonly string[]) => (resource: string, action: string) =>
    grants.includes(`${resource}:${action}`);

export type Can = ReturnType<typeof can>;
