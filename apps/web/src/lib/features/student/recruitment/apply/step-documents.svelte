<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import * as Field from "#lib/components/ui/field/index.js";

	import type { StudentDocumentRef } from "@catalyst-v2/core/applications";

	import DocumentPicker from "./document-picker.svelte";

	interface Props {
		documents: {
			endorsements: StudentDocumentRef[];
			resumes: StudentDocumentRef[];
		};
		endorsementId?: string;
		endorsementOptions: StudentDocumentRef[];
		error?: string | null;
		onChange?: () => void;
		onUploaded: (document: StudentDocumentRef) => void;
		resumeId?: string;
		resumeOptions: StudentDocumentRef[];
	}

	let {
		documents,
		endorsementId = $bindable(""),
		endorsementOptions,
		error = null,
		onChange,
		onUploaded,
		resumeId = $bindable(""),
		resumeOptions
	}: Props = $props();
</script>

<div class="flex flex-col gap-6">
	<Alert.Root>
		<Alert.Title>Both documents are required</Alert.Title>
		<Alert.Description>
			The school requires a résumé and an adviser-signed endorsement letter for internal applications. School policy settings are unavailable, so this rule still applies. Upload new versions here if needed. Replacing a library file never changes a submitted application.
		</Alert.Description>
	</Alert.Root>

	<Field.FieldGroup class="gap-6">
		<DocumentPicker
			accept=".pdf,application/pdf"
			action="?/uploadDocument"
			description="Choose the résumé version this employer will read."
			documentType="resume"
			documents={resumeOptions}
			legend="Résumé"
			{onChange}
			{onUploaded}
			bind:selected={resumeId}
			uploadHint="PDF only, up to 5 MB. The file is checked before it can be shared."
			uploadLabel="Upload résumé"
		/>

		<DocumentPicker
			accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
			action="?/uploadDocument"
			description="Choose the adviser-signed endorsement letter version this employer will read."
			documentType="endorsement_letter"
			documents={endorsementOptions}
			legend="Endorsement letter"
			{onChange}
			{onUploaded}
			bind:selected={endorsementId}
			uploadHint="PDF, JPG or PNG, up to 10 MB. The file is checked before it can be shared."
			uploadLabel="Upload endorsement letter"
		/>
	</Field.FieldGroup>

	{#if documents.resumes.length === 0 || documents.endorsements.length === 0}
		<p class="text-sm text-muted-foreground">
			You can also manage saved files on the
			<a class="font-medium text-primary underline underline-offset-4" href={resolve(toAppPath("/student/documents"))}>documents page</a>.
		</p>
	{/if}

	{#if error}
		<Alert.Root variant="destructive">
			<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
			<Alert.Title>Choose both documents</Alert.Title>
			<Alert.Description>{error}</Alert.Description>
		</Alert.Root>
	{/if}
</div>
