<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Dialog from "#lib/components/ui/dialog/index.js";
	import {
		Field,
		FieldDescription,
		FieldLabel,
	} from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { tick } from "svelte";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import FlexibleTable from "#lib/components/app/flexible-table.svelte";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	type CourseRow = Extract<PageData["courses"], { ok: true }>["value"][number];

	const columns = [
		{
			id: "course",
			label: "Course",
			fixed: true,
			value: (course: CourseRow) => `${course.name} ${course.id}`,
		},
		{
			id: "sections",
			label: "Sections",
			align: "right",
			value: (course: CourseRow) => course.sectionCount ?? "",
		},
		{
			id: "students",
			label: "Students",
			align: "right",
			value: (course: CourseRow) => course.studentCount ?? "",
		},
		{
			id: "livePlacements",
			label: "Placements",
			description: "Live placements",
			align: "right",
			value: (course: CourseRow) => course.livePlacementCount ?? "",
		},
		{
			id: "requiredHours",
			label: "Hours",
			description: "Required OJT hours",
			align: "right",
			value: (course: CourseRow) => course.requiredHours ?? "",
		},
		{
			id: "ojtStart",
			label: "OJT start",
			align: "right",
			value: (course: CourseRow) =>
				course.ojtStartYear === null ? "" : `Year ${course.ojtStartYear}`,
		},
		{
			id: "edit",
			label: "Edit",
			align: "right",
			fixed: true,
			sortable: false,
			value: () => "",
		},
	] as const;

	let dialogOpen = $state(false);
	let busySettings = $state(false);
	let editingCourse = $state<CourseRow | null>(null);
	let errorCourseId = $state<string | null>(null);

	const visibleError = $derived(
		editingCourse !== null && errorCourseId === editingCourse.id
			? form?.error
			: undefined
	);

	const restoreFocus = async () => {
		const courseId = editingCourse?.id;
		await tick();

		if (courseId !== undefined) {
			document.querySelector<HTMLElement>(`#${CSS.escape(`edit-${courseId}`)}`)?.focus();
		}
	};

	const openEditor = (course: CourseRow) => {
		errorCourseId = null;
		editingCourse = course;
		dialogOpen = true;
	};

	const handleOpenChange = (open: boolean) => {
		dialogOpen = open;

		if (!open) {
			void restoreFocus();
			editingCourse = null;
		}
	};
</script>

