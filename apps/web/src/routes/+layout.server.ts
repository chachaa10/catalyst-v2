import type { LayoutServerLoad } from "./$types";

interface LayoutServerData {
  readonly termsHold?: App.TermsHoldState | null | undefined;
}

export const load = (({ locals }) => {
  const data: LayoutServerData = {
    termsHold: locals.termsHold ?? null,
  };

  return data;
}) satisfies LayoutServerLoad;
