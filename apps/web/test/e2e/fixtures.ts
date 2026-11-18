/** The rows the seed wrote. The setup file writes this list for the specs. */
import { existsSync, readFileSync } from "node:fs";

import { fixturesPath } from "./env";

export interface E2eFixtures {
  admin: { email: string; password: string };
  company: { id: string; name: string };
  dataRequest: { id: string };
  placement: { id: string; studentCode: string };
  section: { code: string; id: string };
  sectionCourse: { id: string };
  student: { name: string; profileId: string; studentId: string };
  term: { code: string; id: string; name: string };
  verificationCase: { id: string };
}

let cached: E2eFixtures | null = null;

export const fixtures = (): E2eFixtures => {
  if (cached) {
    return cached;
  }
  if (!existsSync(fixturesPath)) {
    throw new Error(
      `The seed did not write ${fixturesPath}. Run the global setup first.`
    );
  }
  cached = JSON.parse(readFileSync(fixturesPath, "utf-8")) as E2eFixtures;
  return cached;
};
