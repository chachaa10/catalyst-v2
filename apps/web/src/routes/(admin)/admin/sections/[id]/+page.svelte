<script lang="ts">
	import { enhance } from "$app/forms";
	import { resolve } from "$app/paths";
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import FormField from "#lib/components/shared/form-field.svelte";
	import { Input } from "#lib/components/ui/input/index.js";
	import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArchiveIcon from "@hugeicons/core-free-icons/ArchiveIcon";
	import BookOpen01Icon from "@hugeicons/core-free-icons/BookOpen01Icon";
	import PencilLineIcon from "@hugeicons/core-free-icons/PencilLineIcon";
	import SaveIcon from "@hugeicons/core-free-icons/SaveIcon";
	import UsersRoundIcon from "@hugeicons/core-free-icons/UsersRoundIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import ConfirmDialog from "#lib/components/shared/confirm-dialog.svelte";
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import PageHeader from "#lib/features/admin/components/admin-page-header.svelte";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import DataTable from "#lib/components/shared/data-table.svelte";
	import { settle } from "#lib/settle.ts";
	import {
		sectionArchiveConfirmation,
		sectionDetailCourseCell,
		sectionDetailCourseColumns,
		sectionDetailHeading,
		sectionDetailStudentCell,
		sectionDetailStudentColumns,
		sectionDetailSummary,
		sectionUpdateSubmitLabel,
	} from "#lib/features/admin/sections-presentation.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();
	let busy = $state(false);

	const loaded = $derived(await data.deferred);

	type SectionCourseRow = Extract<typeof loaded.section, { ok: true }>["value"]["courses"][number];

	type SectionStudentRow = Extract<typeof loaded.section, { ok: true }>["value"]["students"][number];

	const loadedSection = $derived(loaded.section.ok ? loaded.section.value : null);
	const heading = $derived(sectionDetailHeading(loadedSection));
</script>

<svelte:head>
	<title>{heading.pageTitle}</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader title={heading.title} description={heading.description}>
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

	{#if loaded.section.ok}
		{@const section = loaded.section.value}
		{@const summary = sectionDetailSummary(section)}
		{@const confirmation = sectionArchiveConfirmation(section.archived)}
		<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6" aria-label="Section summary">
			<div class="flex flex-wrap items-center gap-3">
				<StatusBadge label={summary.status.label} tone={summary.status.tone} />
			</div>
			<ul class="mt-4 grid gap-3 sm:grid-cols-2">
				<li class="flex min-w-0 items-center gap-2.5 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
					<span class="grid size-8 shrink-0 place-items-center rounded-md bg-state-info-soft text-state-info-ink" aria-hidden="true">
						<HugeiconsIcon icon={BookOpen01Icon} class="size-4" />
					</span>
					<span class="truncate text-sm font-medium tabular-nums">{summary.courseCountLabel}</span>
				</li>
				<li class="flex min-w-0 items-center gap-2.5 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
					<span class="grid size-8 shrink-0 place-items-center rounded-md bg-state-info-soft text-state-info-ink" aria-hidden="true">
						<HugeiconsIcon icon={UsersRoundIcon} class="size-4" />
					</span>
					<span class="truncate text-sm font-medium tabular-nums">{summary.studentCountLabel}</span>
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
				<FormField id="code" label="Section code">
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="code"
							type="text"
							required
							value={section.code}
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>

				<div class="border-t border-border pt-4">
					<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={busy} aria-busy={busy}>
						<HugeiconsIcon icon={SaveIcon} data-icon="inline-start" aria-hidden="true" />
						{sectionUpdateSubmitLabel(busy)}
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
					<DataTable
						rows={section.courses}
						columns={sectionDetailCourseColumns}
						rowKey={(course: SectionCourseRow) => course.id}
						{cell}
						label="Section courses"
						statusColumn="status"
					/>

					{#snippet cell(course: SectionCourseRow, columnId: string)}
						{@const display = sectionDetailCourseCell(course, columnId)}
						{#if display.kind === "link"}
							<a
								class="font-semibold text-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-safe:transition-colors"
								href={resolve(toAppPath(display.href))}
							>
								{display.text}
							</a>
						{:else if display.kind === "badge"}
							<StatusBadge label={display.label} tone={display.tone} />
						{:else if display.kind === "numeric"}
							<span class="tabular-nums">{display.text}</span>
						{:else if display.kind === "text"}
							{display.text}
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
					<DataTable
						rows={section.students}
						columns={sectionDetailStudentColumns}
						rowKey={(student: SectionStudentRow) => student.studentId || student.name}
						cell={studentCell}
						label="Section students"
					/>

					{#snippet studentCell(student: SectionStudentRow, columnId: string)}
						{@const display = sectionDetailStudentCell(student, columnId)}
						{#if display.kind === "strong"}
							<span class="font-medium">{display.text}</span>
						{:else if display.kind === "numeric"}
							<span class="tabular-nums">{display.text}</span>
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
				<ConfirmDialog {...confirmation} />
			</div>
		</section>
	{:else}
		<FeedbackState kind="error" title="Section did not load" description={loaded.section.message} href="/admin/sections" actionLabel="All sections" />
	{/if}
</div>
