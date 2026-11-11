<script lang="ts">
	import type { ActionData, PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const values: ActionData = form;
</script>

<div class="space-y-6">
	<div>
		<h1 class="text-2xl font-bold text-lcc-ink">Link course</h1>
		<p class="mt-1 text-sm text-lcc-stone">Attach a practicum course and an adviser to a section.</p>
	</div>

	{#if values?.message}
		<p class="rounded-2xl border border-lcc-terracotta/40 bg-lcc-terracotta/10 p-4 text-sm font-semibold text-lcc-ink" role="alert">
			{values.message}
		</p>
	{/if}

	<form
		method="post"
		class="max-w-xl space-y-4 rounded-2xl border border-lcc-line bg-lcc-paper p-4 sm:p-6"
	>
		<div>
			<label for="sectionId" class="mb-2 block text-sm font-semibold text-lcc-ink">Section</label>
			<select
				id="sectionId"
				name="sectionId"
				required
				class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[15px] text-lcc-ink outline-none focus:border-lcc-cobalt"
			>
				{#each data.sections as section (section.id)}
					<option
						value={section.id}
						selected={(values?.values?.sectionId ?? data.preselectedSection) === section.id}
					>
						{section.code} · {section.programName}
					</option>
				{/each}
			</select>
		</div>
		<div>
			<label for="courseCode" class="mb-2 block text-sm font-semibold text-lcc-ink">Course</label>
			<select
				id="courseCode"
				name="courseCode"
				required
				class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[15px] text-lcc-ink outline-none focus:border-lcc-cobalt"
			>
				{#each data.catalog.courses as course (course.code)}
					<option value={course.code} selected={values?.values?.courseCode === course.code}>
						{course.code} — {course.name}
					</option>
				{/each}
			</select>
		</div>
		<div>
			<label for="adviserId" class="mb-2 block text-sm font-semibold text-lcc-ink">Adviser user ID</label>
			<input
				id="adviserId"
				name="adviserId"
				type="text"
				required
				value={values?.values?.adviserId ?? ''}
				placeholder="User ID of the adviser of record"
				class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[15px] text-lcc-ink outline-none placeholder:text-lcc-stone/55 focus:border-lcc-cobalt"
			/>
		</div>
		<div class="flex flex-col gap-3 sm:flex-row">
			<button
				type="submit"
				class="inline-flex h-12 items-center justify-center rounded-lg bg-lcc-cobalt px-5 text-sm font-semibold text-white hover:bg-lcc-cobalt-deep"
			>
				Link course
			</button>
			<a
				href="/admin/sections"
				class="inline-flex h-12 items-center justify-center rounded-lg border border-lcc-line px-5 text-sm font-semibold text-lcc-ink hover:border-lcc-cobalt"
			>
				Cancel
			</a>
		</div>
	</form>
</div>
