<script lang="ts">
	import { enhance } from "$app/forms";
	import { CheckIcon } from "@lucide/svelte";
	import { Button } from "@ui-sdk/svelte/button";
	import { Checkbox, CheckboxIndicator } from "@ui-sdk/svelte/checkbox";
	import { Field, FieldLabel } from "@ui-sdk/svelte/field";
	import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui-sdk/svelte/select";
	import { Textarea } from "@ui-sdk/svelte/textarea";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import Pager from "#lib/admin/components/pager.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatCount, matchCount } from "#lib/admin/format.ts";
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#lib/components/ui/table/index.ts";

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
	<title>Section courses · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader title="Section courses" description="Practicum courses by section, with their advisers.">
		<Button>
			{#snippet render({ props })}
				<a {...props} href="/admin/section-courses/new">New section course</a>
			{/snippet}
		</Button>
	</PageHeader>

	{#if form?.error}
		<p
			class="rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
			role="alert"
		>
			{form.error}
		</p>
	{/if}

	<FilterBar search={data.search} searchLabel="Search section courses" />

	{#if data.sectionCourses.ok}
		<p class="text-sm text-muted-foreground">{matchCount(data.page.total, "section course")}</p>

		{#if data.page.rows.length === 0}
			<FeedbackState kind="empty" title="No section courses match" description="Try a different search, or create a new section course." />
		{:else}
			<form method="POST" action="?/bulkReassign" use:enhance class="flex flex-col gap-4">
				<div class="overflow-x-auto rounded-xl border border-border bg-card">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead><span class="sr-only">Select</span></TableHead>
								<TableHead>Section</TableHead>
								<TableHead>Course</TableHead>
								<TableHead>Program</TableHead>
								<TableHead>Term</TableHead>
								<TableHead>Adviser</TableHead>
								<TableHead>Status</TableHead>
								<TableHead>Students</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{#each data.page.rows as course (course.id)}
								<TableRow>
									<TableCell>
										<Field name={`select-${course.id}`}>
											<Checkbox name="sectionCourseId" value={course.id} aria-label={`Select ${course.sectionCode}`}>
												<CheckboxIndicator><CheckIcon aria-hidden="true" /></CheckboxIndicator>
											</Checkbox>
											<FieldLabel class="sr-only">Select {course.sectionCode}</FieldLabel>
										</Field>
									</TableCell>
									<TableCell class="font-medium">
										<a class="underline decoration-transparent underline-offset-4 hover:decoration-current" href={`/admin/section-courses/${course.id}`}>
											{course.sectionCode}
										</a>
									</TableCell>
									<TableCell>{course.courseName} ({course.courseCode})</TableCell>
									<TableCell>{course.programCode}</TableCell>
									<TableCell>{course.termCode}</TableCell>
									<TableCell>{course.adviserName}</TableCell>
									<TableCell>
										<StatusBadge label={course.archived ? "Archived" : "Active"} tone={course.archived ? "neutral" : "success"} />
									</TableCell>
									<TableCell>{formatCount(course.studentCount, "student")}</TableCell>
								</TableRow>
							{/each}
						</TableBody>
					</Table>
				</div>

				<section class="rounded-xl border border-border bg-card p-5" aria-labelledby="bulk-reassign-title">
					<h2 id="bulk-reassign-title" class="text-base font-semibold">Reassign selected</h2>
					<p class="mt-1 text-sm text-muted-foreground">Choose a new adviser for the selected section courses.</p>
					<div class="mt-4 flex flex-col gap-4">
						<Field name="adviserId">
							<FieldLabel>Adviser</FieldLabel>
							<Select name="adviserId" items={data.adviserOptions} defaultValue={data.adviserOptions[0]?.value ?? ""}>
								<SelectTrigger>
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{#each data.adviserOptions as option (option.value)}
										<SelectItem value={option.value}>{option.label}</SelectItem>
									{/each}
								</SelectContent>
							</Select>
						</Field>

						<Field name="reason">
							<FieldLabel>Reason</FieldLabel>
							<Textarea name="reason" rows={2} placeholder="Optional reason for the audit log" />
						</Field>

						<div>
							<Button type="submit" class={submitClass}>Reassign selected advisers</Button>
						</div>
					</div>
				</section>
			</form>
		{/if}

		<Pager basePath="/admin/section-courses" search={data.search} page={data.page.page} pageCount={data.page.pageCount} />
	{:else}
		<FeedbackState kind="error" title="Section courses did not load" description={data.sectionCourses.message} href="/admin/section-courses" actionLabel="Retry" />
	{/if}
</div>
