<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "@ui-sdk/svelte/button";
	import { Field, FieldLabel } from "@ui-sdk/svelte/field";
	import { Input } from "@ui-sdk/svelte/input";

	import ConfirmAction from "#lib/admin/components/confirm-action.svelte";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatCount } from "#lib/admin/format.ts";
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#lib/components/ui/table/index.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const submitClass =
		"inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90";

	const sectionCode = $derived(data.section.ok ? data.section.value.code : "Section");

	const sectionDescription = $derived(
		data.section.ok
			? `${data.section.value.programName} (${data.section.value.programCode}) · ${data.section.value.termCode}.`
			: "Section details did not load.",
	);
</script>

<svelte:head>
	<title>{sectionCode} · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader title={sectionCode} description={sectionDescription}>
		<Button>
			{#snippet render({ props })}
				<a {...props} href="/admin/sections">All sections</a>
			{/snippet}
		</Button>
		<Button>
			{#snippet render({ props })}
				<a {...props} href="/admin/section-courses/new">New section course</a>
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

	{#if data.section.ok}
		{@const section = data.section.value}
		<section class="rounded-xl border border-border bg-card px-4 py-4" aria-label="Section summary">
			<div class="flex flex-wrap items-center gap-3">
				<StatusBadge label={section.archived ? "Archived" : "Active"} tone={section.archived ? "neutral" : "success"} />
				<span class="text-sm text-muted-foreground">{formatCount(section.courseCount, "course")}</span>
				<span class="text-sm text-muted-foreground">{formatCount(section.studentCount, "student")}</span>
			</div>
		</section>

		<section class="rounded-xl border border-border bg-card p-5" aria-labelledby="edit-section-title">
			<h2 id="edit-section-title" class="text-base font-semibold">Edit section</h2>
			<form method="POST" action="?/update" use:enhance class="mt-4 flex flex-col gap-4">
				<Field name="code">
					<FieldLabel>Section code</FieldLabel>
					<Input name="code" type="text" required value={section.code} />
				</Field>

				<div>
					<Button type="submit" class={submitClass}>Save section</Button>
				</div>
			</form>
		</section>

		<section class="rounded-xl border border-border bg-card p-5" aria-labelledby="section-courses-title">
			<h2 id="section-courses-title" class="text-base font-semibold">Courses</h2>
			{#if section.courses.length === 0}
				<p class="mt-2 text-sm text-muted-foreground">No courses yet. Create a section course to assign an adviser.</p>
			{:else}
				<div class="mt-4 overflow-x-auto rounded-xl border border-border bg-card">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Course</TableHead>
								<TableHead>Adviser</TableHead>
								<TableHead>Status</TableHead>
								<TableHead>Students</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{#each section.courses as course (course.id)}
								<TableRow>
									<TableCell class="font-medium">
										<a class="underline decoration-transparent underline-offset-4 hover:decoration-current" href={`/admin/section-courses/${course.id}`}>
											{course.courseName} ({course.courseCode})
										</a>
									</TableCell>
									<TableCell>{course.adviserName}</TableCell>
									<TableCell>
										<StatusBadge label={course.archived ? "Archived" : "Active"} tone={course.archived ? "neutral" : "success"} />
									</TableCell>
									<TableCell>{formatCount(course.studentCount, "student")}</TableCell>
								</TableRow>
							{/each}
						</TableBody>
					</Table>
				</div>
			{/if}
		</section>

		<section class="rounded-xl border border-border bg-card p-5" aria-labelledby="section-students-title">
			<h2 id="section-students-title" class="text-base font-semibold">Students</h2>
			{#if section.students.length === 0}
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
							{#each section.students as student (student.studentId || student.name)}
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

		<section class="rounded-xl border border-border bg-card p-5" aria-labelledby="archive-section-title">
			<h2 id="archive-section-title" class="text-base font-semibold">Archive</h2>
			<p class="mt-1 text-sm text-muted-foreground">
				Archiving hides the section from active lists. You can restore it later.
			</p>
			<div class="mt-4">
				{#if section.archived}
					<ConfirmAction
						action="?/restore"
						label="Restore section"
						title="Restore this section?"
						description="The section will return to active lists."
						submitLabel="Restore section"
						reasonLabel="Reason"
					/>
				{:else}
					<ConfirmAction
						action="?/archive"
						label="Archive section"
						title="Archive this section?"
						description="The section will be hidden from active lists."
						submitLabel="Archive section"
						reasonLabel="Reason"
						reasonRequired={true}
						variant="destructive"
					/>
				{/if}
			</div>
		</section>
	{:else}
		<FeedbackState kind="error" title="Section did not load" description={data.section.message} href="/admin/sections" actionLabel="All sections" />
	{/if}
</div>
