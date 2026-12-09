import type { Actor } from "@catalyst-v2/core/identity";
import type { PostingRow } from "@catalyst-v2/core/internships";

import {
  listOwnApplications,
  listOpenPostings,
} from "#lib/server/ojt/marketplace.server.js";
import type { OjtResult } from "#lib/server/ojt/result.server.js";
import { getOwnStudentFacts } from "#lib/server/ojt/student-facts.server.js";
import type { OwnStudentFacts } from "#lib/server/ojt/student-facts.server.js";

export type PostingProgramScope = "all" | "mine";

export interface PostingBoard {
  allCount: number | null;
  applicationCount: number;
  applicationsOk: boolean;
  appliedPostingIds: string[];
  mineCount: number | null;
  postings: OjtResult<PostingRow[]>;
  programScope: PostingProgramScope;
  search: string;
  student: OjtResult<OwnStudentFacts | null>;
  studentOk: boolean;
}

export const loadPostingBoard = async (
  actor: Actor,
  search: string,
  programScope: PostingProgramScope = "mine"
) => {
  const [mine, all, applications, student] = await Promise.all([
    listOpenPostings({ actor, scope: "mine", search }),
    listOpenPostings({ actor, scope: "all", search }),
    listOwnApplications({ actor, search: "" }),
    getOwnStudentFacts({ actor }),
  ]);

  return {
    allCount: all.ok ? all.value.length : null,
    applicationCount: applications.ok ? applications.value.length : 0,
    applicationsOk: applications.ok,
    appliedPostingIds: applications.ok
      ? applications.value.map((row) => row.postingId)
      : [],
    mineCount: mine.ok ? mine.value.length : null,
    postings: programScope === "all" ? all : mine,
    programScope,
    search,
    student,
    studentOk: student.ok && student.value !== null,
  };
};
