/**
 * The screen reads the grant set to hide a control.
 * The screen is not the security boundary. The server checks each action.
 * A grant reads as `resource:action`.
 */
export const can =
  (grants: readonly string[]) =>
  (resource: string, action: string): boolean =>
    grants.includes(`${resource}:${action}`);

export type Can = ReturnType<typeof can>;
