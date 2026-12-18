<script lang="ts">
	import { enhance } from "$app/forms";
	import { resolve } from "$app/paths";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArchiveIcon from "@hugeicons/core-free-icons/ArchiveIcon";
	import BookOpen01Icon from "@hugeicons/core-free-icons/BookOpen01Icon";
	import PencilLineIcon from "@hugeicons/core-free-icons/PencilLineIcon";
	import SaveIcon from "@hugeicons/core-free-icons/SaveIcon";
	import UsersRoundIcon from "@hugeicons/core-free-icons/UsersRoundIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import ConfirmAction from "#lib/admin/components/confirm-action.svelte";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import FlexibleTable from "#lib/components/app/flexible-table.svelte";
	import { settle } from "#lib/settle.ts";
	import { formatCount } from "#lib/admin/format.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();
	let busy = $state(false);

	type SectionCourseRow = Extract<PageData["section"], { ok: true }>["value"]["courses"][number];

	type SectionStudentRow = Extract<PageData["section"], { ok: true }>["value"]["students"][number];

	const courseColumns = [
		{ id: "course", label: "Course", value: (course: SectionCourseRow) => `${course.courseName} (${course.courseCode})` },
		{ id: "adviser", label: "Adviser", value: (course: SectionCourseRow) => course.adviserName },
		{ id: "status", label: "Status", value: (course: SectionCourseRow) => (course.archived ? "Archived" : "Active") },
		{ id: "students", label: "Students", align: "right", value: (course: SectionCourseRow) => course.studentCount },
	] as const;

	const studentColumns = [
		{ id: "name", label: "Name", value: (student: SectionStudentRow) => student.name },
		{ id: "studentId", label: "Student ID", value: (student: SectionStudentRow) => student.studentId || "Not set" },
	] as const;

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
		<Button variant="outline" href="/admin/sections" class="min-h-11">All sections</Button>
		<Button href="/admin/section-courses/new" class="min-h-11">
			<HugeiconsIcon icon={Add01Icon} data-icon="inline-start" aria-hidden="true" />
			New section course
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

	{#if data.section.ok}
		{@const section = data.section.value}
		<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6" aria-label="Section summary">
			<div class="flex flex-wrap items-center gap-3">
				<StatusBadge label={section.archived ? "Archived" : "Active"} tone={section.archived ? "neutral" : "success"} />
			</div>
			<ul class="mt-4 grid gap-3 sm:grid-cols-2">
				<li class="flex min-w-0 items-center gap-2.5 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
					<span class="grid size-8 shrink-0 place-items-center rounded-md bg-state-info-soft text-state-info-ink" aria-hidden="true">
						<HugeiconsIcon icon={BookOpen01Icon} class="size-4" />
					</span>
					<span class="truncate text-sm font-medium tabular-nums">{formatCount(section.courseCount, "course")}</span>
				</li>
				<li class="flex min-w-0 items-center gap-2.5 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
					<span class="grid size-8 shrink-0 place-items-center rounded-md bg-state-info-soft text-state-info-ink" aria-hidden="true">
						<HugeiconsIcon icon={UsersRoundIcon} class="size-4" />
					</span>
					<span class="truncate text-sm font-medium tabular-nums">{formatCount(section.studentCount, "student")}</span>
				</li>
			</ul>
		</section>

		<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6" aria-labelledby="edit-section-title">
			<div class="flex items-center gap-3">
				<span class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink" aria-hidden="true">
					<HugeiconsIcon icon={PencilLineIcon} class="size-4.5" />
				</span>
				<h2 id="edit-section-title" class="text-base font-semibold">Edit section</h2>
			</div>
			<form
				novalidate
				method="POST"
				action="?/update"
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
				class="mt-5 flex max-w-xl flex-col gap-4"
			>
				<Field>
					<FieldLabel for="code">Section code</FieldLabel>
					<Input id="code" name="code" type="text" required value={section.code} />
				</Field>

				<div class="border-t border-border pt-4">
					<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={busy} aria-busy={busy}>
						<HugeiconsIcon icon={SaveIcon} data-icon="inline-start" aria-hidden="true" />
						{busy ? "Saving section…" : "Save section"}
					</Button>
				</div>
			</form>
		</section>

		<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6" aria-labelledby="section-courses-title">
			<div class="flex items-center gap-3">
				<span class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink" aria-hidden="true">
					<HugeiconsIcon icon={BookOpen01Icon} class="size-4.5" />
				</span>
				<h2 id="section-courses-title" class="text-base font-semibold">Courses</h2>
			</div>
			{#if section.courses.length === 0}
				<FeedbackState kind="empty" title="No courses yet" description="Create a section course to assign an adviser." />
			{:else}
				<div class="mt-4">
					<FlexibleTable
						rows={section.courses}
						columns={courseColumns}
						rowKey={(course: SectionCourseRow) => course.id}
						{cell}
						label="Section courses"
						statusColumn="status"
					/>

					{#snippet cell(course: SectionCourseRow, columnId: string)}
						{#if columnId === "course"}
							<a
								class="font-semibold text-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-safe:transition-colors"
								href={resolve("/(admin)/admin/section-courses/[id]", { id: course.id })}
							>
								{course.courseName} ({course.courseCode})
							</a>
						{:else if columnId === "adviser"}
							{course.adviserName}
						{:else if columnId === "status"}
							<StatusBadge label={course.archived ? "Archived" : "Active"} tone={course.archived ? "neutral" : "success"} />
						{:else if columnId === "students"}
							<span class="tabular-nums">{formatCount(course.studentCount, "student")}</span>
						{/if}
					{/snippet}
				</div>
			{/if}
		</section>

		<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6" aria-labelledby="section-students-title">
			<div class="flex items-center gap-3">
				<span class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink" aria-hidden="true">
					<HugeiconsIcon icon={UsersRoundIcon} class="size-4.5" />
				</span>
				<h2 id="section-students-title" class="text-base font-semibold">Students</h2>
			</div>
			{#if section.students.length === 0}
				<FeedbackState kind="empty" title="No students enrolled" description="No students are enrolled in this section." />
			{:else}
				<div class="mt-4">
					<FlexibleTable
						rows={section.students}
						columns={studentColumns}
						rowKey={(student: SectionStudentRow) => student.studentId || student.name}
						cell={studentCell}
						label="Section students"
					/>

					{#snippet studentCell(student: SectionStudentRow, columnId: string)}
						{#if columnId === "name"}
							<span class="font-medium">{student.name}</span>
						{:else if columnId === "studentId"}
							<span class="tabular-nums">{student.studentId || "Not set"}</span>
						{/if}
					{/snippet}
				</div>
			{/if}
		</section>

		<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6" aria-labelledby="archive-section-title">
			<div class="flex items-center gap-3">
				<span class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-warning-soft text-state-warning-ink" aria-hidden="true">
					<HugeiconsIcon icon={ArchiveIcon} class="size-4.5" />
				</span>
				<h2 id="archive-section-title" class="text-base font-semibold">Archive</h2>
			</div>
			<p class="mt-2 text-sm text-muted-foreground">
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
