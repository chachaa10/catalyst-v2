/**
 * The posting board for the list page and its scoped refresh endpoint.
 * The two paths share one adapter so the first render and the interactive
 * query never disagree about the shape of a row.
 */
import type { Actor } from "@catalyst-v2/core/identity";
import type { PostingRow } from "@catalyst-v2/core/internships";

import {
  listOwnApplications,
  listOpenPostings,
} from "#lib/server/ojt/marketplace.server.js";
import type { OjtResult } from "#lib/server/ojt/result.server.js";
import { getOwnStudentFacts } from "#lib/server/ojt/student-facts.server.js";
import type { OwnStudentFacts } from "#lib/server/ojt/student-facts.server.js";

export interface PostingBoard {
  applicationsOk: boolean;
  appliedPostingIds: string[];
  postings: OjtResult<PostingRow[]>;
  search: string;
  student: OjtResult<OwnStudentFacts | null>;
  studentOk: boolean;
}

export const loadPostingBoard = async (
  actor: Actor,
  search: string
): Promise<PostingBoard> => {
  const [postings, applications, student] = await Promise.all([
    listOpenPostings({ actor, search }),
    listOwnApplications({ actor, search: "" }),
    getOwnStudentFacts({ actor }),
  ]);

  return {
    applicationsOk: applications.ok,
    appliedPostingIds: applications.ok
      ? applications.value.map((row) => row.postingId)
      : [],
    postings,
    search,
    student,
    studentOk: student.ok && student.value !== null,
  };
};
