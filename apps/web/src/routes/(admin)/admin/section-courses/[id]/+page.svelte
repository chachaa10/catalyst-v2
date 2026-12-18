<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArchiveIcon from "@hugeicons/core-free-icons/ArchiveIcon";
	import RefreshCwIcon from "@hugeicons/core-free-icons/RefreshCwIcon";
	import UserCogIcon from "@hugeicons/core-free-icons/UserCogIcon";
	import UserRoundIcon from "@hugeicons/core-free-icons/UserRoundIcon";
	import UsersRoundIcon from "@hugeicons/core-free-icons/UsersRoundIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { untrack } from "svelte";

	import ConfirmAction from "#lib/admin/components/confirm-action.svelte";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import FlexibleTable from "#lib/components/app/flexible-table.svelte";
	import { formatCount } from "#lib/admin/format.ts";
	import { settle } from "#lib/settle.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	type CourseStudentRow = Extract<PageData["sectionCourse"], { ok: true }>["value"]["students"][number];

	const studentColumns = [
		{ id: "name", label: "Name", value: (student: CourseStudentRow) => student.name },
		{ id: "studentId", label: "Student ID", value: (student: CourseStudentRow) => student.studentId || "Not set" },
	] as const;

	const sectionId = $derived(data.sectionCourse.ok ? data.sectionCourse.value.sectionId : "");

	let selectedAdviserId = $state(untrack(() => data.sectionCourse.ok ? data.sectionCourse.value.adviserId : ""));
	let busy = $state(false);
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
		<Button href="/admin/section-courses" variant="outline" class="min-h-11">All section courses</Button>
		{#if data.sectionCourse.ok}
			<Button href={`/admin/sections/${sectionId}`} variant="outline" class="min-h-11">Section</Button>
		{/if}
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

	{#if data.sectionCourse.ok}
		{@const course = data.sectionCourse.value}
		<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6" aria-label="Section course summary">
			<div class="flex flex-wrap items-center gap-3">
				<StatusBadge label={course.archived ? "Archived" : "Active"} tone={course.archived ? "neutral" : "success"} />
			</div>
			<ul class="mt-4 grid gap-3 sm:grid-cols-2">
				<li class="flex min-w-0 items-center gap-2.5 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
					<span class="grid size-8 shrink-0 place-items-center rounded-md bg-state-info-soft text-state-info-ink" aria-hidden="true">
						<HugeiconsIcon icon={UserRoundIcon} class="size-4" />
					</span>
					<span class="truncate text-sm font-medium">Adviser {course.adviserName}</span>
				</li>
				<li class="flex min-w-0 items-center gap-2.5 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
					<span class="grid size-8 shrink-0 place-items-center rounded-md bg-state-info-soft text-state-info-ink" aria-hidden="true">
						<HugeiconsIcon icon={UsersRoundIcon} class="size-4" />
					</span>
					<span class="truncate text-sm font-medium tabular-nums">{formatCount(course.studentCount, "student")}</span>
				</li>
			</ul>
		</section>

		<section class="max-w-3xl rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6" aria-labelledby="reassign-title">
			<div class="flex items-center gap-3">
				<span class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink" aria-hidden="true">
					<HugeiconsIcon icon={UserCogIcon} class="size-4.5" />
				</span>
				<h2 id="reassign-title" class="text-base font-semibold">Reassign adviser</h2>
			</div>
			<form
				novalidate
				method="POST"
				action="?/reassign"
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
				class="mt-5 flex flex-col gap-4"
			>
				<Field>
					<FieldLabel for="adviserId">Adviser</FieldLabel>
					<Select.Root type="single" name="adviserId" bind:value={selectedAdviserId} items={data.adviserOptions}>
						<Select.Trigger id="adviserId" aria-label="Adviser">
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
					<FieldLabel for="reason">Reason (optional)</FieldLabel>
					<Textarea id="reason" name="reason" rows={2} placeholder="Optional reason for the audit log" />
				</Field>

				<div class="border-t border-border pt-4">
					<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={busy} aria-busy={busy}>
						<HugeiconsIcon icon={RefreshCwIcon} data-icon="inline-start" aria-hidden="true" />
						{busy ? "Reassigning adviser…" : "Reassign adviser"}
					</Button>
				</div>
			</form>
		</section>

		<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6" aria-labelledby="course-students-title">
			<div class="flex items-center gap-3">
				<span class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink" aria-hidden="true">
					<HugeiconsIcon icon={UsersRoundIcon} class="size-4.5" />
				</span>
				<h2 id="course-students-title" class="text-base font-semibold">Students</h2>
			</div>
			{#if course.students.length === 0}
				<FeedbackState kind="empty" title="No students enrolled" description="No students are enrolled in this section." />
			{:else}
				<div class="mt-4">
					<FlexibleTable
						rows={course.students}
						columns={studentColumns}
						rowKey={(student: CourseStudentRow) => student.studentId || student.name}
						{cell}
						label="Course students"
					/>

					{#snippet cell(student: CourseStudentRow, columnId: string)}
						{#if columnId === "name"}
							<span class="font-medium">{student.name}</span>
						{:else if columnId === "studentId"}
							<span class="tabular-nums">{student.studentId || "Not set"}</span>
						{/if}
					{/snippet}
				</div>
			{/if}
		</section>

		<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6" aria-labelledby="archive-course-title">
			<div class="flex items-center gap-3">
				<span class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-warning-soft text-state-warning-ink" aria-hidden="true">
					<HugeiconsIcon icon={ArchiveIcon} class="size-4.5" />
				</span>
				<h2 id="archive-course-title" class="text-base font-semibold">Archive</h2>
			</div>
			<p class="mt-2 text-sm text-muted-foreground">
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
