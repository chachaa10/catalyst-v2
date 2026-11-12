<script lang="ts">
  import Button from "#lib/components/ui/button.svelte"
  import { resendVerificationEmail } from "#lib/auth/forms.ts"

  let { identifier }: { identifier: string } = $props()
  let status = $state<"idle" | "sending">("idle")
  let note = $state("")

  const send = async () => {
    status = "sending"
    note = await resendVerificationEmail(identifier)
    status = "idle"
  }
</script>

<Button
  disabled={status === "sending"}
  size="sm"
  type="button"
  variant="secondary"
  onclick={send}
>
  {status === "sending" ? "Sending..." : "Resend verification email"}
</Button>

{#if note}
  <p class="mt-2 text-xs leading-5" role="status">{note}</p>
{/if}
