import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { authorizeRequirements } from "./authorize";
import type {
  FolderDraftFiles,
  FolderDraftRoute,
  FolderDraftRow,
} from "./ports/requirements-repository";
import { StudentRequirementsRepository } from "./ports/requirements-repository";
import { requirementsValidationError } from "./requirements-errors";
import { inRequirementsTransaction } from "./transaction";

export type FolderDraftHeldReason = "cleared" | "in_review";

export interface FolderDraftRead {
  draft: FolderDraftRow | null;

  heldReason: FolderDraftHeldReason | null;

  open: boolean;

  restore: boolean;
}

const draftFieldMaxLength = 200;

const heldReasonOf = (
  row:
    | {
        latestDecision: string | null;
        status: string;
        submittedAt: string | null;
      }
    | undefined
) => {
  if (!row) {
    return null;
  }

  if (row.status === "cleared") {
    return "cleared" satisfies FolderDraftHeldReason;
  }

  if (row.latestDecision === "returned") {
    return null;
  }

  if (row.latestDecision === "in_review" || row.submittedAt !== null) {
    return "in_review" satisfies FolderDraftHeldReason;
  }

  return null;
};

const trimmedOrNull = (value: string | null) => {
  const text = (value ?? "").trim();

  return text.length > 0 ? text : null;
};

const routeOf = (value: string | null) =>
  value === "portal" || value === "outside"
    ? (value satisfies FolderDraftRoute)
    : null;

export const readFolderDraft = Effect.fn("requirements.readFolderDraft")(
  function* readFolderDraft(input: { actor: Actor }) {
    yield* authorizeRequirements({
      action: "read",
      actor: input.actor,
      resource: "clearance_folder",
      targetType: "folder_draft",
    });
    const repository = yield* StudentRequirementsRepository;

    const clearance = yield* repository.readFolderClearanceState({
      actor: input.actor,
    });

    const heldReason = heldReasonOf(clearance ?? undefined);
    const open = heldReason === null;

    const draft = yield* repository.readFolderDraft({
      actorId: input.actor.userId,
    });

    return { draft, heldReason, open, restore: open && draft !== null };
  }
);

export const saveFolderDraft = Effect.fn("requirements.saveFolderDraft")(
  function* saveFolderDraft(input: {
    actor: Actor;
    files: FolderDraftFiles;
    outsideCompanyAddress?: string | null;
    outsideCompanyName?: string | null;
    route?: string | null;
  }) {
    yield* authorizeRequirements({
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
      return yield* requirementsValidationError("folder_draft_field_too_long");
    }

    const repository = yield* StudentRequirementsRepository;

    return yield* inRequirementsTransaction(
      "save_draft",
      repository.saveFolderDraft({
        actorId: input.actor.userId,
        files: input.files,
        outsideCompanyAddress,
        outsideCompanyName,
        route: routeOf(input.route ?? null),
      })
    );
  }
);

export const deleteFolderDraft = Effect.fn("requirements.deleteFolderDraft")(
  function* deleteFolderDraft(input: { actor: Actor }) {
    yield* authorizeRequirements({
      action: "create",
      actor: input.actor,
      resource: "clearance_folder",
      targetType: "folder_draft",
    });
    const repository = yield* StudentRequirementsRepository;

    return yield* inRequirementsTransaction(
      "delete_folder_draft",
      repository.deleteFolderDraft({
        actorId: input.actor.userId,
      })
    );
  }
);
