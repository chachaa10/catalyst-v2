<script lang="ts">
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { IconSvgElement } from "@hugeicons/svelte";

	import { Card, CardContent } from "#lib/components/ui/card/index.js";

	interface Props {
		icon: IconSvgElement;
		text: string;
		title: string;
	}

	let { icon, text, title }: Props = $props();
</script>

<Card>
	<CardContent class="flex flex-col items-start gap-3 px-5 py-6 sm:px-6">
		<span
			class="grid size-11 place-items-center rounded-full bg-primary/10 text-state-info-ink"
			aria-hidden="true"
		>
			<HugeiconsIcon {icon} class="size-5" aria-hidden="true" />
		</span>
		<h2 class="text-lg leading-6 font-semibold">{title}</h2>
		<p class="max-w-md text-sm leading-6 text-muted-foreground">{text}</p>
	</CardContent>
</Card>
