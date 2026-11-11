<script lang="ts">
	import type { ActionData, PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const result: ActionData = form;

	const allowed = (role: string, resource: string, action: string): boolean =>
		data.grants.some(
			(grant) =>
				grant.role === role &&
				grant.resource === resource &&
				grant.action === action &&
				grant.allowed
		);
</script>

<div class="space-y-6">
	<div>
		<h1 class="text-2xl font-bold text-lcc-ink">Permissions</h1>
		<p class="mt-1 text-sm text-lcc-stone">Read and write access per role and resource.</p>
	</div>

	{#if result?.message}
		<p class="rounded-2xl border border-lcc-terracotta/40 bg-lcc-terracotta/10 p-4 text-sm font-semibold text-lcc-ink" role="alert">
			{result.message}
		</p>
	{/if}
	{#if result?.saved}
		<p class="rounded-2xl border border-lcc-cobalt/30 bg-lcc-cobalt-soft p-4 text-sm font-semibold text-lcc-ink" role="status">
			Permissions saved.
		</p>
	{/if}

	<form method="post" class="space-y-4">
		<div class="overflow-x-auto rounded-2xl border border-lcc-line bg-lcc-paper">
			<table class="w-full min-w-[720px] text-left text-sm">
				<thead>
					<tr class="border-b border-lcc-line text-xs uppercase text-lcc-stone">
						<th class="px-4 py-3" scope="col">Role</th>
						{#each data.resources as resource (resource)}
							{#each data.actions as action (action)}
								<th class="px-4 py-3" scope="col">{resource} · {action}</th>
							{/each}
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each data.roles as role (role)}
						<tr class="border-b border-lcc-line last:border-0">
							<th class="px-4 py-3 font-semibold text-lcc-ink" scope="row">{role}</th>
							{#each data.resources as resource (resource)}
								{#each data.actions as action (action)}
									<td class="px-4 py-3">
										<input
											type="checkbox"
											name={`grant:${role}:${resource}:${action}`}
											checked={allowed(role, resource, action)}
											aria-label={`${role} ${action} ${resource}`}
											class="size-6 rounded border-lcc-line accent-lcc-cobalt"
										/>
									</td>
								{/each}
							{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		<button
			type="submit"
			class="inline-flex h-12 items-center justify-center rounded-lg bg-lcc-cobalt px-5 text-sm font-semibold text-white hover:bg-lcc-cobalt-deep"
		>
			Save permissions
		</button>
	</form>
</div>
