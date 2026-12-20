import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import type { AppError } from "@core/shared/errors";
import { validationError } from "@core/shared/errors";
import { Effect } from "effect";

import type {
  FolderDraftFiles,
  FolderDraftRoute,
  FolderDraftRow,
} from "./ports/requirements-repository";
import { StudentRequirementsRepository } from "./ports/requirements-repository";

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
    yield* authorize({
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
      ) satisfies AppError;
    }

    const repository = yield* StudentRequirementsRepository;

    return yield* repository.saveFolderDraft({
      actorId: input.actor.userId,
      files: input.files,
      outsideCompanyAddress,
      outsideCompanyName,
      route: routeOf(input.route ?? null),
    });
  }
);

export const deleteFolderDraft = Effect.fn("requirements.deleteFolderDraft")(
  function* deleteFolderDraft(input: { actor: Actor }) {
    yield* authorize({
      action: "create",
      actor: input.actor,
      resource: "clearance_folder",
      targetType: "folder_draft",
    });
    const repository = yield* StudentRequirementsRepository;

    return yield* repository.deleteFolderDraft({
      actorId: input.actor.userId,
    });
  }
);