<svelte:head>
	<title>Courses · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Courses"
		description="Manage required OJT hours and start years for each course."
	/>

	{#if data.courses.ok}
		{#if data.courses.value.length === 0}
			<FeedbackState
				kind="empty"
				title="No courses yet"
				description="Courses will appear here after they are added."
			/>
		{:else}
			<FlexibleTable
				rows={data.courses.value}
				{columns}
				rowKey={(course: CourseRow) => course.id}
				{cell}
				label="Courses"
			/>

			{#snippet cell(course: CourseRow, columnId: string)}
				{#if columnId === "course"}
					<span class="flex flex-col min-w-40 max-w-60 whitespace-normal text-left leading-snug">
						<span class="font-semibold">{course.name}</span>
						<span class="text-xs uppercase tracking-wide text-muted-foreground">{course.id}</span>
					</span>
				{:else if columnId === "sections"}
					{#if course.sectionCount === null}
						<span class="text-muted-foreground">—</span>
					{:else}
						<span class="tabular-nums">{course.sectionCount}</span>
					{/if}
				{:else if columnId === "students"}
					{#if course.studentCount === null}
						<span class="text-muted-foreground">—</span>
					{:else}
						<span class="tabular-nums">{course.studentCount}</span>
					{/if}
				{:else if columnId === "livePlacements"}
					{#if course.livePlacementCount === null}
						<span class="text-muted-foreground">—</span>
					{:else}
						<span class="tabular-nums">{course.livePlacementCount}</span>
					{/if}
				{:else if columnId === "requiredHours"}
					{#if course.requiredHours === null}
						<span class="text-muted-foreground">—</span>
					{:else}
						<span class="tabular-nums">{course.requiredHours}</span>
					{/if}
				{:else if columnId === "ojtStart"}
					{#if course.ojtStartYear === null}
						<span class="text-muted-foreground">—</span>
					{:else}
						<span class="tabular-nums">Year {course.ojtStartYear}</span>
					{/if}
				{:else if columnId === "edit"}
					<Button
						type="button"
						variant="outline"
						size="sm"
						id={`edit-${course.id}`}
						class="min-h-11"
						aria-label={`Edit ${course.name}`}
						onclick={() => openEditor(course)}>Edit</Button
					>
				{/if}
			{/snippet}
		{/if}
	{:else}
		<FeedbackState
			kind="error"
			title="Courses did not load"
			description={data.courses.message}
			href="/admin/courses"
			actionLabel="Retry"
		/>
	{/if}

	{#if editingCourse}
		<Dialog.Root bind:open={dialogOpen} onOpenChange={handleOpenChange}>
			<Dialog.Content
				class="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md"
			>
				<Dialog.Header>
					<Dialog.Title>Edit {editingCourse.name}</Dialog.Title>
					<Dialog.Description
						>Required OJT hours and start year for {editingCourse.id.toUpperCase()}</Dialog.Description
					>
				</Dialog.Header>

				{#if visibleError}
					<p
						class="flex items-start gap-2.5 rounded-xl border border-state-danger-ink/40 bg-state-danger-soft px-4 py-3 text-sm font-medium text-state-danger-ink"
						role="alert"
					>
						<HugeiconsIcon icon={AlertCircleIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
						<span>{visibleError}</span>
					</p>
				{/if}

				<form
					novalidate
					method="POST"
					action="?/courseSettings"
					use:enhance={() => {
						busySettings = true;
						return ({ result, update }) => {
							busySettings = false;
							if (result.type === "failure") {
								errorCourseId = editingCourse?.id ?? null;
							} else if (
								result.type === "redirect" ||
								result.type === "success"
							) {
								errorCourseId = null;
								dialogOpen = false;
								void restoreFocus();
								editingCourse = null;
							}
							return update();
						};
					}}
				>
					<input type="hidden" name="id" value={editingCourse.id} />
					<div class="grid gap-4 sm:grid-cols-2">
						<Field>
							<FieldLabel for={`required-hours-${editingCourse.id}`}
								>Required hours</FieldLabel
							>
							<Input
								id={`required-hours-${editingCourse.id}`}
								name="hours"
								type="number"
								inputmode="numeric"
								min="1"
								max="1000"
								step="1"
								required
								value={editingCourse.requiredHours === null
									? ""
									: String(editingCourse.requiredHours)}
								class="h-11 tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
							/>
							<FieldDescription>Total OJT hours a student must complete.</FieldDescription>
						</Field>
						<Field>
							<FieldLabel for={`ojt-start-year-${editingCourse.id}`}
								>OJT start year</FieldLabel
							>
							<Input
								id={`ojt-start-year-${editingCourse.id}`}
								name="ojtStartYear"
								type="number"
								inputmode="numeric"
								min="3"
								max="4"
								step="1"
								required
								value={editingCourse.ojtStartYear === null
									? ""
									: String(editingCourse.ojtStartYear)}
								class="h-11 tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
							/>
							<FieldDescription>First year level that takes OJT.</FieldDescription>
						</Field>
					</div>
					<div class="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
						<Dialog.Close>
							{#snippet child({ props })}
								<Button type="button" variant="outline" class="min-h-11" {...props}
									>Cancel</Button
								>
							{/snippet}
						</Dialog.Close>
						<Button
							type="submit"
							class="min-h-11"
							disabled={busySettings}
							aria-busy={busySettings}
						>
							{busySettings ? "Saving…" : "Save changes"}
						</Button>
					</div>
				</form>

			</Dialog.Content>
		</Dialog.Root>
	{/if}
</div>
