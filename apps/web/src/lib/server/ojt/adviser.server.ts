import type { Actor } from "@catalyst-v2/core/identity";

import type {
  AdviserClearanceDetail,
  AdviserClearanceRow,
  AdviserDashboardView,
  AdviserNarrativeRow,
  AdviserPlacementDetail,
  AdviserPlacementRow,
  AnnouncementView,
  ProgramTargetRow,
  SectionCourseRow,
  WarWeekDetail,
  WarWeekRow,
} from "#lib/ojt/views.js";

import { unwired } from "./result.server.js";
import type {
  ActorInput,
  OjtResult,
  DownloadedFile,
  UploadedFile,
} from "./result.server.js";

/** core: placements.readAdviserDashboard({ actor }) -> AdviserDashboardView */
export const readAdviserDashboard = (
  _input: ActorInput
): Promise<OjtResult<AdviserDashboardView>> => unwired("adviser queue");

/** core: placements.listAdviserWarQueue({ actor, search }) -> WarWeekRow[] */
export const listAdviserWarQueue = (_input: {
  actor: Actor;
  search: string;
}): Promise<OjtResult<WarWeekRow[]>> => unwired("weekly report queue");

/** core: placements.getAdviserWar({ actor, submissionId }) -> WarWeekDetail */
export const getAdviserWar = (_input: {
  actor: Actor;
  submissionId: string;
}): Promise<OjtResult<WarWeekDetail>> => unwired("weekly report review");

/** core: placements.recordWarHours({ actor, submissionId, minutes }) */
export const recordWarHours = (_input: {
  actor: Actor;
  minutes: number;
  submissionId: string;
}): Promise<OjtResult<null>> => unwired("recorded hours");

/** core: placements.returnWar({ actor, submissionId, reason }) */
export const returnWar = (_input: {
  actor: Actor;
  reason: string;
  submissionId: string;
}): Promise<OjtResult<null>> => unwired("weekly report review");

/** core: placements.listAdviserPlacements({ actor }) -> AdviserPlacementRow[] */
export const listAdviserPlacements = (
  _input: ActorInput
): Promise<OjtResult<AdviserPlacementRow[]>> => unwired("student folder list");

/** core: placements.getAdviserClearance({ actor, clearanceId }) */
export const getAdviserClearance = (_input: {
  actor: Actor;
  clearanceId: string;
}): Promise<OjtResult<AdviserClearanceDetail>> => unwired("initial folder");

/** core: placements.getAdviserPlacement({ actor, placementId }) */
export const getAdviserPlacement = (_input: {
  actor: Actor;
  placementId: string;
}): Promise<OjtResult<AdviserPlacementDetail>> => unwired("student folder");

/** core: placements.decideClearance({ actor, clearanceId, decision, reason }) */
export const decideClearance = (_input: {
  actor: Actor;
  clearanceId: string;
  decision: "cleared" | "returned";
  reason: string;
}): Promise<OjtResult<null>> => unwired("initial folder check");

/** core: placements.decideNarrativeReport({ actor, submissionId, decision, reason }) */
export const decideNarrativeReport = (_input: {
  actor: Actor;
  decision: "accepted" | "returned";
  reason: string;
  submissionId: string;
}): Promise<OjtResult<null>> => unwired("Narrative Report review");

/** core: placements.listAdviserClearances({ actor }) -> AdviserClearanceRow[] */
export const listAdviserClearances = (
  _input: ActorInput
): Promise<OjtResult<AdviserClearanceRow[]>> => unwired("initial folder queue");

/** core: placements.listAdviserNarratives({ actor }) -> AdviserNarrativeRow[] */
export const listAdviserNarratives = (
  _input: ActorInput
): Promise<OjtResult<AdviserNarrativeRow[]>> =>
  unwired("Narrative Report queue");

/** core: documents.readAdviserFile({ actor, submissionId, kind }) */
export const readAdviserFile = (_input: {
  actor: Actor;
  kind: "narrative" | "war";
  submissionId: string;
}): Promise<OjtResult<DownloadedFile>> => unwired("student file");

/** core: academics.listAdviserSectionCourses({ actor }) -> SectionCourseRow[] */
export const listAdviserSectionCourses = (
  _input: ActorInput
): Promise<OjtResult<SectionCourseRow[]>> => unwired("section courses");

/** core: academics.listAdviserPrograms({ actor }) -> ProgramTargetRow[] */
export const listAdviserPrograms = (
  _input: ActorInput
): Promise<OjtResult<ProgramTargetRow[]>> => unwired("program hours target");

/** core: academics.setProgramHoursTarget({ actor, programId, minutes }) */
export const setProgramHoursTarget = (_input: {
  actor: Actor;
  minutes: number;
  programId: string;
}): Promise<OjtResult<null>> => unwired("program hours target");

/** core: placements.postAnnouncement({ actor, announcement }) */
export const postAnnouncement = (_input: {
  actor: Actor;
  body: string;
  endsAt: string | null;
  sectionCourseId: string;
  title: string;
}): Promise<OjtResult<null>> => unwired("announcement");

/** core: placements.listAdviserAnnouncements({ actor }) -> AnnouncementView[] */
export const listAdviserAnnouncements = (
  _input: ActorInput
): Promise<OjtResult<AnnouncementView[]>> => unwired("announcement list");

/** core: placements.removeAnnouncement({ actor, announcementId, reason }) */
export const removeAnnouncement = (_input: {
  actor: Actor;
  announcementId: string;
  reason: string;
}): Promise<OjtResult<null>> => unwired("announcement");

/** core: placements.publishSectionTemplate({ actor, template }) */
export const publishSectionTemplate = (_input: {
  actor: Actor;
  file: UploadedFile;
  instructions: string;
  kind: string;
}): Promise<OjtResult<null>> => unwired("school template");
