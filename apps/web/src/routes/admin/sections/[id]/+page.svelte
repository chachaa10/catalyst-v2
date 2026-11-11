<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<div class="space-y-6">
	<div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
		<div>
			<h1 class="text-2xl font-bold text-lcc-ink">{data.section.code}</h1>
			<p class="mt-1 text-sm text-lcc-stone">
				{data.section.programName} · {data.section.termCode}
			</p>
		</div>
		<a
			href="/admin/section-courses/new?section={data.section.id}"
			class="inline-flex h-12 items-center justify-center rounded-lg bg-lcc-cobalt px-5 text-sm font-semibold text-white hover:bg-lcc-cobalt-deep"
		>
			Add course
		</a>
	</div>

	<section aria-labelledby="courses-heading" class="space-y-3">
		<h2 id="courses-heading" class="text-lg font-bold text-lcc-ink">Section courses</h2>
		{#if data.section.courses.length === 0}
			<p class="rounded-2xl border border-lcc-line bg-lcc-paper p-6 text-sm text-lcc-stone">
				No courses linked yet. Add the first practicum course.
			</p>
		{:else}
			<ul class="space-y-3">
				{#each data.section.courses as course (course.id)}
					<li class="flex items-center justify-between gap-3 rounded-2xl border border-lcc-line bg-lcc-paper p-4">
						<div>
							<p class="font-bold text-lcc-ink">{course.courseCode}</p>
							<p class="mt-1 text-sm text-lcc-stone">
								{course.courseName} · {course.studentCount} students
							</p>
						</div>
						<a
							href={`/admin/section-courses/${course.id}`}
							class="font-semibold text-lcc-cobalt-deep underline decoration-lcc-cobalt/30 underline-offset-4 hover:decoration-lcc-cobalt"
						>
							View
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<section aria-labelledby="roster-heading" class="space-y-3">
		<h2 id="roster-heading" class="text-lg font-bold text-lcc-ink">Roster</h2>
		{#if data.section.students.length === 0}
			<p class="rounded-2xl border border-lcc-line bg-lcc-paper p-6 text-sm text-lcc-stone">
				No students enrolled in this section yet.
			</p>
		{:else}
			<div class="overflow-x-auto rounded-2xl border border-lcc-line bg-lcc-paper">
				<table class="w-full text-left text-sm">
					<thead>
						<tr class="border-b border-lcc-line text-xs uppercase text-lcc-stone">
							<th class="px-4 py-3" scope="col">Student number</th>
							<th class="px-4 py-3" scope="col">Name</th>
						</tr>
					</thead>
					<tbody>
						{#each data.section.students as student (student.studentId)}
							<tr class="border-b border-lcc-line last:border-0">
								<td class="px-4 py-3 font-semibold text-lcc-ink">{student.studentId}</td>
								<td class="px-4 py-3 text-lcc-ink">{student.name}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</section>
</div>
