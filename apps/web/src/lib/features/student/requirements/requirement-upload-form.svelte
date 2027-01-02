<script lang="ts">
	import { enhance } from "$app/forms";

	import FormField from "#lib/components/shared/form-field.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";

	import {
		uploadButtonLabel,
		uploadPendingLabel,
	} from "./display.ts";
	import type { RequirementDetailView } from "./types.ts";

	interface Props {
		detail: RequirementDetailView;
		error?: string | null;
		fieldErrors?: Record<string, string>;
		success?: string | null;
		successTitle?: string | null;
	}

	let {
		detail,
		error = null,
		fieldErrors = {},
		success = null,
		successTitle = null,
	}: Props = $props();

	let busy = $state(false);
	let notes = $state("");
	let selectedName = $state("");
	let fileInput = $state<HTMLInputElement | null>(null);

	const fileError = $derived(fieldErrors["file"] ?? null);
	const notesError = $derived(fieldErrors["notes"] ?? null);
	const actionLabel = $derived(uploadButtonLabel(detail));
	const pendingLabel = $derived(uploadPendingLabel(detail));

	const heading = $derived.by(() => {
		if (detail.statusKey === "needs_revision") {
			return "Upload corrected file";
		}

		if (detail.canReplace) {
			return "Replace file";
		}

		return "Upload draft";
	});

	const fileLabel = $derived(
		detail.allowedFormatsLabel === "PDF"
			? "Choose PDF file"
			: `Choose ${detail.allowedFormatsLabel} file`
	);
</script>

<section
	id="upload"
	class="flex scroll-mt-6 flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:scroll-mt-8 sm:p-5"
	aria-labelledby="requirement-upload-heading"
>
	<div>
		<h2 id="requirement-upload-heading" class="text-lg font-semibold text-foreground">
			{heading}
		</h2>
		<p class="mt-0.5 text-sm text-muted-foreground">
			Upload a {detail.allowedFormatsLabel} file up to {detail.maxSizeLabel}.
			Saving stores a private draft until you submit it.
		</p>
	</div>

	{#if success}
		<Alert.Root role="status">
			<Alert.Title>{successTitle ?? "Draft saved"}</Alert.Title>
			<Alert.Description>{success}</Alert.Description>
		</Alert.Root>
	{/if}

	{#if error}
		<Alert.Root variant="destructive">
			<Alert.Title>We could not save the file</Alert.Title>
			<Alert.Description>{error}</Alert.Description>
		</Alert.Root>
	{/if}

	<form
		method="POST"
		action="?/upload"
		enctype="multipart/form-data"
		novalidate
		class="flex flex-col gap-4"
		use:enhance={() => {
			busy = true;

			return async ({ result, update }) => {
				try {
					await update({ reset: false });

					if (result.type === "success") {
						notes = "";
						selectedName = "";

						if (fileInput) {
							fileInput.value = "";
						}
					}
				} finally {
					busy = false;
				}
			};
		}}
	>
		<input type="hidden" name="requirementSlug" value={detail.slug} />

		<Field.FieldGroup class="gap-4">
			<Field.Field data-invalid={Boolean(fileError)}>
				<Field.FieldLabel for="requirement-file">{fileLabel}</Field.FieldLabel>
				<Input
					id="requirement-file"
					name="file"
					type="file"
					accept={detail.acceptedMimeTypes.join(",")}
					class="min-h-11"
					bind:ref={fileInput}
					aria-invalid={Boolean(fileError)}
					aria-describedby="requirement-file-hint"
					onchange={(event) => {
						const input = event.currentTarget;

						selectedName = input.files?.[0]?.name ?? "";
					}}
				/>
				<Field.FieldDescription id="requirement-file-hint">
					{detail.allowedFormatsLabel} only. Maximum {detail.maxSizeLabel}.
				</Field.FieldDescription>
				{#if selectedName.length > 0}
					<p class="text-xs break-words text-muted-foreground">
						Selected: {selectedName}
					</p>
				{/if}
				{#if fileError}
					<Field.FieldError>{fileError}</Field.FieldError>
				{/if}
			</Field.Field>

			<FormField
				error={notesError ?? undefined}
				hint="Add context for your adviser. Up to 1000 characters."
				id="requirement-notes"
				label="Submission notes"
				optional
			>
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Textarea
						{id}
						name="notes"
						rows={3}
						maxlength={1000}
						bind:value={notes}
						aria-invalid={ariaInvalid}
						aria-describedby={describedBy}
						placeholder="Add context for your adviser"
					/>
				{/snippet}
			</FormField>
		</Field.FieldGroup>

		<div>
			<Button
				type="submit"
				class="min-h-11 w-full sm:w-auto"
				disabled={busy}
				aria-busy={busy}
			>
				{busy ? pendingLabel : actionLabel}
			</Button>
		</div>
	</form>
</section>
