<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import { formatCount } from "#lib/admin/format.ts";
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#lib/components/ui/table/index.js";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const submitClass =
		"inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90";
</script>

<svelte:head>
	<title>Courses and programs · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader title="Courses and programs" description="Default course hours, program hours targets, and OJT start years." />

	{#if form?.error}
		<p
			class="rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
			role="alert"
		>
			{form.error}
		</p>
	{/if}

	<section class="rounded-xl border border-border bg-card p-5" aria-labelledby="courses-title">
		<h2 id="courses-title" class="text-base font-semibold">Courses</h2>
		{#if data.courses.ok}
			{#if data.courses.value.length === 0}
				<p class="mt-2 text-sm text-muted-foreground">No courses yet.</p>
			{:else}
				<div class="mt-4 overflow-x-auto rounded-xl border border-border bg-card">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Course</TableHead>
								<TableHead>Program</TableHead>
								<TableHead>Default hours</TableHead>
								<TableHead>Live placements</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{#each data.courses.value as course (course.id)}
								<TableRow>
									<TableCell class="font-medium">{course.name} ({course.code})</TableCell>
									<TableCell>{course.programName} · {course.programCode}</TableCell>
									<TableCell>
										<form method="POST" action="?/courseHours" use:enhance class="flex items-end gap-2">
											<input type="hidden" name="id" value={course.id} />
											<Field>
												<FieldLabel for={`hours-${course.id}`} class="sr-only">Default hours for {course.programCode}</FieldLabel>
												<Input id={`hours-${course.id}`} name="hours" type="number" min="1" max="1000" step="1" required value={String(course.defaultHours)} />
											</Field>
											<Button type="submit" class={submitClass}>Save</Button>
										</form>
									</TableCell>
									<TableCell>{formatCount(course.livePlacementCount, "placement")}</TableCell>
								</TableRow>
							{/each}
						</TableBody>
					</Table>
				</div>
			{/if}
		{:else}
			<FeedbackState kind="error" title="Courses did not load" description={data.courses.message} href="/admin/courses" actionLabel="Retry" />
		{/if}
	</section>

	<section class="rounded-xl border border-border bg-card p-5" aria-labelledby="programs-title">
		<h2 id="programs-title" class="text-base font-semibold">Programs</h2>
		{#if data.programs.ok}
			{#if data.programs.value.length === 0}
				<p class="mt-2 text-sm text-muted-foreground">No programs yet.</p>
			{:else}
				<div class="mt-4 overflow-x-auto rounded-xl border border-border bg-card">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Program</TableHead>
								<TableHead>Sections</TableHead>
								<TableHead>Students</TableHead>
								<TableHead>OJT start year</TableHead>
								<TableHead>Hours target (minutes)</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{#each data.programs.value as program (program.id)}
								<TableRow>
									<TableCell class="font-medium">{program.name} ({program.code})</TableCell>
									<TableCell>{formatCount(program.sectionCount, "section")}</TableCell>
									<TableCell>{formatCount(program.studentCount, "student")}</TableCell>
									<TableCell>
										<form method="POST" action="?/ojtStart" use:enhance class="flex items-end gap-2">
											<input type="hidden" name="id" value={program.id} />
											<Field>
												<FieldLabel for={`ojtStartYear-${program.id}`} class="sr-only">OJT start year for {program.code}</FieldLabel>
												<Input id={`ojtStartYear-${program.id}`} name="ojtStartYear" type="number" min="3" max="4" step="1" required value={String(program.ojtStartYear)} />
											</Field>
											<Button type="submit" class={submitClass}>Save</Button>
										</form>
									</TableCell>
									<TableCell>
										<form method="POST" action="?/hoursTarget" use:enhance class="flex items-end gap-2">
											<input type="hidden" name="id" value={program.id} />
											<Field>
												<FieldLabel for={`minutes-${program.id}`} class="sr-only">Hours target in minutes for {program.code}</FieldLabel>
												<Input id={`minutes-${program.id}`} name="minutes" type="number" min="1" step="1" required value={String(program.ojtTargetMinutes ?? "")} />
											</Field>
											<Button type="submit" class={submitClass}>Save</Button>
										</form>
									</TableCell>
								</TableRow>
							{/each}
						</TableBody>
					</Table>
				</div>
			{/if}
		{:else}
			<FeedbackState kind="error" title="Programs did not load" description={data.programs.message} href="/admin/courses" actionLabel="Retry" />
		{/if}
	</section>
</div>
