<script lang="ts">
	import ReviewHistory from "#lib/features/student/narrative/review-history.svelte";
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { enhance } from "$app/forms";
	import { resolve } from "$app/paths";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Label } from "#lib/components/ui/label/index.js";
	import PageHeader from "#lib/components/shared/page-header.svelte";
	import SupportingDocuments from "#lib/features/student/narrative/supporting-documents.svelte";
	import { formatStudentMinutes } from "#lib/features/student/format.ts";
	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();
	const loaded = $derived(await data.deferred);
	let pending = $state<"save" | "submit" | null>(null);
	const report = $derived(loaded.workspace);
</script>

<svelte:head><title>Narrative report · Student · Catalyst</title></svelte:head>

{#snippet links(file: { documentId: string; fileName: string })}
	{@const href = resolve(toAppPath(`/student/files/${encodeURIComponent(file.documentId)}`))}
	<p class="break-words text-sm font-medium">{file.fileName}</p>
	<div class="flex flex-wrap gap-2">
		<Button variant="outline" href={href + "?preview"} target="_blank" rel="noopener" data-sveltekit-reload>
			Preview PDF
		</Button>
		<Button variant="outline" {href} data-sveltekit-reload>Download PDF</Button>
	</div>
{/snippet}

<div class="flex flex-col gap-6">
	<PageHeader
		title="Narrative report"
		description="Prepare your report outside Catalyst. Save a private PDF draft and submit it when your official hours reach the target."
	/>
	{#if loaded.error}<p role="alert" class="text-sm text-destructive">{loaded.error}</p>{/if}
	{#if form?.message}<p role="status" class="text-sm font-medium">{form.message}</p>{/if}
	{#if report}
		<ReviewHistory review={report.review} />
		<section class="space-y-4 rounded-xl border bg-card p-5" aria-labelledby="narrative-draft">
			<h2 id="narrative-draft" class="text-lg font-semibold">
				{report.editable
					? report.review.precheckedAt
						? "Optional final PDF"
						: "Your draft"
					: "Submitted Narrative"}
			</h2>
			<p class="text-sm text-muted-foreground">
				{formatStudentMinutes(report.hours.recordedMinutes)} officially credited · Target {formatStudentMinutes(
					report.hours.targetMinutes,
				)}
			</p>
			{#if report.editable}
				{#if !report.gate.open}<p class="text-sm">{report.gate.reason}</p>{/if}
				{#if report.draft}
					{@render links(report.draft)}
					{#if report.gate.open}
						<form
							method="POST"
							action="?/submit"
							use:enhance={() => {
								pending = "submit";
								return async ({ update }) => {
									pending = null;
									await update();
								};
							}}
						>
							<input type="hidden" name="documentId" value={report.draft.documentId} />
							<p class="mb-3 text-sm text-muted-foreground">
								Your Adviser will receive this version. You cannot replace it while it is under review.
							</p>
							<Button type="submit" disabled={pending !== null} aria-busy={pending === "submit"}>
								{pending === "submit" ? "Submitting…" : "Submit Narrative"}
							</Button>
						</form>
					{/if}
				{/if}
				<form
					class="space-y-3"
					method="POST"
					action="?/save"
					enctype="multipart/form-data"
					use:enhance={() => {
						pending = "save";
						return async ({ update }) => {
							pending = null;
							await update();
						};
					}}
				>
					<Label for="narrative-file">Narrative PDF</Label>
					<Input
						id="narrative-file"
						name="file"
						type="file"
						accept="application/pdf"
						required
						aria-describedby="narrative-limit"
					/>
					{#if form?.fieldErrors?.["file"]}<p class="text-destructive">{form.fieldErrors["file"]}</p>{/if}
					<p id="narrative-limit" class="text-sm text-muted-foreground">
						Maximum {report.limitMb} MB. Only you can see the draft.
					</p>
					<Button
						type="submit"
						variant={report.draft ? "outline" : "default"}
						disabled={pending !== null}
						aria-busy={pending === "save"}
					>
						{pending === "save" ? "Saving…" : report.draft ? "Replace draft" : "Save draft"}
					</Button>
				</form>
			{/if}
			{#if form?.error}<p role="alert" class="text-sm text-destructive">{form.error}</p>{/if}
			{#each report.submitted as file (file.documentId)}
				<div class="space-y-2 border-t pt-4">
					<h3 class="text-sm font-semibold">Submitted version {file.revision}</h3>
					{@render links(file)}
				</div>
			{/each}
		</section>
	{/if}
	<section class="space-y-3 rounded-xl border bg-card p-5" aria-labelledby="assembly">
		<h2 class="text-lg font-semibold" id="assembly">BSIS assembly checklist</h2>
		<ul class="list-disc space-y-2 pl-5 text-sm leading-6">
			<li>
				Start with a cover, contents, company background, mission, vision, core values (optional) and assigned
				department chart.
			</li>
			<li>Include all Weekly Accomplishment Reports (WARs), learning, conclusion and acknowledgment.</li>
			<li>
				Append printed originals of your resume, Apprentice Ledger, Statement of Co-Responsibility and
				Performance Evaluation Form, plus a complete MOA copy.
			</li>
			<li>
				Scan the acceptance form, Certificate of Completion, company ID and each monthly Daily Time Record
				(DTR). Use company-issued or externally prepared DTRs signed by the company. Company ID and DTR belong
				only in the compilation.
			</li>
			<li>Include any photographs, three to four per page.</li>
		</ul>
		{#if !report?.review.recordedAt}
			<p class="text-sm text-muted-foreground">
				Bring the final softbound report to your Adviser. The PDF does not replace physical delivery or
				individual document approvals.
			</p>
		{/if}
	</section>
	{#if loaded.placementSlug && report}
		<SupportingDocuments
			archiveMb={report.archiveMb}
			placementSlug={loaded.placementSlug}
			documents={loaded.supportingDocuments}
		/>
	{/if}
</div>
