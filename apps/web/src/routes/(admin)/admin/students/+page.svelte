<script lang="ts">
	import { enhance } from "$app/forms";
	import { resolve } from "$app/paths";
	import { Badge } from "#lib/components/ui/badge/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import PencilEdit02Icon from "@hugeicons/core-free-icons/PencilEdit02Icon";
	import Upload01Icon from "@hugeicons/core-free-icons/Upload01Icon";
	import UserAdd01Icon from "@hugeicons/core-free-icons/UserAdd01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import Pager from "#lib/admin/components/pager.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import FlexibleTable from "#lib/components/app/flexible-table.svelte";
	import { formatStatus, matchCount } from "#lib/admin/format.ts";
	import { settle } from "#lib/settle.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	let busy = $state(false);

	const initialsFor = (name: string) =>
		name
			.trim()
			.split(/\s+/u)
			.filter((part) => part !== "")
			.slice(0, 2)
			.map((part) => part.charAt(0).toUpperCase())
			.join("") || "?";

	type StudentRow = Extract<PageData["students"], { ok: true }>["value"]["rows"][number];

	const columns = [
		{ id: "studentId", label: "Student ID", value: (student: StudentRow) => student.studentId },
		{ id: "student", label: "Student", value: (student: StudentRow) => student.name },
		{ id: "program", label: "Program", value: (student: StudentRow) => student.programCode },
		{ id: "section", label: "Section", value: (student: StudentRow) => student.sectionCode },
		{ id: "year", label: "Year", align: "right", value: (student: StudentRow) => student.yearLevel },
		{ id: "account", label: "Account", value: (student: StudentRow) => formatStatus(student.accountState) },
		{ id: "placement", label: "Placement", value: (student: StudentRow) => formatStatus(student.placementState) },
		{ id: "action", label: "Action", sortable: false, fixed: true, value: (student: StudentRow) => student.name },
	] as const;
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
		search={data.search}
		searchLabel="Search by name, student ID, email, program, or section (optional)"
		searchPlaceholder="Search students…"
	/>

	{#if data.students.ok}
		{#if data.students.value.total === 0}
			<FeedbackState
				kind="empty"
				title="No students found"
				description={data.search ? "No student matches the search." : "Students will appear here after you add or import them."}
			/>
		{:else}
			{#snippet cell(student: StudentRow, columnId: string)}
				{#if columnId === "studentId"}
					<span class="font-medium tabular-nums">{student.studentId}</span>
				{:else if columnId === "student"}
					<a
						class="flex items-center gap-2 focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-safe:transition-colors"
						href={resolve("/(admin)/admin/students/[id]", { id: student.id })}
					>
						<span
							class="grid size-7 shrink-0 place-items-center rounded-full bg-secondary text-[11px] font-semibold text-secondary-foreground"
							aria-hidden="true"
						>
							{initialsFor(student.name)}
						</span>
						<span class="flex min-w-0 flex-col gap-[2px]">
							<span class="font-semibold text-foreground">{student.name}</span>
							<span class="text-xs text-muted-foreground">{student.email || "Not set"}</span>
						</span>
					</a>
				{:else if columnId === "program"}
					<Badge
						variant="secondary"
						style={`background-color: var(--program-${student.programCode.toLowerCase()}-soft, var(--muted)); color: var(--program-${student.programCode.toLowerCase()}-ink, var(--muted-foreground))`}
					>
						{student.programCode}
					</Badge>
				{:else if columnId === "section"}
					{student.sectionCode}
				{:else if columnId === "year"}
					<span class="tabular-nums">{student.yearLevel}</span>
				{:else if columnId === "account"}
					<StatusBadge label={formatStatus(student.accountState)} />
				{:else if columnId === "placement"}
					<StatusBadge label={formatStatus(student.placementState)} />
				{:else if columnId === "action"}
					<Button href={`/admin/students/${student.id}`} variant="ghost" size="sm" aria-label={`Edit ${student.name}`}>
						<HugeiconsIcon icon={PencilEdit02Icon} data-icon="inline-start" aria-hidden="true" />
						Edit
					</Button>
				{/if}
			{/snippet}

			<form novalidate method="POST" action="?/createAccounts" use:enhance={() => { busy = true; return async ({ update }) => { const outcome = await settle(() => update()); busy = false; if (!outcome.ok) { throw outcome.error; } }; }} class="flex flex-col gap-4">
				<FlexibleTable
					rows={data.students.value.rows}
					{columns}
					rowKey={(student: StudentRow) => student.id}
					{cell}
					label="Students"
					resultLabel={matchCount(data.students.value.total, "student")}
					manual
					statusColumn="account"
					selectionName="profileId"
					selectable={(student: StudentRow) => student.accountState === "none"}
				/>

				<div class="flex flex-wrap items-center gap-3">
					<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={busy} aria-busy={busy}>
						<HugeiconsIcon icon={UserAdd01Icon} data-icon="inline-start" aria-hidden="true" />
						{busy ? "Creating accounts for selected…" : "Create accounts for selected"}
					</Button>
					<p class="text-sm text-muted-foreground">Accounts are created for students who do not have one yet.</p>
				</div>
			</form>

			<Pager basePath="/admin/students" search={data.search} page={data.students.value.page} pageCount={data.students.value.pageCount} size={data.students.value.size} />
		{/if}
	{:else}
		<FeedbackState kind="error" title="Students did not load" description={data.students.message} href="/admin/students" actionLabel="Retry" />
	{/if}
</div>
