import { updateDisplayName } from "@catalyst-v2/core/identity";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import {
  loadRequestActor,
  resolveRequestSession,
} from "#lib/server/request-identity.server.ts";
import { settle } from "#lib/settle.ts";
import { auth } from "@/services";

const textOf = (formData: FormData, name: string) => {
  const value = formData.get(name);

  return value instanceof File || value === null ? "" : value.trim();
};

const unchanged = (name: string) => ({
  ok: true as const,
  value: {
    changes: [],
    intent: "profile" as const,
    name,
    text: `Your display name is already ${name}.`,
    title: "Display name unchanged",
  },
});

const saveFailed = () => ({
  error: "We could not save your display name. Try again.",
  fieldErrors: undefined,
  intent: "profile",
  ok: false as const,
  status: 503,
});

export const saveDisplayNameFromForm = async (input: {
  formData: FormData;
  headers: Headers;
}) => {
  const name = textOf(input.formData, "name");

  if (name.length < 2) {
    return {
      error: "Enter a display name with at least 2 characters.",
      fieldErrors: { name: "Enter a display name with at least 2 characters." },
      intent: "profile",
      ok: false as const,
      status: 400,
    };
  }

  const loaded = await settle(
    async () =>
      await resolveRequestSession(
        input.headers,
        async () => await auth.api.getSession({ headers: input.headers })
      )
  );

  if (!loaded.ok) {
    console.error("[account-profile] session lookup failed", loaded.error);

    return {
      error: "We could not load your account. Try again.",
      fieldErrors: undefined,
      intent: "profile",
      ok: false as const,
      status: 503,
    };
  }

  if (loaded.value === null) {
    return {
      error: "Your session has ended. Sign in again.",
      fieldErrors: undefined,
      intent: "profile",
      ok: false as const,
      status: 401,
    };
  }

  const current = loaded.value;
  const before = current.user.name;

  if (before === name) {
    return unchanged(name);
  }

  const loadedActor = await loadRequestActor(current.user.id);

  if (!loadedActor.ok) {
    console.error("[account-profile] actor lookup failed", loadedActor.error);

    return saveFailed();
  }

  if (loadedActor.value === null) {
    return {
      error: "Your session has ended. Sign in again.",
      fieldErrors: undefined,
      intent: "profile",
      ok: false as const,
      status: 401,
    };
  }

  const updated = await runServerEffect(
    updateDisplayName({ actor: loadedActor.value, name })
  );

  if (!updated.ok) {
    console.error("[account-profile] update failed", updated.error);

    return saveFailed();
  }

  if (!updated.value.changed) {
    return unchanged(updated.value.name);
  }

  return {
    ok: true as const,
    value: {
      changes: [
        {
          after: updated.value.name,
          before: updated.value.before,
          label: "Display name",
        },
      ],
      intent: "profile" as const,
      name: updated.value.name,
      text: `Display name changed from ${updated.value.before} to ${updated.value.name}.`,
      title: "Profile updated",
    },
  };
};
