import { applyAction, deserialize } from "$app/forms";
import { invalidate } from "$app/navigation";

import { settle } from "#lib/settle.ts";

export interface ActionOutcome {
  changed: boolean;
  notice?: string;
}

export type ActionResult =
  | { ok: true; outcome: ActionOutcome }
  | { ok: false; message: string };

type ActionData = Record<string, boolean | number | string | null | undefined>;

const isString = (value: unknown): value is string => typeof value === "string";

const isActionData = (value: unknown): value is ActionData =>
  typeof value === "object" && value !== null;

const submit = async (action: string, body: BodyInit) => {
  const sent = await settle(async () => {
    const response = await fetch(`?/${action}`, {
      body,
      headers: { accept: "application/json", "x-sveltekit-action": "true" },
      method: "POST",
    });

    return deserialize<{ changed?: boolean; notice?: string }, ActionData>(
      await response.text()
    );
  });

  if (!sent.ok) {
    return { message: "Could not save the change. Try again.", ok: false };
  }

  const result = sent.value;

  if (result.type === "error") {
    await applyAction(result);

    return { message: "Could not save the change. Try again.", ok: false };
  }

  if (result.type === "redirect") {
    await applyAction(result);

    return { ok: true, outcome: { changed: true } };
  }

  await applyAction(result);
  const payload: unknown = result.data ?? {};
  const data: ActionData = isActionData(payload) ? payload : {};

  if (result.type === "failure") {
    return {
      message: isString(data.message)
        ? data.message
        : "Check the marked fields. Nothing was saved.",
      ok: false,
    };
  }

  const changed = data.changed !== false;

  if (changed) {
    await invalidate("app:adviser");
  }

  return {
    ok: true,
    outcome: {
      changed,
      notice: isString(data.notice) ? data.notice : undefined,
    },
  };
};

export const postAdviserAction = async (
  action: string,
  values: Record<string, string>,
  assignmentId: string
) =>
  await submit(
    action,
    new URLSearchParams({ ...values, assignment: assignmentId })
  );

export const postAdviserForm = async (
  action: string,
  formElement: HTMLFormElement,
  assignmentId: string
) => {
  const body = new FormData(formElement);
  body.set("assignment", assignmentId);

  return await submit(action, body);
};
