<script lang="ts">
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import * as NativeSelect from "#lib/components/ui/native-select/index.js";
	import { enhance } from "$app/forms";
	import { resolve } from "$app/paths";
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { Badge } from "#lib/components/ui/badge/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import PencilEdit02Icon from "@hugeicons/core-free-icons/PencilEdit02Icon";
	import Upload01Icon from "@hugeicons/core-free-icons/Upload01Icon";
	import UserAdd01Icon from "@hugeicons/core-free-icons/UserAdd01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import FilterBar from "#lib/components/shared/filter-bar.svelte";
	import PageHeader from "#lib/features/admin/components/admin-page-header.svelte";
	import Pager from "#lib/components/shared/pager.svelte";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import DataTable from "#lib/components/shared/data-table.svelte";
	import {
		rosterListView,
		studentRosterCell,
		studentRowKey,
		studentSelectable,
	} from "#lib/features/users/roster-presentation.ts";
	import type { StudentRow } from "#lib/features/users/roster-presentation.ts";
	import { settle } from "#lib/settle.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const loaded = $derived(await data.deferred);

	let verifying = $state(false);
	let busy = $state(false);

	const view = $derived(rosterListView({ ...data, ...loaded }));
</script>

<svelte:head>
	<title>Students · Admin · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-4">
	<PageHeader
		title="Students"
		description="Student records. Open a student to edit details or create an account."
	>
		<Button href="/admin/students/import" variant="outline" class="min-h-11">
			<HugeiconsIcon icon={Upload01Icon} data-icon="inline-start" aria-hidden="true" />
			Import students
		</Button>
		<Button href="/admin/students/new" class="min-h-11">
			<HugeiconsIcon icon={UserAdd01Icon} data-icon="inline-start" aria-hidden="true" />
			New student
		</Button>
	</PageHeader>
	{#if loaded.missing === null}
		<p role="alert">The list of graduates missing official dates could not load.</p>
	{:else if loaded.missing.length}
		<form
			method="POST"
			action="?/verifyDate"
			class="grid gap-3 rounded-xl border p-4"
			use:enhance={() => {
				verifying = true;
				return async ({ update }) => {
					verifying = false;
					await update();
				};
			}}
		>
			<h2 class="font-semibold">Graduates missing official dates</h2>
			<p>
				Check the official record. Access ends six months after graduation. This list shows up to 100
				enrollments at a time.
			</p>
			<FieldLabel for="enrollment">Graduate and term</FieldLabel>
			<NativeSelect.Root id="enrollment" name="enrollment" required>
				{#each loaded.missing as row (row.slug)}<NativeSelect.Option value={row.slug}>
						{row.student.name} · {row.student.email} · {row.term.name}
					</NativeSelect.Option>{/each}
			</NativeSelect.Root>
			<FieldLabel for="official-date">Official graduation date</FieldLabel>
			<Input type="date" id="official-date" name="date" required />
			<FieldLabel>
				<Checkbox name="verified" value="yes" required />I verified the date against the official record.
			</FieldLabel>
			<Button type="submit" disabled={verifying} aria-busy={verifying}>
				{verifying ? "Recording…" : "Record verified date"}
			</Button>
		</form>
	{/if}

	{#if form?.error}
		<p
			class="flex items-start gap-2.5 rounded-xl border border-state-danger-ink/40 bg-state-danger-soft px-4 py-3 text-sm font-medium text-state-danger-ink"
			role="alert"
		>
			<HugeiconsIcon icon={AlertCircleIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<span>{form.error}</span>
		</p>
	{/if}

	<FilterBar
		search={view.search}
		searchLabel="Search by name, student ID, email, program, or section (optional)"
		searchPlaceholder="Search students…"
	/>

	{#if view.ok}
		{#if view.total === 0}
			<FeedbackState kind="empty" title="No students found" description={view.emptyDescription} />
		{:else}
			{#snippet cell(student: StudentRow, columnId: string)}
				{@const entry = studentRosterCell(student, columnId)}
				{#if entry.kind === "studentId"}
					<span class="font-medium tabular-nums">{entry.text}</span>
				{:else if entry.kind === "student"}
					<a
						class="flex items-center gap-2 focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-safe:transition-colors"
						href={resolve(toAppPath(entry.href))}
					>
						<span
							class="grid size-7 shrink-0 place-items-center rounded-full bg-secondary text-[11px] font-semibold text-secondary-foreground"
							aria-hidden="true"
						>
							{entry.initials}
						</span>
						<span class="flex min-w-0 flex-col gap-[2px]">
							<span class="font-semibold text-foreground">{entry.name}</span>
							<span class="text-xs text-muted-foreground">{entry.emailLabel}</span>
						</span>
					</a>
				{:else if entry.kind === "program"}
					<Badge variant="secondary" style={entry.style}>
						{entry.label}
					</Badge>
				{:else if entry.kind === "text"}
					{entry.text}
				{:else if entry.kind === "numeric"}
					<span class="tabular-nums">{entry.text}</span>
				{:else if entry.kind === "status"}
					<StatusBadge label={entry.label} />
				{:else if entry.kind === "action"}
					<Button href={entry.href} variant="ghost" size="sm" aria-label={entry.ariaLabel}>
						<HugeiconsIcon icon={PencilEdit02Icon} data-icon="inline-start" aria-hidden="true" />
						{entry.label}
					</Button>
				{/if}
			{/snippet}

			<form
				novalidate
				method="POST"
				action="?/createAccounts"
				use:enhance={() => {
					busy = true;
					return async ({ update }) => {
						const outcome = await settle(() => update());
						busy = false;
						if (!outcome.ok) {
							throw outcome.error;
						}
					};
				}}
				class="flex flex-col gap-4"
			>
				<DataTable
					rows={view.rows}
					columns={view.columns}
					rowKey={studentRowKey}
					{cell}
					label="Students"
					resultLabel={view.resultLabel}
					manual
					statusColumn="account"
					selectionName="profileId"
					selectable={studentSelectable}
				/>

				<Field class="max-w-sm">
					<FieldLabel for="releaseAt">Release after, Philippine time (optional)</FieldLabel>
					<Input id="releaseAt" name="releaseAt" type="datetime-local" />
					<p class="text-sm text-muted-foreground">
						Leave blank to send now. Run daily jobs after the selected time to release queued mail.
					</p>
				</Field>
				<div class="flex flex-wrap items-center gap-3">
					<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={busy} aria-busy={busy}>
						<HugeiconsIcon icon={UserAdd01Icon} data-icon="inline-start" aria-hidden="true" />
						{busy ? "Creating accounts for selected…" : "Create accounts for selected"}
					</Button>
					<p class="text-sm text-muted-foreground">
						Accounts are created for students who do not have one yet.
					</p>
				</div>
			</form>

			<Pager
				basePath="/admin/students"
				search={view.search}
				page={view.page}
				pageCount={view.pageCount}
				size={view.size}
			/>
		{/if}
	{:else}
		<FeedbackState
			kind="error"
			title="Students did not load"
			description={view.errorMessage}
			href="/admin/students"
			actionLabel="Retry"
		/>
	{/if}
</div>
