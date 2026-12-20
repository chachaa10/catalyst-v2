<script lang="ts">
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import FileUploadIcon from "@hugeicons/core-free-icons/FileUploadIcon";
	import { enhance } from "$app/forms";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { Option, Schema } from "effect";
	import type { SubmitFunction } from "$app/forms";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Badge } from "#lib/components/ui/badge/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as RadioGroup from "#lib/components/ui/radio-group/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { formatStudentDateTime } from "#lib/features/student/format.ts";

	import type { StudentDocumentRef } from "@catalyst-v2/core/applications";

	import { formatFileSize } from './view.ts';
import type { DocumentKind } from './view.ts';

	interface Props {
		accept: string;
		action: string;
		description: string;
		documentType: DocumentKind;
		documents: StudentDocumentRef[];
		legend: string;
		onChange?: (() => void) | undefined;
		onUploaded: (document: StudentDocumentRef) => void;
		selected?: string;
		uploadHint: string;
		uploadLabel: string;
	}

	const documentSchema = Schema.Struct({
		fileName: Schema.String,
		id: Schema.String,
		isProfileResume: Schema.Boolean,
		sizeBytes: Schema.Number,
		type: Schema.Literals(["resume", "endorsement_letter"]),
		uploadedAt: Schema.String,
	});

	const uploadSuccessSchema = Schema.Struct({
		document: Schema.optional(documentSchema),
	});

	const uploadFailureSchema = Schema.Struct({
		error: Schema.optional(Schema.String),
	});

	let {
		accept,
		action,
		description,
		documentType,
		documents,
		legend,
		onChange,
		onUploaded,
		selected = $bindable(""),
		uploadHint,
		uploadLabel
	}: Props = $props();

	let uploading = $state(false);
	let uploadError = $state<string | null>(null);
	let uploadNotice = $state<string | null>(null);
	let uploadForm = $state<HTMLFormElement | null>(null);
	let uploadInputKey = $state(0);

	const handleUpload: SubmitFunction = () => {
		uploading = true;
		uploadError = null;
		uploadNotice = null;

		return ({ result }) => {
			uploading = false;

			if (result.type === "success") {
				const data = Option.getOrNull(
					Schema.decodeUnknownOption(uploadSuccessSchema)(result.data)
				);

				const document = data?.document;

				if (document !== undefined) {
					onUploaded(document);
					selected = document.id;
					uploadNotice = `Added ${document.fileName}.`;
					uploadForm?.reset();
					uploadInputKey += 1;
				}

				return;
			}

			if (result.type === "failure") {
				const data = Option.getOrNull(
					Schema.decodeUnknownOption(uploadFailureSchema)(result.data)
				);

				uploadError = data?.error ?? "Could not upload the file. Try again.";

				return;
			}

			uploadError = "Could not upload the file. Try again.";
		};
	};
</script>

<Field.FieldSet>
	<Field.FieldLegend variant="label">{legend}</Field.FieldLegend>
	<Field.FieldDescription>{description}</Field.FieldDescription>

	{#if documents.length === 0}
		<Alert.Root>
			<Alert.Title>No {legend.toLowerCase()} in your library yet</Alert.Title>
			<Alert.Description>
				Upload a file below to use it for this application. You can also manage files on the documents page.
			</Alert.Description>
			<Alert.Action>
				<Button href="/student/documents" variant="outline" size="sm">Open documents</Button>
			</Alert.Action>
		</Alert.Root>
	{:else}
		<RadioGroup.Root
			bind:value={selected}
			class="gap-2"
			onValueChange={() => onChange?.()}
		>
			{#each documents as document (document.id)}
				<Field.Field
					orientation="horizontal"
					class="items-start rounded-lg border border-border bg-background p-3"
				>
					<RadioGroup.Item
						id={`${documentType}-${document.id}`}
						value={document.id}
						class="mt-0.5"
					/>
					<Field.FieldLabel
						for={`${documentType}-${document.id}`}
						class="min-w-0 flex-1 flex-col items-start gap-0.5 font-normal"
					>
						<span class="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
							<span class="break-all">{document.fileName}</span>
							{#if document.isProfileResume}
								<Badge variant="secondary">Profile résumé</Badge>
							{/if}
						</span>
						<span class="text-xs text-muted-foreground">
							Version uploaded {formatStudentDateTime(document.uploadedAt)} · {formatFileSize(document.sizeBytes)}
						</span>
					</Field.FieldLabel>
				</Field.Field>
			{/each}
		</RadioGroup.Root>
	{/if}

	<form
		bind:this={uploadForm}
		method="POST"
		{action}
		enctype="multipart/form-data"
		novalidate
		class="flex flex-col gap-3 rounded-lg border border-dashed border-border bg-background p-3"
		use:enhance={handleUpload}
	>
		<input type="hidden" name="documentType" value={documentType} />
		<Field.Field data-invalid={uploadError !== null}>
			<Field.FieldLabel for={`upload-${documentType}-${uploadInputKey}`}>
				{uploadLabel} (optional)
			</Field.FieldLabel>
			{#key uploadInputKey}
				<Input
					id={`upload-${documentType}-${uploadInputKey}`}
					name="file"
					type="file"
					{accept}
					aria-invalid={uploadError !== null}
					aria-describedby={`upload-${documentType}-help`}
				/>
			{/key}
			<Field.FieldDescription id={`upload-${documentType}-help`}>
				{uploadHint}
			</Field.FieldDescription>
			{#if uploadError}
				<Field.FieldError>
					<HugeiconsIcon icon={AlertCircleIcon} class="size-3.5" aria-hidden="true" />
					{uploadError}
				</Field.FieldError>
			{/if}
		</Field.Field>
		<div class="flex flex-wrap items-center gap-2">
			<Button type="submit" variant="outline" disabled={uploading} aria-busy={uploading}>
				{#if uploading}
					<Spinner data-icon="inline-start" />
				{:else}
					<HugeiconsIcon icon={FileUploadIcon} data-icon="inline-start" aria-hidden="true" />
				{/if}
				{uploading ? "Uploading…" : uploadLabel}
			</Button>
			{#if uploadNotice}
				<span role="status" class="text-xs font-medium text-state-success-ink">
					{uploadNotice}
				</span>
			{/if}
		</div>
	</form>
</Field.FieldSet>
