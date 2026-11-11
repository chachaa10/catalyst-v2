<script lang="ts">
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();

	interface Failure {
		message?: string;
		values?: { code?: string; endsAt?: string; name?: string; startsAt?: string };
	}

	const failure = form as Failure | null;

	const labelClass = 'mb-2 block text-sm font-semibold text-lcc-ink';
	const inputClass =
		'h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[15px] text-lcc-ink outline-none focus:border-lcc-cobalt';
	const errorClass = 'mt-2 text-sm leading-5 text-lcc-error';
</script>

<div class="mx-auto max-w-xl space-y-6">
	<div>
		<h1 class="text-2xl font-bold text-lcc-ink">Create term</h1>
		<p class="mt-1 text-sm text-lcc-stone">Only one term stays active at a time.</p>
	</div>

	<form method="post" class="space-y-5 rounded-2xl border border-lcc-line bg-lcc-paper p-6">
		{#if failure?.message}
			<p class={errorClass} role="alert">{failure.message}</p>
		{/if}
		<div>
			<label for="code" class={labelClass}>Code</label>
			<input id="code" name="code" type="text" required maxlength="32" value={failure?.values?.code ?? ''} placeholder="AY-2026-2" class={inputClass} />
		</div>
		<div>
			<label for="name" class={labelClass}>Name</label>
			<input id="name" name="name" type="text" required maxlength="120" value={failure?.values?.name ?? ''} placeholder="Second semester 2026" class={inputClass} />
		</div>
		<div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
			<div>
				<label for="startsAt" class={labelClass}>Start date</label>
				<input id="startsAt" name="startsAt" type="date" required value={failure?.values?.startsAt ?? ''} class={inputClass} />
			</div>
			<div>
				<label for="endsAt" class={labelClass}>End date</label>
				<input id="endsAt" name="endsAt" type="date" required value={failure?.values?.endsAt ?? ''} class={inputClass} />
			</div>
		</div>
		<div>
			<label for="state" class={labelClass}>State</label>
			<select id="state" name="state" class={inputClass}>
				<option value="planned">Planned</option>
				<option value="active">Active</option>
			</select>
			<p class="mt-2 text-xs leading-5 text-lcc-stone">Activate only when the term starts.</p>
		</div>
		<button
			type="submit"
			class="inline-flex h-12 w-full items-center justify-center rounded-lg bg-lcc-cobalt px-5 text-sm font-semibold text-white hover:bg-lcc-cobalt-deep"
		>
			Create term
		</button>
	</form>
</div>
