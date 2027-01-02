<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import FormField from "#lib/components/shared/form-field.svelte";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Label } from "#lib/components/ui/label/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import Download01Icon from "@hugeicons/core-free-icons/Download01Icon";
	import EyeIcon from "@hugeicons/core-free-icons/EyeIcon";
	import FileCheckIcon from "@hugeicons/core-free-icons/FileCheckIcon";
	import ListChecksIcon from "@hugeicons/core-free-icons/ListChecksIcon";
	import Upload01Icon from "@hugeicons/core-free-icons/Upload01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import PageHeader from "#lib/features/admin/components/admin-page-header.svelte";
	import DataTable from "#lib/components/shared/data-table.svelte";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import type { StudentImportRow } from "#lib/features/users/student-import-presentation.ts";
	import {
		importRowKey,
		studentImportView,
	} from "#lib/features/users/student-import-presentation.ts";
	import { settle } from "#lib/settle.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const loaded = $derived(await data.deferred);

	let busy = $state(false);
	let confirmedSections = $state(false);
	let selectedTermCode = $state("");

	const view = $derived(studentImportView(form));

	const canSave = $derived(
		view !== null &&
			view.gateReason === null &&
			(view.newSections.length === 0 || confirmedSections)
	);

	const termItems = $derived(
		(loaded.terms ?? []).map((term) => ({ value: term.code, label: term.label }))
	);

	const activationItems = [
		{ value: "immediate", label: "Send activation now" },
		{ value: "deferred", label: "Send activation later" },
	];

	const pending = () => {
		busy = true;

		return async ({
			update,
		}: {
			update: (options?: { reset?: boolean }) => Promise<void>;
		}) => {
			const outcome = await settle(() => update({ reset: false }));
			confirmedSections = false;
			busy = false;

			if (!outcome.ok) {
				throw outcome.error;
			}
		};
	};
</script>

<svelte:head>
	<title>Import students · Admin · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Import students"
		description="Choose an academic term, upload a CSV or XLSX file, preview every row, then confirm the batch."
	>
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
			<h2 id="upload-title" class="text-base font-semibold">Student import file</h2>
		</div>

		<p class="mt-4 rounded-lg bg-muted/60 px-3 py-2.5 text-sm break-all text-muted-foreground">
			The header must be: studentId, firstName, middleName, surname, extensionName, yearLevel, program, sectionCourse, email. An optional status column accepts Enrolled, Inactive, Graduated or Withdrawn. For Graduated rows, add graduationDate after status and enter the official date as YYYY-MM-DD.
		</p>

		<div class="mt-3 flex flex-wrap gap-2">
			<Button href="/admin/students/import/template?format=csv" variant="outline" size="sm" data-sveltekit-reload>
				<HugeiconsIcon icon={Download01Icon} data-icon="inline-start" aria-hidden="true" />
				Download CSV template
			</Button>
			<Button href="/admin/students/import/template?format=xlsx" variant="outline" size="sm" data-sveltekit-reload>
				<HugeiconsIcon icon={Download01Icon} data-icon="inline-start" aria-hidden="true" />
				Download XLSX template
			</Button>
		</div>

		<form novalidate method="POST" enctype="multipart/form-data" class="mt-4 flex flex-col gap-4" use:enhance={pending}>
			<FormField id="termCode" label="Academic term">
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Select.Root
						type="single"
						name="termCode"
						bind:value={selectedTermCode}
						items={termItems}
					>
						<Select.Trigger
							{id}
							aria-label="Academic term"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						>
							<Select.Value placeholder="Choose an academic term" />
						</Select.Trigger>
						<Select.Content>
							{#each termItems as term (term.value)}
								<Select.Item value={term.value}>{term.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				{/snippet}
			</FormField>

			<FormField id="file" label="Student CSV or XLSX file">
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Input
						{id}
						name="file"
						type="file"
						accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
						required
						aria-invalid={ariaInvalid}
						aria-describedby={describedBy}
					/>
				{/snippet}
			</FormField>

			<FormField id="activationMode" label="Activation sending">
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Select.Root type="single" name="activationMode" value="immediate" items={activationItems}>
						<Select.Trigger
							{id}
							aria-label="Activation sending"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						>
							<Select.Value placeholder="Choose when to send activation" />
						</Select.Trigger>
						<Select.Content>
							{#each activationItems as item (item.value)}
								<Select.Item value={item.value}>{item.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				{/snippet}
			</FormField>

			{#if form?.previewDigest}
				<input type="hidden" name="previewDigest" value={form.previewDigest} />
			{/if}

			{#if view?.requiresSectionConfirmation}
				<div class="flex items-start gap-2.5 rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-sm">
					<Checkbox
						id="confirmSections"
						name="confirmSections"
						value="true"
						bind:checked={confirmedSections}
						aria-label={`Confirm creation of new sections: ${view.newSections.join(", ")}`}
					/>
					<Label for="confirmSections" class="items-start font-normal">
						Confirm creation of new sections:
						<strong>{view.newSections.join(", ")}</strong>.
						Sections are created only when the batch is confirmed.
					</Label>
				</div>
			{/if}

			<div class="flex flex-wrap gap-2 border-t border-border pt-4">
				<Button type="submit" formaction="?/preview" variant="outline" class="min-h-11 w-full sm:w-auto" disabled={busy} aria-busy={busy}>
					<HugeiconsIcon icon={EyeIcon} data-icon="inline-start" aria-hidden="true" />
					{busy ? "Previewing import…" : "Preview import"}
				</Button>
				<Button type="submit" formaction="?/save" class="min-h-11 w-full sm:w-auto" disabled={busy || !canSave} aria-busy={busy}>
					<HugeiconsIcon icon={FileCheckIcon} data-icon="inline-start" aria-hidden="true" />
					{busy ? "Confirming import…" : "Confirm and save import"}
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

		{#snippet cell(row: StudentImportRow, columnId: string)}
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

		<DataTable
			rows={view.rows}
			columns={view.columns}
			rowKey={importRowKey}
			{cell}
			label="Import preview"
			statusColumn="classification"
		/>
	{/if}
</div>
