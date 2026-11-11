<script lang="ts">
	import type { ActionData, PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const result: ActionData = form;
</script>

<div class="space-y-6">
	<div>
		<h1 class="text-2xl font-bold text-lcc-ink">{data.course.courseCode}</h1>
		<p class="mt-1 text-sm text-lcc-stone">
			{data.course.courseName} · {data.course.sectionCode} · {data.course.termCode}
		</p>
	</div>

	<div class="rounded-2xl border border-lcc-line bg-lcc-paper p-4 sm:p-6">
		<dl class="grid gap-3 text-sm sm:grid-cols-2">
			<div>
				<dt class="font-semibold text-lcc-stone">Adviser of record</dt>
				<dd class="mt-1 text-lcc-ink">{data.course.adviserName}</dd>
			</div>
			<div>
				<dt class="font-semibold text-lcc-stone">Students</dt>
				<dd class="mt-1 text-lcc-ink">{data.course.studentCount}</dd>
			</div>
		</dl>
	</div>

	<section aria-labelledby="reassign-heading" class="space-y-3">
		<h2 id="reassign-heading" class="text-lg font-bold text-lcc-ink">Reassign adviser</h2>
		{#if result?.message}
			<p class="rounded-2xl border border-lcc-terracotta/40 bg-lcc-terracotta/10 p-4 text-sm font-semibold text-lcc-ink" role="alert">
				{result.message}
			</p>
		{/if}
		<form
			method="post"
			action="?/reassign"
			class="max-w-xl space-y-4 rounded-2xl border border-lcc-line bg-lcc-paper p-4 sm:p-6"
		>
			<div>
				<label for="adviserId" class="mb-2 block text-sm font-semibold text-lcc-ink">New adviser user ID</label>
				<input
					id="adviserId"
					name="adviserId"
					type="text"
					required
					placeholder="User ID of the new adviser"
					class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[15px] text-lcc-ink outline-none placeholder:text-lcc-stone/55 focus:border-lcc-cobalt"
				/>
			</div>
			<div>
				<label for="reason" class="mb-2 block text-sm font-semibold text-lcc-ink">Reason</label>
				<input
					id="reason"
					name="reason"
					type="text"
					maxlength="500"
					placeholder="Why the adviser changes"
					class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[15px] text-lcc-ink outline-none placeholder:text-lcc-stone/55 focus:border-lcc-cobalt"
				/>
			</div>
			<button
				type="submit"
				class="inline-flex h-12 items-center justify-center rounded-lg bg-lcc-cobalt px-5 text-sm font-semibold text-white hover:bg-lcc-cobalt-deep"
			>
				Reassign
			</button>
		</form>
	</section>

	<section aria-labelledby="roster-heading" class="space-y-3">
		<h2 id="roster-heading" class="text-lg font-bold text-lcc-ink">Roster</h2>
		{#if data.course.students.length === 0}
			<p class="rounded-2xl border border-lcc-line bg-lcc-paper p-6 text-sm text-lcc-stone">
				No students enrolled in this course yet.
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
						{#each data.course.students as student (student.studentId)}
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
