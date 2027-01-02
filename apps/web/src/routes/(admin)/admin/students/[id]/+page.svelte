<script lang="ts">
	import { Button } from "#lib/components/ui/button/index.js";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import PencilLineIcon from "@hugeicons/core-free-icons/PencilLineIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import PageHeader from "#lib/features/admin/components/admin-page-header.svelte";
	import { studentDetailView } from "#lib/features/users/student-form-presentation.ts";

	import StudentForm from "@/routes/(admin)/admin/students/student-form.svelte";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const loaded = $derived(await data.deferred);

	const view = $derived(studentDetailView(loaded));
</script>

<svelte:head>
	<title>Edit student · Admin · Catalyst</title>
</svelte:head>

<div class="flex max-w-3xl flex-col gap-6">
	<PageHeader
		title="Edit student"
		description={view.description}
	>
		<Button href="/admin/students" variant="outline" class="min-h-11">
			<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
			Back to students
		</Button>
	</PageHeader>

	<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6" aria-label="Student details">
		{#if view.form}
			<div class="flex items-center gap-3">
				<span
					class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink"
					aria-hidden="true"
				>
					<HugeiconsIcon icon={PencilLineIcon} class="size-4.5" />
				</span>
				<h2 id="edit-student-title" class="text-base font-semibold">Student details</h2>
			</div>
			<div class="mt-5">
				{#key view.form.values.studentId}
					<StudentForm
						correctionFields
						programs={view.form.programs}
						sectionCourses={view.form.sectionCourses}
						values={view.form.values}
						graduationDate={loaded.student.ok ? loaded.student.value.graduationDate : null}
						status={loaded.student.ok ? loaded.student.value.enrollmentStatus : "enrolled"}
						submitLabel="Save changes"
						fieldErrors={form?.fieldErrors}
						error={form?.error}
						source={form?.source}
						reason={form?.reason}
					/>
				{/key}
			</div>
		{:else if view.error}
			<FeedbackState kind="error" title={view.error.title} description={view.error.description} href="/admin/students" actionLabel="Back to students" />
		{/if}
	</section>
</div>
