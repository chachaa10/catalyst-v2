<script lang="ts">
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { IconSvgElement } from "@hugeicons/svelte";
	import type { Snippet } from "svelte";

	import type { RoleHomeAccount } from "#lib/features/role-home/role-home.ts";
	import { roleLabels } from "#lib/navigation/work-nav.ts";

	interface Props {
		account: RoleHomeAccount;
		children: Snippet;
		icon: IconSvgElement;
	}

	let { account, children, icon }: Props = $props();
</script>

<div class="flex flex-col gap-6">
	<div>
		<p
			class="flex items-center gap-2 text-sm font-semibold tracking-wide text-state-info-ink uppercase"
		>
			<HugeiconsIcon icon={icon} class="size-4 shrink-0" aria-hidden="true" />
			{roleLabels[account.role]}
		</p>
		<h1 class="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
			Welcome, {account.name}
		</h1>
	</div>

	<div class="min-w-0">
		{@render children()}
	</div>
</div>
