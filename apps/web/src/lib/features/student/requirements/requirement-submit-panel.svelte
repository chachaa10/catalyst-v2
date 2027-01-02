<script lang="ts">
	import { enhance } from "$app/forms";

	import { actionErrorOf, isActionRecord } from "#lib/action-payload.ts";
	import ConfirmDialog from "#lib/components/shared/confirm-dialog.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";

	import type { RequirementDetailView } from "./types.ts";

	interface Props {
		detail: RequirementDetailView;
		error?: string | null;
		success?: string | null;
		successTitle?: string | null;
	}

	let {
		detail,
		error = null,
		success = null,
		successTitle = null,
	}: Props = $props();

	let submitBusy = $state(false);
	let removeError = $state<string | null>(null);

	const showPanel = $derived(
		detail.canSubmit ||
			detail.canRemove ||
			Boolean(success) ||
			Boolean(error)
	);

	const submitLabel = $derived(
		detail.statusKey === "needs_revision"
			? "Submit revision"
			: "Submit requirement"
	);

	const submitPendingLabel = $derived(
		detail.statusKey === "needs_revision"
			? "Submitting revision…"
			: "Submitting requirement…"
	);

	const removeDescription = $derived(
		detail.replacementReady && detail.statusKey === "needs_revision"
			? `This removes only the corrected file you uploaded after the review for ${detail.name}. Earlier versions and the adviser's feedback stay in the record.`
			: `This removes the saved draft file and its versions from ${detail.name}. The requirement returns to Missing.`
	);
</script>

{#if showPanel}
	<section
		id="submit"
		class="flex scroll-mt-6 flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:scroll-mt-8 sm:p-5"
		aria-labelledby="requirement-submit-heading"
	>
		<div>
			<h2 id="requirement-submit-heading" class="text-lg font-semibold text-foreground">
				Submit for review
			</h2>
			<p class="mt-0.5 text-sm text-muted-foreground">
				{detail.statusKey === "needs_revision"
					? "Send the corrected file to your adviser for review. The previous version and feedback stay in the record."
					: "Send the current draft to your adviser for review. You can replace the file before you submit."}
			</p>
		</div>

		{#if success}
			<Alert.Root role="status">
				<Alert.Title>{successTitle ?? "Requirement submitted"}</Alert.Title>
				<Alert.Description>{success}</Alert.Description>
			</Alert.Root>
		{/if}

		{#if error}
			<Alert.Root variant="destructive">
				<Alert.Title>We could not submit the requirement</Alert.Title>
				<Alert.Description>{error}</Alert.Description>
			</Alert.Root>
		{/if}

		<div class="flex flex-wrap items-center gap-3">
			{#if detail.canSubmit}
				<form
					method="POST"
					action="?/submit"
					novalidate
					use:enhance={() => {
						submitBusy = true;

						return async ({ update }) => {
							try {
								await update({ reset: false });
							} finally {
								submitBusy = false;
							}
						};
					}}
				>
					<input type="hidden" name="requirementSlug" value={detail.slug} />
					<Button
						type="submit"
						class="min-h-11 w-full sm:w-auto"
						disabled={submitBusy}
						aria-busy={submitBusy}
					>
						{submitBusy ? submitPendingLabel : submitLabel}
					</Button>
				</form>
			{/if}

			{#if detail.canRemove}
				<ConfirmDialog
					action="?/remove"
					cancelLabel="Cancel"
					description={removeDescription}
					fields={{ requirementSlug: detail.slug }}
					label="Remove draft"
					onResult={async ({ close, result, update }) => {
						if (result.type === "failure") {
							const payload = isActionRecord(result.data)
								? result.data
								: undefined;

							removeError =
								actionErrorOf(payload) ??
								"We could not remove the draft. Try again.";
							await update({ reset: false });

							return;
						}

						close();
						await update();
					}}
					onSubmit={() => {
						removeError = null;
					}}
					pendingLabel="Removing draft…"
					submitLabel="Remove draft"
					title={`Remove draft for ${detail.name}?`}
					triggerClass="min-h-11"
					triggerVariant="outline"
					variant="destructive"
				>
					{#if removeError}
						<Alert.Root variant="destructive" class="mt-3">
							<Alert.Title>We could not remove the draft</Alert.Title>
							<Alert.Description>{removeError}</Alert.Description>
						</Alert.Root>
					{/if}
				</ConfirmDialog>
			{/if}
		</div>
	</section>
{/if}
