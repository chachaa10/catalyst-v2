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

	const values = $derived(
		data.student.ok
			? {
					email: data.student.value.email,
					extensionName: data.student.value.extensionName,
					firstName: data.student.value.firstName,
					middleName: data.student.value.middleName,
					programId: data.student.value.programId,
					sectionCourseId: data.student.value.sectionCourseId,
					studentId: data.student.value.studentId,
					surname: data.student.value.surname,
					yearLevel: String(data.student.value.yearLevel),
				}
			: {
					email: "",
					extensionName: "",
					firstName: "",
					middleName: "",
					programId: "",
					sectionCourseId: "",
					studentId: "",
					surname: "",
					yearLevel: "",
				},
	);
</script>

<svelte:head>
	<title>Edit student · Admin · Catalyst</title>
</svelte:head>

<div class="flex max-w-3xl flex-col gap-6">
	<PageHeader
		title="Edit student"
		description={data.student.ok ? `${data.student.value.name} · ${data.student.value.studentId}` : "Student record."}
	>
		<Button>
			{#snippet render({ props })}
				<a {...props} href="/admin/students" class="inline-flex min-h-11 items-center rounded-md border border-border bg-background px-4 text-sm font-medium hover:bg-muted">
					Back to students
				</a>
			{/snippet}
		</Button>
	</PageHeader>

	<section class="rounded-xl border border-border bg-card px-4 py-4 sm:px-5 sm:py-5">
		{#if data.student.ok && data.options.ok}
			<StudentForm {programs} {sectionCourses} {values} submitLabel="Save changes" error={form?.error} />
		{:else if !data.student.ok}
			<FeedbackState kind="error" title="The student did not load" description={data.student.message} href="/admin/students" actionLabel="Back to students" />
		{:else}
			<FeedbackState kind="error" title="The form options did not load" description={data.options.ok ? "" : data.options.message} href="/admin/students" actionLabel="Back to students" />
		{/if}
	</section>
</div>
