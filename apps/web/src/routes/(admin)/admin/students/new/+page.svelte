<script lang="ts">
	import { Button } from "#lib/components/ui/button/index.js";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import PageHeader from "#lib/features/admin/components/admin-page-header.svelte";
	import { studentNewView } from "#lib/features/users/student-form-presentation.ts";

	import StudentForm from "@/routes/(admin)/admin/students/student-form.svelte";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const loaded = $derived(await data.deferred);

	const view = $derived(studentNewView(loaded));
</script>

<svelte:head>
	<title>New student · Admin · Catalyst</title>
</svelte:head>

<div class="flex w-full max-w-3xl flex-col gap-6">
	<PageHeader title="New student" description="Add one student to the roster.">
		<Button href="/admin/students" variant="outline" class="min-h-11">
			<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
			Back to students
		</Button>
	</PageHeader>

	<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6" aria-label="Student details">
		{#if view.form}
			<h2 id="new-student-title" class="text-base font-semibold">Student details</h2>
			<div class="mt-5">
				<StudentForm
					programs={view.form.programs}
					sectionCourses={view.form.sectionCourses}
					values={view.form.values}
					submitLabel="Save student"
					fieldErrors={form?.fieldErrors} error={form?.error}
				/>
			</div>
		{:else}
			<FeedbackState kind="error" title="The form options did not load" description={view.errorMessage} href="/admin/students/new" actionLabel="Retry" />
		{/if}
	</section>
</div>
