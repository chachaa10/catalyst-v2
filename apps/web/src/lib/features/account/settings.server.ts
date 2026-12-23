import { settle } from "#lib/settle.ts";
import { auth } from "@/services";

const textOf = (formData: FormData, name: string) => {
  const value = formData.get(name);

  return value instanceof File || value === null ? "" : value.trim();
};

export const saveDisplayNameFromForm = async (input: {
  formData: FormData;
  headers: Headers;
}) => {
  const name = textOf(input.formData, "name");

  if (name.length < 2) {
    return {
      error: "Enter a display name with at least 2 characters.",
      fieldErrors: { name: "Enter a display name with at least 2 characters." },
      ok: false as const,
      status: 400,
    };
  }

  const updated = await settle(
    async () =>
      await auth.api.updateUser({
        body: { name },
        headers: input.headers,
      })
  );

  if (!updated.ok) {
    console.error("[account-profile] update failed", updated.error);

    return {
      error: "We could not save your display name. Try again.",
      fieldErrors: undefined,
      ok: false as const,
      status: 503,
    };
  }

  return {
    ok: true as const,
    value: {
      changes: [{ after: name, before: null, label: "Display name" }],
      name,
      text: `Display name updated to ${name}.`,
      title: "Profile updated",
    },
  };
};
