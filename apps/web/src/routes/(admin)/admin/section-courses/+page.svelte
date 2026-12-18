<script lang="ts">
	import { enhance } from "$app/forms";
	import { resolve } from "$app/paths";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldError, FieldLabel } from "#lib/components/ui/field/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import RefreshCwIcon from "@hugeicons/core-free-icons/RefreshCwIcon";
	import UserCogIcon from "@hugeicons/core-free-icons/UserCogIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { untrack } from "svelte";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import Pager from "#lib/admin/components/pager.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import FlexibleTable from "#lib/components/app/flexible-table.svelte";
	import { formatCount, matchCount } from "#lib/admin/format.ts";
	import { settle } from "#lib/settle.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
		form: { error?: string; fieldErrors?: Record<string, string> } | null;
	}

	let { data, form }: Props = $props();

	let selectedAdviser = $state(untrack(() => data.adviserOptions[0]?.value ?? ""));
	let busy = $state(false);

	type SectionCourseRow = (typeof data.page.rows)[number];

	const columns = [
		{ id: "section", label: "Section", value: (course: SectionCourseRow) => course.sectionCode },
		{ id: "course", label: "Course", value: (course: SectionCourseRow) => `${course.courseName} (${course.courseCode})` },
		{ id: "program", label: "Program", value: (course: SectionCourseRow) => course.programCode },
		{ id: "term", label: "Term", value: (course: SectionCourseRow) => course.termCode },
		{ id: "adviser", label: "Adviser", value: (course: SectionCourseRow) => course.adviserName },
		{ id: "status", label: "Status", value: (course: SectionCourseRow) => (course.archived ? "Archived" : "Active") },
		{ id: "students", label: "Students", align: "right", value: (course: SectionCourseRow) => course.studentCount },
	] as const;
</script>

<svelte:head>
	<title>Section courses · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-4">
	<PageHeader title="Section courses" description="Practicum courses by section, with their advisers.">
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

	<FilterBar
		search={data.search}
		searchLabel="Search section courses (optional)"
		searchPlaceholder="Search section courses…"
	/>

	{#if data.sectionCourses.ok}
		{#if data.page.rows.length === 0}
			<FeedbackState kind="empty" title="No section courses match" description="Try a different search, or create a new section course." />
		{:else}
			<form
				novalidate
				method="POST"
				action="?/bulkReassign"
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
				{#if form?.fieldErrors?.["ids"]}
					<FieldError>{form.fieldErrors["ids"]}</FieldError>
				{/if}

				<FlexibleTable
					rows={data.page.rows}
					{columns}
					rowKey={(course: SectionCourseRow) => course.id}
					{cell}
					label="Section courses"
					resultLabel={matchCount(data.page.total, "section course")}
					manual
					statusColumn="status"
					selectionName="sectionCourseId"
					selectable={() => true}
				/>

				{#snippet cell(course: SectionCourseRow, columnId: string)}
					{#if columnId === "section"}
						<a
							class="font-semibold text-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-safe:transition-colors"
							href={resolve("/(admin)/admin/section-courses/[id]", { id: course.id })}
						>
							{course.sectionCode}
						</a>
					{:else if columnId === "course"}
						{course.courseName} ({course.courseCode})
					{:else if columnId === "program"}
						{course.programCode}
					{:else if columnId === "term"}
						{course.termCode}
					{:else if columnId === "adviser"}
						{course.adviserName}
					{:else if columnId === "status"}
						<StatusBadge label={course.archived ? "Archived" : "Active"} tone={course.archived ? "neutral" : "success"} />
					{:else if columnId === "students"}
						<span class="tabular-nums">{formatCount(course.studentCount, "student")}</span>
					{/if}
				{/snippet}

				<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6" aria-labelledby="bulk-reassign-title">
					<div class="flex items-center gap-3">
						<span class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink" aria-hidden="true">
							<HugeiconsIcon icon={UserCogIcon} class="size-4.5" />
						</span>
						<div class="min-w-0">
							<h2 id="bulk-reassign-title" class="text-base font-semibold">Reassign selected</h2>
							<p class="text-sm text-muted-foreground">Choose a new adviser for the selected section courses.</p>
						</div>
					</div>
					<div class="mt-5 flex flex-col gap-4">
						<div class="grid gap-4 lg:grid-cols-2">
							<Field>
								<FieldLabel for="adviserId">Adviser</FieldLabel>
								<Select.Root type="single" name="adviserId" bind:value={selectedAdviser} items={data.adviserOptions}>
									<Select.Trigger id="adviserId" aria-label="Adviser">
										<Select.Value />
									</Select.Trigger>
									<Select.Content>
										{#each data.adviserOptions as option (option.value)}
											<Select.Item value={option.value}>{option.label}</Select.Item>
										{/each}
									</Select.Content>
								</Select.Root>
								{#if form?.fieldErrors?.["adviserId"]}
									<FieldError>{form.fieldErrors["adviserId"]}</FieldError>
								{/if}
							</Field>

							<Field>
								<FieldLabel for="reason">Reason (optional)</FieldLabel>
								<Textarea id="reason" name="reason" rows={2} placeholder="Optional reason for the audit log" />
								{#if form?.fieldErrors?.["reason"]}
									<FieldError>{form.fieldErrors["reason"]}</FieldError>
								{/if}
							</Field>
						</div>

						<div class="border-t border-border pt-4">
							<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={busy} aria-busy={busy}>
								<HugeiconsIcon icon={RefreshCwIcon} data-icon="inline-start" aria-hidden="true" />
								{busy ? "Reassigning advisers…" : "Reassign selected advisers"}
							</Button>
						</div>
					</div>
				</section>
			</form>
		{/if}

		<Pager basePath="/admin/section-courses" search={data.search} page={data.page.page} pageCount={data.page.pageCount} size={data.page.size} />
	{:else}
		<FeedbackState kind="error" title="Section courses did not load" description={data.sectionCourses.message} href="/admin/section-courses" actionLabel="Retry" />
	{/if}
</div>
