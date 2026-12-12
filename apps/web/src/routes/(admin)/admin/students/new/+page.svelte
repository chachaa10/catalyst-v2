<script lang="ts">
	import { Button } from "@ui-sdk/svelte/button";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";

	import StudentForm from "@/routes/(admin)/admin/students/student-form.svelte";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const programs = $derived(
		data.options.ok ? data.options.value.programs.map((program) => ({ value: program.id, label: `${program.code} — ${program.name}` })) : [],
	);

	const sectionCourses = $derived(
		data.options.ok
			? data.options.value.sectionCourses.map((section) => ({
					value: section.id,
					label: `${section.sectionCode} ${section.courseCode} · Year ${section.yearLevel}`,
				}))
			: [],
	);

	const emptyValues = {
		email: "",
		extensionName: "",
		firstName: "",
		middleName: "",
		programId: "",
		sectionCourseId: "",
		studentId: "",
		surname: "",
		yearLevel: "",
	};
</script>

<svelte:head>
	<title>New student · Admin · Catalyst</title>
</svelte:head>

<div class="flex max-w-3xl flex-col gap-6">
	<PageHeader title="New student" description="Add one student to the roster.">
		<Button>
			{#snippet render({ props })}
				<a {...props} href="/admin/students" class="inline-flex min-h-11 items-center rounded-md border border-border bg-background px-4 text-sm font-medium hover:bg-muted">
					Back to students
				</a>
			{/snippet}
		</Button>
	</PageHeader>

	<section class="rounded-xl border border-border bg-card px-4 py-4 sm:px-5 sm:py-5">
		{#if data.options.ok}
			<StudentForm {programs} {sectionCourses} values={emptyValues} submitLabel="Save student" error={form?.error} />
		{:else}
			<FeedbackState kind="error" title="The form options did not load" description={data.options.message} href="/admin/students/new" actionLabel="Retry" />
		{/if}
	</section>
</div>
