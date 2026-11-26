import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { validationError } from "../../../shared/errors";
import { authorize } from "../../identity/identity.public";
import type {
  FolderDraftFiles,
  FolderDraftRoute,
  FolderDraftRow,
} from "./ports/placement-workflow-repository";
import { PlacementWorkflowRepository } from "./ports/placement-workflow-repository";

/** The folder states that hold a draft away from the editor. */
export type FolderDraftHeldReason = "cleared" | "in_review";

export interface FolderDraftRead {
  draft: FolderDraftRow | null;
  /** Why the screen must not restore the draft. A null value means "restore". */
  heldReason: FolderDraftHeldReason | null;
  /** True when the folder editor is open, so a draft may change. */
  open: boolean;
  /** True when a saved draft may fill the open folder editor. */
  restore: boolean;
}

const draftFieldMaxLength = 200;

/**
 * The folder state of the newest clearance. A returned folder is open again,
 * so the student can correct the full set from the saved draft.
 */
const heldReasonOf = (
  row:
    | {
        latestDecision: string | null;
        status: string;
        submittedAt: string | null;
      }
    | undefined
): FolderDraftHeldReason | null => {
  if (!row) {
    return null;
  }
  if (row.status === "cleared") {
    return "cleared";
  }
  if (row.latestDecision === "returned") {
    return null;
  }
  if (row.latestDecision === "in_review" || row.submittedAt !== null) {
    return "in_review";
  }
  return null;
};

const trimmedOrNull = (value: string | null): string | null => {
  const text = (value ?? "").trim();
  return text.length > 0 ? text : null;
};

const routeOf = (value: string | null): FolderDraftRoute | null =>
  value === "portal" || value === "outside" ? value : null;

/**
 * Read the own draft, then check the current clearance.
 * A draft never fills the folder editor while the adviser holds the folder or
 * after the adviser clears it.
 */
export const readFolderDraft = Effect.fn("placements.readFolderDraft")(
  function* readFolderDraft(input: { actor: Actor }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "clearance_folder",
      targetType: "folder_draft",
    });
    const repository = yield* PlacementWorkflowRepository;
    const clearances = yield* repository.listClearances({
      actor: input.actor,
    });
    const heldReason = heldReasonOf(clearances[0]);
    const open = heldReason === null;
    const draft = yield* repository.readFolderDraft({
      actorId: input.actor.userId,
    });
    return { draft, heldReason, open, restore: open && draft !== null };
  }
);

/**
 * Save the partial work on the own account.
 * A draft stores the route, the outside host fields, and each ready file.
 * It is not a submission: it holds no revision and no decision.
 */
export const saveFolderDraft = Effect.fn("placements.saveFolderDraft")(
  function* saveFolderDraft(input: {
    actor: Actor;
    files: FolderDraftFiles;
    outsideCompanyAddress?: string | null;
    outsideCompanyName?: string | null;
    route?: string | null;
  }) {
    yield* authorize({
      action: "create",
      actor: input.actor,
      resource: "clearance_folder",
      targetType: "folder_draft",
    });
    const outsideCompanyName = trimmedOrNull(input.outsideCompanyName ?? null);
    const outsideCompanyAddress = trimmedOrNull(
      input.outsideCompanyAddress ?? null
    );
    if (
      (outsideCompanyName?.length ?? 0) > draftFieldMaxLength ||
      (outsideCompanyAddress?.length ?? 0) > draftFieldMaxLength
    ) {
      return yield* validationError(
        "Keep the company name and the address under 200 characters."
      );
    }
    const repository = yield* PlacementWorkflowRepository;
    return yield* repository.saveFolderDraft({
      actorId: input.actor.userId,
      files: input.files,
      outsideCompanyAddress,
      outsideCompanyName,
      route: routeOf(input.route ?? null),
    });
  }
);

/** Remove the own draft. A removed draft holds no file and no field. */
export const deleteFolderDraft = Effect.fn("placements.deleteFolderDraft")(
  function* deleteFolderDraft(input: { actor: Actor }) {
    yield* authorize({
      action: "create",
      actor: input.actor,
      resource: "clearance_folder",
      targetType: "folder_draft",
    });
    const repository = yield* PlacementWorkflowRepository;
    return yield* repository.deleteFolderDraft({
      actorId: input.actor.userId,
    });
  }
);
