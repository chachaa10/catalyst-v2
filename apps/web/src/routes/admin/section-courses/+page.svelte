<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<div class="space-y-6">
	<div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
		<div>
			<h1 class="text-2xl font-bold text-lcc-ink">Section courses</h1>
			<p class="mt-1 text-sm text-lcc-stone">One course in one section, with its adviser.</p>
		</div>
		<a
			href="/admin/section-courses/new"
			class="inline-flex h-12 items-center justify-center rounded-lg bg-lcc-cobalt px-5 text-sm font-semibold text-white hover:bg-lcc-cobalt-deep"
		>
			Add course
		</a>
	</div>

	<form
		method="get"
		class="flex flex-col gap-3 rounded-2xl border border-lcc-line bg-lcc-paper p-4 sm:flex-row sm:items-end"
	>
		<div class="flex-1">
			<label for="search" class="mb-2 block text-sm font-semibold text-lcc-ink">Search</label>
			<input
				id="search"
				name="search"
				type="search"
				value={data.search}
				placeholder="Course code or adviser"
				class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[15px] text-lcc-ink outline-none placeholder:text-lcc-stone/55 focus:border-lcc-cobalt"
			/>
		</div>
		<button
			type="submit"
			class="inline-flex h-12 items-center justify-center rounded-lg border border-lcc-line px-5 text-sm font-semibold text-lcc-ink hover:border-lcc-cobalt"
		>
			Filter
		</button>
	</form>

	{#if data.courses.length === 0}
		<p class="rounded-2xl border border-lcc-line bg-lcc-paper p-6 text-sm text-lcc-stone">
			No section courses found.
		</p>
	{:else}
		<div class="overflow-x-auto rounded-2xl border border-lcc-line bg-lcc-paper">
			<table class="w-full text-left text-sm">
				<thead>
					<tr class="border-b border-lcc-line text-xs uppercase text-lcc-stone">
						<th class="px-4 py-3" scope="col">Course</th>
						<th class="px-4 py-3" scope="col">Section</th>
						<th class="px-4 py-3" scope="col">Term</th>
						<th class="px-4 py-3" scope="col">Students</th>
					</tr>
				</thead>
				<tbody>
					{#each data.courses as course (course.id)}
						<tr class="border-b border-lcc-line last:border-0">
							<td class="px-4 py-3">
								<a
									href={`/admin/section-courses/${course.id}`}
									class="font-semibold text-lcc-cobalt-deep underline decoration-lcc-cobalt/30 underline-offset-4 hover:decoration-lcc-cobalt"
								>
									{course.courseCode}
								</a>
								<span class="block text-xs text-lcc-stone">{course.courseName}</span>
							</td>
							<td class="px-4 py-3 text-lcc-ink">{course.sectionCode}</td>
							<td class="px-4 py-3 text-lcc-ink">{course.termCode}</td>
							<td class="px-4 py-3 text-lcc-ink">{course.studentCount}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>
