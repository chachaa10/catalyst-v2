/**
 * Submit one adviser form to its SvelteKit action and apply the result to the
 * page. The native form still posts without JavaScript. With JavaScript the
 * same request carries an extra scope field, so a role change refuses a write
 * that a stale screen started.
 */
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

const submit = async (
  action: string,
  body: BodyInit
): Promise<ActionResult> => {
  const sent = await settle(async () => {
    const response = await fetch(`?/${action}`, {
      body,
      headers: { accept: "application/json", "x-sveltekit-action": "true" },
      method: "POST",
    });
    return deserialize<
      { changed?: boolean; notice?: string },
      Record<string, unknown>
    >(await response.text());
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
  const data = (result.data ?? {}) as Record<string, unknown>;
  if (result.type === "failure") {
    return {
      message:
        typeof data["message"] === "string"
          ? data["message"]
          : "Check the marked fields. Nothing was saved.",
      ok: false,
    };
  }
  const changed = data["changed"] !== false;
  if (changed) {
    // A form write is a page change. Refresh the load so the page reads the
    // confirmed row, as the enhanced native form did before the migration.
    await invalidate("app:adviser");
  }
  return {
    ok: true,
    outcome: {
      changed,
      notice: typeof data["notice"] === "string" ? data["notice"] : undefined,
    },
  };
};

export const postAdviserAction = (
  action: string,
  values: Record<string, string>,
  assignmentId: string
): Promise<ActionResult> =>
  submit(action, new URLSearchParams({ ...values, assignment: assignmentId }));

/** Submit a multipart form, keeping the browser's own file field. */
export const postAdviserForm = (
  action: string,
  formElement: HTMLFormElement,
  assignmentId: string
): Promise<ActionResult> => {
  const body = new FormData(formElement);
  body.set("assignment", assignmentId);
  return submit(action, body);
};
