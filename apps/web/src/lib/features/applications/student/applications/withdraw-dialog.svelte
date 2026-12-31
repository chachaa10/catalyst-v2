<script lang="ts">
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import {
		actionErrorOf,
		actionFieldErrorOf,
		isActionRecord,
	} from "#lib/action-payload.ts";
	import ConfirmDialog from "#lib/components/shared/confirm-dialog.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";

	interface Props {
		action?: string;
		applicationId: string;
		companyName: string;
		role: string;
		size?: "default" | "sm";
		triggerLabel?: string;
		variant?: "outline" | "ghost" | "destructive";
	}

	let {
		action = "?/withdraw",
		applicationId,
		companyName,
		role,
		size = "sm",
		triggerLabel = "Withdraw",
		variant = "outline",
	}: Props = $props();

	let error = $state<string | null>(null);
	let fieldError = $state<string | null>(null);
	let reasonId = $props.id();
</script>

<ConfirmDialog
	{action}
	cancelLabel="Keep application"
	description={`This withdraws your application for ${companyName} — ${role}. Any pending offer is released and the attempt history is kept. Withdrawal cannot be undone.`}
	fields={{ applicationId }}
	label={triggerLabel}
	onResult={async ({ close, result, update }) => {
		if (result.type === "failure") {
			const payload = isActionRecord(result.data)
				? result.data
				: undefined;

			error =
				actionErrorOf(payload) ??
				"Could not withdraw the application. Try again.";
			fieldError = actionFieldErrorOf(payload, "reason") ?? null;

			return;
		}

		if (result.type === "error") {
			error = "Could not withdraw the application. Try again.";

			return;
		}

		error = null;
		fieldError = null;
		close();
		await update();
	}}
	onSubmit={() => {
		error = null;
		fieldError = null;
	}}
	pendingLabel="Withdrawing application…"
	pendingSpinner
	submitLabel="Withdraw application"
	title="Withdraw this application?"
	triggerClass="min-h-9"
	triggerSize={size}
	triggerVariant={variant}
	variant="destructive"
>
	{#if error}
		<Alert.Root variant="destructive">
			<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
			<Alert.Title>We could not withdraw the application</Alert.Title>
			<Alert.Description>{error}</Alert.Description>
		</Alert.Root>
	{/if}
	<Field.Field data-invalid={fieldError !== null}>
		<Field.FieldLabel for={reasonId}>Reason for withdrawing (optional)</Field.FieldLabel>
		<Textarea
			id={reasonId}
			name="reason"
			rows={3}
			maxlength={500}
			aria-invalid={fieldError !== null}
			placeholder="Share why you are withdrawing this application."
		/>
		{#if fieldError}
			<Field.FieldError>{fieldError}</Field.FieldError>
		{/if}
	</Field.Field>
</ConfirmDialog>
