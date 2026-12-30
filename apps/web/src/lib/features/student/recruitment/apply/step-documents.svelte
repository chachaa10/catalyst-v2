<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import * as Field from "#lib/components/ui/field/index.js";

	import type {
		StudentApplicationRequirement,
		StudentDocumentLibrary,
		StudentDocumentRef
	} from "@catalyst-v2/core/applications";

	import DocumentPicker from "./document-picker.svelte";

	interface Props {
		checklist: readonly StudentApplicationRequirement[];
		documents: StudentDocumentLibrary;
		endorsementId?: string;
		endorsementOptions: StudentDocumentRef[];
		error?: string | null;
		onChange?: () => void;
		onRequirementChange: (key: string, value: string) => void;
		onUploaded: (document: StudentDocumentRef, requirementKey: string | null) => void;
		otherOptions: StudentDocumentRef[];
		requirementFiles: Readonly<Record<string, string>>;
		resumeId?: string;
		resumeOptions: StudentDocumentRef[];
	}

	let {
		checklist,
		documents,
		endorsementId = $bindable(""),
		endorsementOptions,
		error = null,
		onChange,
		onRequirementChange,
		onUploaded,
		otherOptions,
		requirementFiles,
		resumeId = $bindable(""),
		resumeOptions
	}: Props = $props();

	const hasResume = $derived(checklist.some((item) => item.kind === "resume"));

	const endorsementRequirement = $derived(
		checklist.find((item) => item.kind === "endorsement_letter") ?? null
	);

	const additionalRequirements = $derived(
		checklist.filter((item) => item.kind === "additional_document")
	);

	const requiredLabels = $derived(
		checklist.map((item) => item.label).join(", ")
	);
</script>

<div class="flex flex-col gap-6">
	<Alert.Root>
		<Alert.Title>Required application documents</Alert.Title>
		<Alert.Description>
			This checklist combines school requirements and approved posting additions: {requiredLabels}. A message attachment cannot replace a required document. Upload new versions here if needed. Replacing a library file never changes a submitted application.
		</Alert.Description>
	</Alert.Root>

	<Field.FieldGroup class="gap-6">
		{#if hasResume}
			<DocumentPicker
				accept=".pdf,application/pdf"
				action="?/uploadDocument"
				description="Choose the resume version this employer will read."
				documentType="resume"
				documents={resumeOptions}
				legend="Resume"
				{onChange}
				onUploaded={(document) => onUploaded(document, null)}
				bind:selected={resumeId}
				uploadHint="PDF only, up to 5 MB. The file is checked before it can be shared."
				uploadLabel="Upload resume"
			/>
		{/if}

		{#if endorsementRequirement}
			<DocumentPicker
				accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
				action="?/uploadDocument"
				description="Choose the adviser-signed endorsement letter version this employer will read."
				documentType="endorsement_letter"
				documents={endorsementOptions}
				legend="Endorsement letter"
				{onChange}
				onUploaded={(document) => onUploaded(document, null)}
				bind:selected={endorsementId}
				uploadHint="PDF, JPG or PNG, up to 10 MB. The file is checked before it can be shared."
				uploadLabel="Upload endorsement letter"
			/>
		{/if}

		{#each additionalRequirements as requirement (requirement.key)}
			<DocumentPicker
				accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
				action="?/uploadDocument"
				description={requirement.instructions ?? "Choose the supporting document this employer requires."}
				documentType="other"
				documents={otherOptions}
				idPrefix={requirement.key}
				legend={requirement.label}
				{onChange}
				onSelect={(value) => onRequirementChange(requirement.key, value)}
				onUploaded={(document) => onUploaded(document, requirement.key)}
				selected={requirementFiles[requirement.key] ?? ""}
				uploadHint="PDF, JPG or PNG, up to 10 MB. The file is checked before it can be shared."
				uploadLabel={`Upload ${requirement.label.toLowerCase()}`}
			/>
		{/each}
	</Field.FieldGroup>

	{#if documents.resumes.length === 0 || documents.endorsements.length === 0 || (additionalRequirements.length > 0 && documents.others.length === 0)}
		<p class="text-sm text-muted-foreground">
			You can also manage saved files on the
			<a class="font-medium text-primary underline underline-offset-4" href={resolve(toAppPath("/student/documents"))}>documents page</a>.
		</p>
	{/if}

	{#if error}
		<Alert.Root variant="destructive">
			<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
			<Alert.Title>Complete the required documents</Alert.Title>
			<Alert.Description>{error}</Alert.Description>
		</Alert.Root>
	{/if}
</div>
