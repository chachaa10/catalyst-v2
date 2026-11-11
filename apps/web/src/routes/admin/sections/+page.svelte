<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<div class="space-y-6">
	<div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
		<div>
			<h1 class="text-2xl font-bold text-lcc-ink">Sections</h1>
			<p class="mt-1 text-sm text-lcc-stone">A section holds one program in one term.</p>
		</div>
		<a
			href="/admin/sections/new"
			class="inline-flex h-12 items-center justify-center rounded-lg bg-lcc-cobalt px-5 text-sm font-semibold text-white hover:bg-lcc-cobalt-deep"
		>
			Create section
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
				placeholder="Section code"
				class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[15px] text-lcc-ink outline-none placeholder:text-lcc-stone/55 focus:border-lcc-cobalt"
			/>
		</div>
		<div>
			<label for="term" class="mb-2 block text-sm font-semibold text-lcc-ink">Term</label>
			<select
				id="term"
				name="term"
				class="h-12 rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[15px] text-lcc-ink outline-none focus:border-lcc-cobalt"
			>
				<option value="" selected={data.termCode === ''}>All terms</option>
				{#each data.terms as term (term.id)}
					<option value={term.code} selected={data.termCode === term.code}>{term.code}</option>
				{/each}
			</select>
		</div>
		<button
			type="submit"
			class="inline-flex h-12 items-center justify-center rounded-lg border border-lcc-line px-5 text-sm font-semibold text-lcc-ink hover:border-lcc-cobalt"
		>
			Filter
		</button>
	</form>

	{#if data.sections.length === 0}
		<p class="rounded-2xl border border-lcc-line bg-lcc-paper p-6 text-sm text-lcc-stone">
			No sections found. Create the first section.
		</p>
	{:else}
		<div class="overflow-x-auto rounded-2xl border border-lcc-line bg-lcc-paper max-md:hidden">
			<table class="w-full text-left text-sm">
				<thead>
					<tr class="border-b border-lcc-line text-xs uppercase text-lcc-stone">
						<th class="px-4 py-3" scope="col">Code</th>
						<th class="px-4 py-3" scope="col">Program</th>
						<th class="px-4 py-3" scope="col">Term</th>
						<th class="px-4 py-3" scope="col">Courses</th>
						<th class="px-4 py-3" scope="col">Students</th>
						<th class="px-4 py-3" scope="col"><span class="sr-only">Actions</span></th>
					</tr>
				</thead>
				<tbody>
					{#each data.sections as section (section.id)}
						<tr class="border-b border-lcc-line last:border-0">
							<td class="px-4 py-3 font-semibold text-lcc-ink">{section.code}</td>
							<td class="px-4 py-3 text-lcc-ink">{section.programName}</td>
							<td class="px-4 py-3 text-lcc-stone">{section.termCode}</td>
							<td class="px-4 py-3 text-lcc-ink">{section.courseCount}</td>
							<td class="px-4 py-3 text-lcc-ink">{section.studentCount}</td>
							<td class="px-4 py-3">
								<a
									href={`/admin/sections/${section.id}`}
									class="font-semibold text-lcc-cobalt-deep underline decoration-lcc-cobalt/30 underline-offset-4 hover:decoration-lcc-cobalt"
								>
									View
								</a>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		<ul class="space-y-3 md:hidden">
			{#each data.sections as section (section.id)}
				<li class="rounded-2xl border border-lcc-line bg-lcc-paper p-4">
					<div class="flex items-center justify-between gap-3">
						<p class="font-bold text-lcc-ink">{section.code}</p>
						<a
							href={`/admin/sections/${section.id}`}
							class="font-semibold text-lcc-cobalt-deep underline decoration-lcc-cobalt/30 underline-offset-4"
						>
							View
						</a>
					</div>
					<p class="mt-1 text-sm text-lcc-ink">{section.programName}</p>
					<p class="mt-1 text-sm text-lcc-stone">
						{section.termCode} — {section.courseCount} courses, {section.studentCount} students
					</p>
				</li>
			{/each}
		</ul>
	{/if}
</div>
