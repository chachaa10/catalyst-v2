<script lang="ts">
	import { Button } from "#lib/components/ui/button/index.js";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import PencilLineIcon from "@hugeicons/core-free-icons/PencilLineIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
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
		data.options.ok
			? data.options.value.programs.map((program) => ({
					value: program.id,
					label: `${program.code} — ${program.name}`,
					ojtStartYear: program.ojtStartYear,
				}))
			: [],
	);

	const sectionCourses = $derived(
		data.options.ok
			? data.options.value.sectionCourses.map((section) => ({
					value: section.id,
					label: `${section.sectionCode} ${section.courseCode} · Year ${section.yearLevel}`,
					programId: section.programId,
					yearLevel: section.yearLevel,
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
		<Button href="/admin/students" variant="outline" class="min-h-11">
			<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
			Back to students
		</Button>
	</PageHeader>

	<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6" aria-label="Student details">
		{#if data.student.ok && data.options.ok}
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
				{#key values.studentId}
					<StudentForm {programs} {sectionCourses} {values} submitLabel="Save changes" error={form?.error} />
				{/key}
			</div>
		{:else if !data.student.ok}
			<FeedbackState kind="error" title="The student did not load" description={data.student.message} href="/admin/students" actionLabel="Back to students" />
		{:else}
			<FeedbackState kind="error" title="The form options did not load" description={data.options.ok ? "" : data.options.message} href="/admin/students" actionLabel="Back to students" />
		{/if}
	</section>
</div>
