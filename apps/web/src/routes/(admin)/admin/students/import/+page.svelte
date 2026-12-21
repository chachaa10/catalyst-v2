<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import EyeIcon from "@hugeicons/core-free-icons/EyeIcon";
	import FileCheckIcon from "@hugeicons/core-free-icons/FileCheckIcon";
	import ListChecksIcon from "@hugeicons/core-free-icons/ListChecksIcon";
	import Upload01Icon from "@hugeicons/core-free-icons/Upload01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import FlexibleTable from "#lib/components/app/flexible-table.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import type { RosterCheckRow } from "#lib/admin/roster-checks.ts";
	import {
		importRowKey,
		studentImportView,
	} from "#lib/admin/student-import-presentation.ts";
	import { settle } from "#lib/settle.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { form }: Props = $props();

	let busy = $state(false);

	const view = $derived(studentImportView(form));
</script>

<svelte:head>
	<title>Import students · Admin · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader title="Import students" description="Upload a CSV file to preview the rows. Save imports the valid rows.">
		<Button href="/admin/students" variant="outline" class="min-h-11">
			<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
			Back to students
		</Button>
	</PageHeader>

	{#if form?.error}
		<p
			class="flex items-start gap-2.5 rounded-xl border border-state-danger-ink/40 bg-state-danger-soft px-4 py-3 text-sm font-medium text-state-danger-ink"
			role="alert"
		>
			<HugeiconsIcon icon={AlertCircleIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<span>{form.error}</span>
		</p>
	{/if}

	<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6" aria-labelledby="upload-title">
		<div class="flex items-center gap-3">
			<span
				class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink"
				aria-hidden="true"
			>
				<HugeiconsIcon icon={Upload01Icon} class="size-4.5" />
			</span>
			<h2 id="upload-title" class="text-base font-semibold">Student CSV file</h2>
		</div>

		<p class="mt-4 rounded-lg bg-muted/60 px-3 py-2.5 text-sm break-all text-muted-foreground">
			The header must be: studentId, firstName, middleName, surname, extensionName, yearLevel, program, sectionCourse, email.
		</p>

		<form novalidate method="POST" enctype="multipart/form-data" class="mt-4 flex flex-col gap-4" use:enhance={() => { busy = true; return async ({ update }) => { const outcome = await settle(() => update()); busy = false; if (!outcome.ok) { throw outcome.error; } }; }}>
			<Field>
				<FieldLabel for="file">Student CSV file</FieldLabel>
				<Input id="file" name="file" type="file" accept=".csv,text/csv" required />
			</Field>

			<div class="flex flex-wrap gap-2 border-t border-border pt-4">
				<Button type="submit" formaction="?/preview" variant="outline" class="min-h-11 w-full sm:w-auto" disabled={busy} aria-busy={busy}>
					<HugeiconsIcon icon={EyeIcon} data-icon="inline-start" aria-hidden="true" />
					{busy ? "Previewing import…" : "Preview import"}
				</Button>
				<Button type="submit" formaction="?/save" class="min-h-11 w-full sm:w-auto" disabled={busy} aria-busy={busy}>
					<HugeiconsIcon icon={FileCheckIcon} data-icon="inline-start" aria-hidden="true" />
					{busy ? "Saving import…" : "Save import"}
				</Button>
			</div>
		</form>
	</section>

	{#if view}
		<section aria-labelledby="import-summary-title" class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6" aria-live="polite">
			<div class="flex items-center gap-3">
				<span
					class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink"
					aria-hidden="true"
				>
					<HugeiconsIcon icon={ListChecksIcon} class="size-4.5" />
				</span>
				<div class="min-w-0">
					<h2 id="import-summary-title" class="text-base font-semibold">{view.heading}</h2>
					<p class="text-sm text-muted-foreground">{view.summary}</p>
				</div>
			</div>

			<p class="mt-4 text-sm text-muted-foreground tabular-nums">
				{view.countsLabel}
			</p>

			{#if view.failedLines.length > 0}
				<ul class="mt-4 flex flex-col gap-1.5 rounded-lg border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2.5 text-sm text-state-danger-ink">
					{#each view.failedLines as failed (failed.line)}
						<li class="flex items-start gap-2">
							<HugeiconsIcon icon={AlertCircleIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
							<span>{failed.text}</span>
						</li>
					{/each}
				</ul>
			{/if}
		</section>

		{#snippet cell(row: RosterCheckRow, columnId: string)}
			{@const entry = view.cell(row, columnId)}
			{#if entry.kind === "numeric"}
				<span class="tabular-nums">{entry.text}</span>
			{:else if entry.kind === "primary"}
				<span class="font-medium tabular-nums">{entry.text}</span>
			{:else if entry.kind === "status"}
				<StatusBadge label={entry.label} />
			{:else if entry.kind === "text"}
				{entry.text}
			{/if}
		{/snippet}

		<FlexibleTable
			rows={view.rows}
			columns={view.columns}
			rowKey={importRowKey}
			{cell}
			label="Import preview"
			statusColumn="status"
		/>
	{/if}
</div>
