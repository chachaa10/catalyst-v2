<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#lib/components/ui/table/index.js";

	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { rosterChecks } from "#lib/admin/roster-checks.ts";
	import { formatCount, formatStatus } from "#lib/admin/format.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { form }: Props = $props();

	const checks = $derived(form?.rows ? rosterChecks(form.rows) : null);
</script>

<svelte:head>
	<title>Import students · Admin · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader title="Import students" description="Upload a CSV file to preview the rows. Save imports the valid rows.">
		<Button
			href="/admin/students"
			class="inline-flex min-h-11 items-center rounded-md border border-border bg-background px-4 text-sm font-medium hover:bg-muted"
		>
			Back to students
		</Button>
	</PageHeader>

	{#if form?.error}
		<p
			class="rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
			role="alert"
		>
			{form.error}
		</p>
	{/if}

	<section class="rounded-xl border border-border bg-card px-4 py-4 sm:px-5 sm:py-5">
		<p class="text-sm text-muted-foreground">
			The header must be: studentId, firstName, middleName, surname, extensionName, yearLevel, program, sectionCourse, email.
		</p>

		<form method="POST" enctype="multipart/form-data" class="mt-4 flex flex-col gap-4" use:enhance>
			<Field>
				<FieldLabel for="file">Student CSV file</FieldLabel>
				<Input id="file" name="file" type="file" accept=".csv,text/csv" required />
			</Field>

			<div class="flex flex-wrap gap-2">
				<Button
					type="submit"
					formaction="?/preview"
					class="inline-flex min-h-11 items-center rounded-md border border-border bg-background px-4 text-sm font-medium hover:bg-muted"
				>
					Preview import
				</Button>
				<Button
					type="submit"
					formaction="?/save"
					class="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
				>
					Save import
				</Button>
			</div>
		</form>
	</section>

	{#if checks}
		<section aria-labelledby="import-summary-title" class="rounded-xl border border-border bg-card px-4 py-4 sm:px-5 sm:py-5">
			<h2 id="import-summary-title" class="text-base font-semibold">{form?.saved ? "Import saved" : "Import preview"}</h2>
			<p class="mt-1 text-sm text-muted-foreground">{checks.summary}</p>
			<p class="mt-1 text-sm text-muted-foreground">
				{formatCount(checks.created, "created")} · {formatCount(checks.updated, "updated")} · {formatCount(checks.failed, "failed")} ·
				{formatCount(checks.valid, "valid")}
			</p>

			{#if checks.failedRows.length > 0}
				<ul class="mt-3 flex flex-col gap-1 text-sm text-state-danger-ink">
					{#each checks.failedRows as failed (failed.line)}
						<li>Line {failed.line} · {failed.studentId || "No student ID"}: {failed.reason}</li>
					{/each}
				</ul>
			{/if}
		</section>

		<div class="overflow-x-auto rounded-xl border border-border bg-card">
			<Table>
				<TableHeader>
					<TableRow>
						<TableHead>Line</TableHead>
						<TableHead>Student ID</TableHead>
						<TableHead>Status</TableHead>
						<TableHead>Errors</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{#each form?.rows ?? [] as row (row.line)}
						<TableRow>
							<TableCell>{row.line}</TableCell>
							<TableCell class="font-medium">{row.studentId || "Not set"}</TableCell>
							<TableCell><StatusBadge label={formatStatus(row.status)} /></TableCell>
							<TableCell>{row.errors.length > 0 ? row.errors.join("; ") : "No errors"}</TableCell>
						</TableRow>
					{/each}
				</TableBody>
			</Table>
		</div>
	{/if}
</div>
