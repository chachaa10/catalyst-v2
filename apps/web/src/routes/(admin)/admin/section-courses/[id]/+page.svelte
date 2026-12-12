<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";

	import ConfirmAction from "#lib/admin/components/confirm-action.svelte";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatCount } from "#lib/admin/format.ts";
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#lib/components/ui/table/index.js";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const sectionId = $derived(data.sectionCourse.ok ? data.sectionCourse.value.sectionId : "");

	let selectedAdviserId = $state(data.sectionCourse.ok ? data.sectionCourse.value.adviserId : "");

	const submitClass =
		"inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90";
</script>

<svelte:head>
	<title>{data.sectionCourse.ok ? `${data.sectionCourse.value.sectionCode} · ${data.sectionCourse.value.courseCode}` : "Section course"} · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title={data.sectionCourse.ok ? data.sectionCourse.value.sectionCode : "Section course"}
		description={data.sectionCourse.ok
			? `${data.sectionCourse.value.courseName} (${data.sectionCourse.value.courseCode}) · ${data.sectionCourse.value.programCode} · ${data.sectionCourse.value.termCode}.`
			: "Section course details did not load."}
	>
		<Button href="/admin/section-courses" variant="outline">All section courses</Button>
		{#if data.sectionCourse.ok}
			<Button href={`/admin/sections/${sectionId}`} variant="outline">Section</Button>
		{/if}
	</PageHeader>

	{#if form?.error}
		<p
			class="rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
			role="alert"
		>
			{form.error}
		</p>
	{/if}

	{#if data.sectionCourse.ok}
		{@const course = data.sectionCourse.value}
		<section class="rounded-xl border border-border bg-card px-4 py-4" aria-label="Section course summary">
			<div class="flex flex-wrap items-center gap-3">
				<StatusBadge label={course.archived ? "Archived" : "Active"} tone={course.archived ? "neutral" : "success"} />
				<span class="text-sm text-muted-foreground">Adviser {course.adviserName}</span>
				<span class="text-sm text-muted-foreground">{formatCount(course.studentCount, "student")}</span>
			</div>
		</section>

		<section class="rounded-xl border border-border bg-card p-5" aria-labelledby="reassign-title">
			<h2 id="reassign-title" class="text-base font-semibold">Reassign adviser</h2>
			<form method="POST" action="?/reassign" use:enhance class="mt-4 flex flex-col gap-4">
				<Field>
					<FieldLabel for="adviserId">Adviser</FieldLabel>
					<Select.Root type="single" name="adviserId" bind:value={selectedAdviserId}>
						<Select.Trigger id="adviserId">
							<Select.Value />
						</Select.Trigger>
						<Select.Content>
							{#each data.adviserOptions as option (option.value)}
								<Select.Item value={option.value}>{option.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				</Field>

				<Field>
					<FieldLabel for="reason">Reason</FieldLabel>
					<Textarea id="reason" name="reason" rows={2} placeholder="Optional reason for the audit log" />
				</Field>

				<div>
					<Button type="submit" class={submitClass}>Reassign adviser</Button>
				</div>
			</form>
		</section>

		<section class="rounded-xl border border-border bg-card p-5" aria-labelledby="course-students-title">
			<h2 id="course-students-title" class="text-base font-semibold">Students</h2>
			{#if course.students.length === 0}
				<p class="mt-2 text-sm text-muted-foreground">No students are enrolled in this section.</p>
			{:else}
				<div class="mt-4 overflow-x-auto rounded-xl border border-border bg-card">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Name</TableHead>
								<TableHead>Student ID</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{#each course.students as student (student.studentId || student.name)}
								<TableRow>
									<TableCell class="font-medium">{student.name}</TableCell>
									<TableCell>{student.studentId || "Not set"}</TableCell>
								</TableRow>
							{/each}
						</TableBody>
					</Table>
				</div>
			{/if}
		</section>

		<section class="rounded-xl border border-border bg-card p-5" aria-labelledby="archive-course-title">
			<h2 id="archive-course-title" class="text-base font-semibold">Archive</h2>
			<p class="mt-1 text-sm text-muted-foreground">
				Archiving hides the section course from active lists. You can restore it later.
			</p>
			<div class="mt-4">
				{#if course.archived}
					<ConfirmAction
						action="?/restore"
						label="Restore section course"
						title="Restore this section course?"
						description="The section course will return to active lists."
						submitLabel="Restore section course"
						reasonLabel="Reason"
					/>
				{:else}
					<ConfirmAction
						action="?/archive"
						label="Archive section course"
						title="Archive this section course?"
						description="The section course will be hidden from active lists."
						submitLabel="Archive section course"
						reasonLabel="Reason"
						reasonRequired={true}
						variant="destructive"
					/>
				{/if}
			</div>
		</section>
	{:else}
		<FeedbackState kind="error" title="Section course did not load" description={data.sectionCourse.message} href="/admin/section-courses" actionLabel="All section courses" />
	{/if}
</div>
