<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import FormField from "#lib/components/shared/form-field.svelte";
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

	import ConfirmDialog from "#lib/components/shared/confirm-dialog.svelte";
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import PageHeader from "#lib/features/admin/components/admin-page-header.svelte";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import DataTable from "#lib/components/shared/data-table.svelte";
	import { settle } from "#lib/settle.ts";
	import {
		initialSectionCourseDetailValues,
		sectionCourseArchiveConfirmation,
		sectionCourseDetailHeading,
		sectionCourseDetailStudentCell,
		sectionCourseDetailStudentColumns,
		sectionCourseDetailSummary,
		sectionCourseReassignSubmitLabel,
	} from "#lib/features/admin/section-courses-presentation.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const loaded = $derived(await data.deferred);

	type CourseStudentRow = Extract<typeof loaded.sectionCourse, { ok: true }>["value"]["students"][number];

	const loadedCourse = $derived(
		loaded.sectionCourse.ok ? loaded.sectionCourse.value : null
	);

	const heading = $derived(sectionCourseDetailHeading(loadedCourse));

	let selectedAdviserId = $state(
		untrack(() => initialSectionCourseDetailValues(loadedCourse).adviserId)
	);

	let busy = $state(false);
</script>

<svelte:head>
	<title>{heading.pageTitle}</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title={heading.title}
		description={heading.description}
	>
		<Button href="/admin/section-courses" variant="outline" class="min-h-11">All section courses</Button>
		{#if heading.sectionHref}
			<Button href={heading.sectionHref} variant="outline" class="min-h-11">Section</Button>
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

	{#if loaded.sectionCourse.ok}
		{@const course = loaded.sectionCourse.value}
		{@const summary = sectionCourseDetailSummary(course)}
		{@const confirmation = sectionCourseArchiveConfirmation(course.archived)}
		<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6" aria-label="Section course summary">
			<div class="flex flex-wrap items-center gap-3">
				<StatusBadge label={summary.status.label} tone={summary.status.tone} />
			</div>
			<ul class="mt-4 grid gap-3 sm:grid-cols-2">
				<li class="flex min-w-0 items-center gap-2.5 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
					<span class="grid size-8 shrink-0 place-items-center rounded-md bg-state-info-soft text-state-info-ink" aria-hidden="true">
						<HugeiconsIcon icon={UserRoundIcon} class="size-4" />
					</span>
					<span class="truncate text-sm font-medium">{summary.adviserLabel}</span>
				</li>
				<li class="flex min-w-0 items-center gap-2.5 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
					<span class="grid size-8 shrink-0 place-items-center rounded-md bg-state-info-soft text-state-info-ink" aria-hidden="true">
						<HugeiconsIcon icon={UsersRoundIcon} class="size-4" />
					</span>
					<span class="truncate text-sm font-medium tabular-nums">{summary.studentCountLabel}</span>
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
				<FormField id="adviserId" label="Adviser">
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Select.Root type="single" name="adviserId" bind:value={selectedAdviserId} items={loaded.adviserOptions}>
							<Select.Trigger
								{id}
								aria-label="Adviser"
								aria-invalid={ariaInvalid}
								aria-describedby={describedBy}
							>
								<Select.Value />
							</Select.Trigger>
							<Select.Content>
								{#each loaded.adviserOptions as option (option.value)}
									<Select.Item value={option.value}>{option.label}</Select.Item>
								{/each}
							</Select.Content>
						</Select.Root>
					{/snippet}
				</FormField>

				<FormField id="reason" label="Reason">
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Textarea
							{id}
							name="reason"
							rows={2}
							placeholder="Reason for the handoff"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>

				<div class="border-t border-border pt-4">
					<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={busy} aria-busy={busy}>
						<HugeiconsIcon icon={RefreshCwIcon} data-icon="inline-start" aria-hidden="true" />
						{sectionCourseReassignSubmitLabel(busy)}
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
				<FeedbackState kind="empty" title="No students enrolled" description="No students are enrolled in this program and term." />
			{:else}
				<div class="mt-4">
					<DataTable
						rows={course.students}
						columns={sectionCourseDetailStudentColumns}
						rowKey={(student: CourseStudentRow) => student.studentId || student.name}
						{cell}
						label="Course students"
					/>

					{#snippet cell(student: CourseStudentRow, columnId: string)}
						{@const display = sectionCourseDetailStudentCell(student, columnId)}
						{#if display.kind === "strong"}
							<span class="font-medium">{display.text}</span>
						{:else if display.kind === "numeric"}
							<span class="tabular-nums">{display.text}</span>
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
				<ConfirmDialog {...confirmation} />
			</div>
		</section>
	{:else}
		<FeedbackState kind="error" title="Section course did not load" description={loaded.sectionCourse.message} href="/admin/section-courses" actionLabel="All section courses" />
	{/if}
</div>
