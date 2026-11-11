<script lang="ts">
	import type { ActionData, PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const values: ActionData = form;
</script>

<div class="space-y-6">
	<div>
		<h1 class="text-2xl font-bold text-lcc-ink">Create section</h1>
		<p class="mt-1 text-sm text-lcc-stone">Bind one program to one term.</p>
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
			<label for="code" class="mb-2 block text-sm font-semibold text-lcc-ink">Section code</label>
			<input
				id="code"
				name="code"
				type="text"
				required
				maxlength="32"
				value={values?.values?.code ?? ''}
				placeholder="BSIT-3A"
				class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[15px] text-lcc-ink outline-none placeholder:text-lcc-stone/55 focus:border-lcc-cobalt"
			/>
		</div>
		<div>
			<label for="programCode" class="mb-2 block text-sm font-semibold text-lcc-ink">Program</label>
			<select
				id="programCode"
				name="programCode"
				required
				class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[15px] text-lcc-ink outline-none focus:border-lcc-cobalt"
			>
				{#each data.programs as program (program.code)}
					<option value={program.code} selected={values?.values?.programCode === program.code}>
						{program.code} — {program.name}
					</option>
				{/each}
			</select>
		</div>
		<div>
			<label for="termCode" class="mb-2 block text-sm font-semibold text-lcc-ink">Term</label>
			<select
				id="termCode"
				name="termCode"
				required
				class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[15px] text-lcc-ink outline-none focus:border-lcc-cobalt"
			>
				{#each data.terms as term (term.id)}
					<option value={term.code} selected={values?.values?.termCode === term.code}>
						{term.code} — {term.name}
					</option>
				{/each}
			</select>
		</div>
		<div class="flex flex-col gap-3 sm:flex-row">
			<button
				type="submit"
				class="inline-flex h-12 items-center justify-center rounded-lg bg-lcc-cobalt px-5 text-sm font-semibold text-white hover:bg-lcc-cobalt-deep"
			>
				Create section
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
