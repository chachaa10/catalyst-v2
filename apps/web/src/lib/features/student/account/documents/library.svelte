<script lang="ts">
	import { enhance } from "$app/forms";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import File02Icon from "@hugeicons/core-free-icons/File02Icon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import Upload01Icon from "@hugeicons/core-free-icons/Upload01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { LibraryWorkspaceView } from "@catalyst-v2/core/documents";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import * as Empty from "#lib/components/ui/empty/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { settle } from "#lib/settle.ts";

	import { displayValue, formatBytes } from "#lib/features/student/account/profile/helpers.ts";
	import FileRow from "./file-row.svelte";
	import type { DocumentActionData } from "./types.ts";

	interface Props {
		readOnly?: boolean;
		form: DocumentActionData | undefined;
		library: LibraryWorkspaceView;
	}

	let { form, library, readOnly = false }: Props = $props();

	let resumeBusy = $state(false);
	let supportingBusy = $state(false);

	const resumeForm = $derived(form?.intent === "resume" ? form : undefined);
	const resumeError = $derived(resumeForm?.error);
	const resumeFieldError = $derived(resumeForm?.fieldErrors?.["resume"]);

	const resumeSaved = $derived(
		resumeError === undefined ? resumeForm?.saved : undefined
	);

	const supportingForm = $derived(
		form?.intent === "supporting" ? form : undefined
	);

	const supportingError = $derived(supportingForm?.error);

	const supportingFieldError = $derived(
		supportingForm?.fieldErrors?.["supporting"]
	);

	const supportingSaved = $derived(
		supportingError === undefined ? supportingForm?.saved : undefined
	);
</script>

