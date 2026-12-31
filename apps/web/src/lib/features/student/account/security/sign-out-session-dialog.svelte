<script lang="ts">
	import ConfirmDialog from "#lib/components/shared/confirm-dialog.svelte";
	import { settle } from "#lib/settle.ts";

	interface Props {
		device: string;
		ipAddress: string | null;
		sessionId: string;
	}

	let { device, ipAddress, sessionId }: Props = $props();

	const address = $derived(ipAddress ?? "an unrecorded IP address");
</script>

<ConfirmDialog
	action="?/revokeSession"
	cancelLabel="Cancel"
	description={`Sign out the session on ${device} at ${address}? That device must sign in again. This session stays signed in.`}
	fields={{ sessionId }}
	label="Sign out"
	onResult={async ({ close, update }) => {
		const outcome = await settle(() => update());

		close();

		if (!outcome.ok) {
			throw outcome.error;
		}
	}}
	pendingLabel="Signing out…"
	pendingSpinner
	pendingSpinnerLabel="Signing out session"
	submitLabel="Sign out session"
	title="Sign out this session?"
	triggerAriaLabel={`Sign out session on ${device} at ${address}`}
	triggerClass="min-h-11"
	triggerVariant="outline"
	variant="destructive"
/>
