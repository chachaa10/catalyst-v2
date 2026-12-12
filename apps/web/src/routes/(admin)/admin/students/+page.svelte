<script lang="ts">
	import { enhance } from "$app/forms";
	import { CheckIcon } from "@lucide/svelte";
	import { Button } from "@ui-sdk/svelte/button";
	import { Checkbox, CheckboxIndicator } from "@ui-sdk/svelte/checkbox";
	import { Field, FieldLabel } from "@ui-sdk/svelte/field";
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#lib/components/ui/table/index.ts";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import Pager from "#lib/admin/components/pager.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatCount, formatStatus } from "#lib/admin/format.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();
</script>

<svelte:head>
	<title>Students · Admin · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Students"
		description={data.students.ok
			? `${formatCount(data.students.value.total, "student")} in the roster.`
			: "Student records."}
	>
		<Button>
			{#snippet render({ props })}
				<a {...props} href="/admin/students/import" class="inline-flex min-h-11 items-center rounded-md border border-border bg-background px-4 text-sm font-medium hover:bg-muted">
					Import students
				</a>
			{/snippet}
		</Button>
		<Button>
			{#snippet render({ props })}
				<a {...props} href="/admin/students/new" class="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90">
					New student
				</a>
			{/snippet}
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

	<FilterBar search={data.search} searchLabel="Search by name, student ID, email, program, or section" />

	{#if data.students.ok}
		{#if data.students.value.total === 0}
			<FeedbackState
				kind="empty"
				title="No students found"
				description={data.search ? "No student matches the search." : "Students will appear here after you add or import them."}
			/>
		{:else}
			<form method="POST" action="?/createAccounts" use:enhance class="flex flex-col gap-4">
				<div class="overflow-x-auto rounded-xl border border-border bg-card">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead><span class="sr-only">Select</span></TableHead>
								<TableHead>Student ID</TableHead>
								<TableHead>Name</TableHead>
								<TableHead>Email</TableHead>
								<TableHead>Program</TableHead>
								<TableHead>Section</TableHead>
								<TableHead>Year</TableHead>
								<TableHead>Account</TableHead>
								<TableHead>Placement</TableHead>
								<TableHead><span class="sr-only">Action</span></TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{#each data.students.value.rows as student (student.id)}
								<TableRow>
									<TableCell>
										<Field name={`select-${student.id}`}>
											<Checkbox
												name="profileId"
												value={student.id}
												disabled={student.accountState !== "none"}
												aria-label={`Select ${student.name}`}
											>
												<CheckboxIndicator><CheckIcon aria-hidden="true" /></CheckboxIndicator>
											</Checkbox>
											<FieldLabel class="sr-only">Select {student.name}</FieldLabel>
										</Field>
									</TableCell>
									<TableCell class="font-medium">{student.studentId}</TableCell>
									<TableCell>{student.name}</TableCell>
									<TableCell>{student.email || "Not set"}</TableCell>
									<TableCell>{student.programCode}</TableCell>
									<TableCell>{student.sectionCode}</TableCell>
									<TableCell>{student.yearLevel}</TableCell>
									<TableCell><StatusBadge label={formatStatus(student.accountState)} /></TableCell>
									<TableCell><StatusBadge label={formatStatus(student.placementState)} /></TableCell>
									<TableCell>
										<a class="text-sm underline underline-offset-4 hover:text-foreground" href={`/admin/students/${student.id}`}>
											Edit
										</a>
									</TableCell>
								</TableRow>
							{/each}
						</TableBody>
					</Table>
				</div>

				<div class="flex flex-wrap items-center gap-3">
					<Button
						type="submit"
						class="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
					>
						Create accounts for selected
					</Button>
					<p class="text-sm text-muted-foreground">Accounts are created for students who do not have one yet.</p>
				</div>
			</form>

			<Pager basePath="/admin/students" search={data.search} page={data.students.value.page} pageCount={data.students.value.pageCount} />
		{/if}
	{:else}
		<FeedbackState kind="error" title="Students did not load" description={data.students.message} href="/admin/students" actionLabel="Retry" />
	{/if}
</div>
