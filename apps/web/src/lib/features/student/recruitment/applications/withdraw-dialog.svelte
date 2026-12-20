<script lang="ts">
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import { enhance } from "$app/forms";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { Option, Schema } from "effect";
	import type { SubmitFunction } from "$app/forms";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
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

	const failureSchema = Schema.Struct({
		error: Schema.optional(Schema.String),
		fieldErrors: Schema.optional(Schema.Record(Schema.String, Schema.String)),
	});

	let {
		action = "?/withdraw",
		applicationId,
		companyName,
		role,
		size = "sm",
		triggerLabel = "Withdraw",
		variant = "outline"
	}: Props = $props();

	let open = $state(false);
	let busy = $state(false);
	let error = $state<string | null>(null);
	let fieldError = $state<string | null>(null);
	let reasonId = $props.id();

	const handleSubmit: SubmitFunction = () => {
		busy = true;
		error = null;
		fieldError = null;

		return async ({ result, update }) => {
			if (result.type === "failure") {
				const payload = Option.getOrNull(
					Schema.decodeUnknownOption(failureSchema)(result.data)
				);

				busy = false;
				error = payload?.error ?? "Could not withdraw the application. Try again.";
				fieldError = payload?.fieldErrors?.["reason"] ?? null;

				return;
			}

			if (result.type === "error") {
				busy = false;
				error = "Could not withdraw the application. Try again.";

				return;
			}

			busy = false;
			await update();
		};
	};
</script>

<AlertDialog.Root bind:open>
	<AlertDialog.Trigger>
		{#snippet child({ props })}
			<Button {...props} type="button" {variant} {size} class="min-h-9">
				{triggerLabel}
			</Button>
		{/snippet}
	</AlertDialog.Trigger>
	<AlertDialog.Content class="max-w-md">
		<AlertDialog.Header>
			<AlertDialog.Title>Withdraw this application?</AlertDialog.Title>
			<AlertDialog.Description>
				This withdraws your application for {companyName} — {role}. Any pending offer is released and the attempt history is kept. Withdrawal cannot be undone.
			</AlertDialog.Description>
		</AlertDialog.Header>
		<form method="POST" {action} novalidate class="flex flex-col gap-4" use:enhance={handleSubmit}>
			<input type="hidden" name="applicationId" value={applicationId} />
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
			<div class="flex flex-wrap justify-end gap-2">
				<AlertDialog.Cancel type="button" variant="outline" disabled={busy}>Keep application</AlertDialog.Cancel>
				<Button type="submit" variant="destructive" disabled={busy} aria-busy={busy}>
					{#if busy}
						<Spinner data-icon="inline-start" />
					{/if}
					{busy ? "Withdrawing application…" : "Withdraw application"}
				</Button>
			</div>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
