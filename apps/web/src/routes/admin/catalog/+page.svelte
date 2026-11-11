<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<div class="space-y-6">
	<div>
		<h1 class="text-2xl font-bold text-lcc-ink">Catalog</h1>
		<p class="mt-1 text-sm text-lcc-stone">Read-only programs and practicum courses.</p>
	</div>

	<section aria-labelledby="programs-heading" class="space-y-3">
		<h2 id="programs-heading" class="text-lg font-bold text-lcc-ink">Programs</h2>
		<div class="overflow-x-auto rounded-2xl border border-lcc-line bg-lcc-paper max-md:hidden">
			<table class="w-full text-left text-sm">
				<thead>
					<tr class="border-b border-lcc-line text-xs uppercase text-lcc-stone">
						<th class="px-4 py-3" scope="col">Code</th>
						<th class="px-4 py-3" scope="col">Name</th>
					</tr>
				</thead>
				<tbody>
					{#each data.catalog.programs as program (program.code)}
						<tr class="border-b border-lcc-line last:border-0">
							<td class="px-4 py-3 font-semibold text-lcc-ink">{program.code}</td>
							<td class="px-4 py-3 text-lcc-ink">{program.name}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		<ul class="space-y-3 md:hidden">
			{#each data.catalog.programs as program (program.code)}
				<li class="rounded-2xl border border-lcc-line bg-lcc-paper p-4">
					<p class="font-bold text-lcc-ink">{program.code}</p>
					<p class="mt-1 text-sm text-lcc-stone">{program.name}</p>
				</li>
			{/each}
		</ul>
	</section>

	<section aria-labelledby="courses-heading" class="space-y-3">
		<h2 id="courses-heading" class="text-lg font-bold text-lcc-ink">Practicum courses</h2>
		<div class="overflow-x-auto rounded-2xl border border-lcc-line bg-lcc-paper max-md:hidden">
			<table class="w-full text-left text-sm">
				<thead>
					<tr class="border-b border-lcc-line text-xs uppercase text-lcc-stone">
						<th class="px-4 py-3" scope="col">Code</th>
						<th class="px-4 py-3" scope="col">Name</th>
					</tr>
				</thead>
				<tbody>
					{#each data.catalog.courses as course (course.code)}
						<tr class="border-b border-lcc-line last:border-0">
							<td class="px-4 py-3 font-semibold text-lcc-ink">{course.code}</td>
							<td class="px-4 py-3 text-lcc-ink">{course.name}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		<ul class="space-y-3 md:hidden">
			{#each data.catalog.courses as course (course.code)}
				<li class="rounded-2xl border border-lcc-line bg-lcc-paper p-4">
					<p class="font-bold text-lcc-ink">{course.code}</p>
					<p class="mt-1 text-sm text-lcc-stone">{course.name}</p>
				</li>
			{/each}
		</ul>
	</section>
</div>
