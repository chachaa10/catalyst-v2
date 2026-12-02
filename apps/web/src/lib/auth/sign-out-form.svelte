<script lang="ts">
  import { applyAction, deserialize } from "$app/forms";
  import { createForm } from "@tanstack/svelte-form";

  import { Button } from "#lib/components/ui/button/index.js";
  import type { ButtonProps } from "#lib/components/ui/button/index.js";
  import { settle } from "#lib/settle.ts";

  interface Props {
    buttonClass?: string;
    class?: string;
    label?: string;
    pendingLabel?: string;
    variant?: ButtonProps["variant"];
  }

  let {
    buttonClass = "",
    class: className = "",
    label = "Sign out",
    pendingLabel = "Signing out…",
    variant = "outline",
  }: Props = $props();

  let failure = $state("");
  let pending = $state(false);

  const form = createForm(() => ({
    defaultValues: {},
    onSubmit: async () => {
      if (pending) {
        return;
      }
      pending = true;
      failure = "";

      const sent = await settle(async () => {
        const response = await fetch("/login?/signOut", {
          body: new URLSearchParams(),
          headers: { accept: "application/json", "x-sveltekit-action": "true" },
          method: "POST",
        });
        return deserialize(await response.text());
      });

      pending = false;
      if (!sent.ok || sent.value.type === "error") {
        failure = "Could not sign out. Try again.";
        return;
      }
      await applyAction(sent.value);
    },
  }));
</script>

<!-- The native post keeps sign-out working without JavaScript. -->
<form
  action="/login?/signOut"
  class={className}
  method="post"
  onsubmit={(event) => {
    event.preventDefault();
    void form.handleSubmit();
  }}
>
  <Button class={buttonClass} disabled={pending} type="submit" {variant}>
    {pending ? pendingLabel : label}
  </Button>
  {#if failure}
    <p class="mt-2 text-sm text-destructive" role="alert">{failure}</p>
  {/if}
</form>
