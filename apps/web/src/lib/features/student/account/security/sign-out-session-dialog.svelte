<script lang="ts">
	import { enhance } from "$app/forms";

	import { Button } from "#lib/components/ui/button/index.js";
	import * as Dialog from "#lib/components/ui/dialog/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { settle } from "#lib/settle.ts";

	interface Props {
		device: string;
		ipAddress: string | null;
		sessionId: string;
	}

	let { device, ipAddress, sessionId }: Props = $props();

	let open = $state(false);
	let busy = $state(false);

	const address = $derived(ipAddress ?? "an unrecorded IP address");
</script>

<Dialog.Root bind:open>
	<Dialog.Trigger>
		{#snippet child({ props })}
			<Button
				type="button"
				variant="outline"
				class="min-h-11"
				aria-label={`Sign out session on ${device} at ${address}`}
				{...props}
			>
				Sign out
			</Button>
		{/snippet}
	</Dialog.Trigger>
	<Dialog.Content
		showCloseButton={false}
		class="w-full max-w-md rounded-[14px] border border-border bg-card p-5 text-card-foreground shadow-lg"
	>
		<Dialog.Header class="text-start">
			<Dialog.Title class="text-base font-semibold">Sign out this session?</Dialog.Title>
			<Dialog.Description class="mt-1 text-sm text-muted-foreground">
				Sign out the session on {device} at {address}? That device must sign in again. This
				session stays signed in.
			</Dialog.Description>
		</Dialog.Header>
		<form
			novalidate
			method="POST"
			action="?/revokeSession"
			class="mt-4 flex flex-wrap justify-end gap-2"
			use:enhance={() => {
				busy = true;
				return async ({ update }) => {
					const outcome = await settle(() => update());
					busy = false;
					open = false;
					if (!outcome.ok) {
						throw outcome.error;
					}
				};
			}}
		>
			<input type="hidden" name="sessionId" value={sessionId} />
			<Dialog.Close>
				{#snippet child({ props })}
					<Button
						type="button"
						variant="outline"
						class="min-h-11"
						disabled={busy}
						{...props}
					>
						Cancel
					</Button>
				{/snippet}
			</Dialog.Close>
			<Button
				type="submit"
				variant="destructive"
				class="min-h-11"
				disabled={busy}
				aria-busy={busy}
			>
				{#if busy}
					<Spinner data-icon="inline-start" aria-label="Signing out session" />
					Signing out…
				{:else}
					Sign out session
				{/if}
			</Button>
		</form>
	</Dialog.Content>
</Dialog.Root>