<div class="flex flex-col gap-6">
	<Alert.Root class="border-state-info-ink/25 bg-state-info-soft text-state-info-ink">
		<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
		<Alert.Title>Private document library</Alert.Title>
		<Alert.Description class="text-foreground/80">
			These files belong to your account. Every preview and download rechecks your ownership.
			Replacing your résumé updates your profile link and keeps the earlier version here.
		</Alert.Description>
	</Alert.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title class="text-base">Current résumé</Card.Title>
			<Card.Description>
				Applications use the résumé you upload here. A submitted application keeps its own
				copy when you replace your résumé.
			</Card.Description>
		</Card.Header>
		<Card.Content class="flex flex-col gap-4">
			{#if resumeError}
				<Alert.Root variant="destructive">
					<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
					<Alert.Title>Résumé not saved</Alert.Title>
					<Alert.Description>{resumeError}</Alert.Description>
				</Alert.Root>
			{/if}

			{#if resumeSaved}
				<Alert.Root class="border-state-success-ink/30 bg-state-success-soft text-state-success-ink">
					<HugeiconsIcon icon={CheckmarkCircle01Icon} aria-hidden="true" />
					<Alert.Title>{resumeSaved.title}</Alert.Title>
					<Alert.Description class="text-foreground/80">
						<p>{resumeSaved.text}</p>
						{#if resumeSaved.changes && resumeSaved.changes.length > 0}
							<ul class="list-disc ps-4">
								{#each resumeSaved.changes as change (change.label)}
									<li>
										{change.label}: {displayValue(change.before)} → {displayValue(change.after)}
									</li>
								{/each}
							</ul>
						{/if}
					</Alert.Description>
				</Alert.Root>
			{/if}

			{#if library.currentResume !== null}
				<ul class="flex flex-col gap-2">
					<FileRow file={library.currentResume} />
				</ul>
			{:else}
				<Empty.Root class="border border-dashed border-border">
					<Empty.Header>
						<Empty.Media variant="icon">
							<HugeiconsIcon icon={File02Icon} aria-hidden="true" />
						</Empty.Media>
						<Empty.Title>No résumé uploaded yet</Empty.Title>
						<Empty.Description>
							Upload a PDF résumé to use it for applications. A résumé is optional for
							browsing and external registration.
						</Empty.Description>
					</Empty.Header>
				</Empty.Root>
			{/if}

			{#if !readOnly}
			<form
				novalidate
				method="POST"
				enctype="multipart/form-data"
				action="?/uploadResume"
				class="flex flex-col gap-4 border-t border-border pt-4"
				use:enhance={() => {
					resumeBusy = true;
					return async ({ update }) => {
						const outcome = await settle(() => update({ reset: false }));
						resumeBusy = false;
						if (!outcome.ok) {
							throw outcome.error;
						}
					};
				}}
			>
				<Field.Field data-invalid={resumeFieldError !== undefined}>
					<Field.FieldLabel for="resume-file">Résumé PDF (optional)</Field.FieldLabel>
					<Input
						id="resume-file"
						name="resume"
						type="file"
						accept=".pdf,application/pdf"
						aria-invalid={resumeFieldError !== undefined}
					/>
					<Field.FieldDescription>
						PDF up to {formatBytes(library.maxResumeBytes)}. Replacing your résumé keeps the
						earlier version in your library.
					</Field.FieldDescription>
					{#if resumeFieldError}
						<Field.FieldError>{resumeFieldError}</Field.FieldError>
					{/if}
				</Field.Field>
				<div>
					<Button type="submit" class="min-h-11" disabled={resumeBusy} aria-busy={resumeBusy}>
						{#if resumeBusy}
							<Spinner data-icon="inline-start" />
							{library.currentResume === null ? "Uploading résumé…" : "Replacing résumé…"}
						{:else}
							<HugeiconsIcon icon={Upload01Icon} data-icon="inline-start" aria-hidden="true" />
							{library.currentResume === null ? "Upload résumé" : "Replace résumé"}
						{/if}
					</Button>
				</div>
			</form>
			{/if}
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title class="text-base">Supporting documents</Card.Title>
			<Card.Description>
				Keep certificates, endorsements and other supporting files in your private library.
			</Card.Description>
		</Card.Header>
		<Card.Content class="flex flex-col gap-4">
			{#if supportingError}
				<Alert.Root variant="destructive">
					<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
					<Alert.Title>Supporting document not saved</Alert.Title>
					<Alert.Description>{supportingError}</Alert.Description>
				</Alert.Root>
			{/if}

			{#if supportingSaved}
				<Alert.Root class="border-state-success-ink/30 bg-state-success-soft text-state-success-ink">
					<HugeiconsIcon icon={CheckmarkCircle01Icon} aria-hidden="true" />
					<Alert.Title>{supportingSaved.title}</Alert.Title>
					<Alert.Description class="text-foreground/80">
						<p>{supportingSaved.text}</p>
						{#if supportingSaved.changes && supportingSaved.changes.length > 0}
							<ul class="list-disc ps-4">
								{#each supportingSaved.changes as change (change.label)}
									<li>
										{change.label}: {displayValue(change.before)} → {displayValue(change.after)}
									</li>
								{/each}
							</ul>
						{/if}
					</Alert.Description>
				</Alert.Root>
			{/if}

			{#if library.supporting.length === 0}
				<Empty.Root class="border border-dashed border-border">
					<Empty.Header>
						<Empty.Media variant="icon">
							<HugeiconsIcon icon={File02Icon} aria-hidden="true" />
						</Empty.Media>
						<Empty.Title>No supporting documents yet</Empty.Title>
						<Empty.Description>
							Upload a PDF, JPG or PNG file to keep it in your library.
						</Empty.Description>
					</Empty.Header>
				</Empty.Root>
			{:else}
				<ul class="flex flex-col gap-2">
					{#each library.supporting as file (file.id)}
						<FileRow {file} />
					{/each}
				</ul>
			{/if}

			{#if !readOnly}
			<form
				novalidate
				method="POST"
				enctype="multipart/form-data"
				action="?/uploadSupporting"
				class="flex flex-col gap-4 border-t border-border pt-4"
				use:enhance={() => {
					supportingBusy = true;
					return async ({ update }) => {
						const outcome = await settle(() => update({ reset: false }));
						supportingBusy = false;
						if (!outcome.ok) {
							throw outcome.error;
						}
					};
				}}
			>
				<Field.Field data-invalid={supportingFieldError !== undefined}>
					<Field.FieldLabel for="supporting-file">
						Supporting document (optional)
					</Field.FieldLabel>
					<Input
						id="supporting-file"
						name="supporting"
						type="file"
						accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
						aria-invalid={supportingFieldError !== undefined}
					/>
					<Field.FieldDescription>
						PDF, JPG or PNG up to {formatBytes(library.maxSupportingBytes)}.
					</Field.FieldDescription>
					{#if supportingFieldError}
						<Field.FieldError>{supportingFieldError}</Field.FieldError>
					{/if}
				</Field.Field>
				<div>
					<Button
						type="submit"
						class="min-h-11"
						disabled={supportingBusy}
						aria-busy={supportingBusy}
					>
						{#if supportingBusy}
							<Spinner data-icon="inline-start" />
							Uploading supporting document…
						{:else}
							<HugeiconsIcon icon={Upload01Icon} data-icon="inline-start" aria-hidden="true" />
							Upload supporting document
						{/if}
					</Button>
				</div>
			</form>
			{/if}
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title class="text-base">Earlier résumé versions</Card.Title>
			<Card.Description>
				Replaced résumés stay available here so your history is preserved.
			</Card.Description>
		</Card.Header>
		<Card.Content>
			{#if library.previousResumes.length === 0}
				<p class="rounded-lg border border-dashed border-border px-3 py-3 text-sm text-muted-foreground">
					No earlier résumé versions yet. When you replace your résumé, the previous file
					stays here.
				</p>
			{:else}
				<ul class="flex flex-col gap-2">
					{#each library.previousResumes as file (file.id)}
						<FileRow {file} />
					{/each}
				</ul>
			{/if}
		</Card.Content>
	</Card.Root>
</div>
