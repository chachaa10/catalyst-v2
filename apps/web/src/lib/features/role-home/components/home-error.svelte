<script lang="ts">
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import { Button } from "#lib/components/ui/button/index.js";

	interface Props {
		message: string;
	}

	let { message }: Props = $props();
</script>

<div
	class="rounded-xl border border-destructive/40 bg-card px-5 py-5 sm:px-6"
	role="alert"
>
	<p class="flex items-start gap-2.5 text-sm leading-6 text-foreground">
		<HugeiconsIcon
			icon={AlertCircleIcon}
			class="mt-0.5 size-5 shrink-0 text-destructive"
			aria-hidden="true"
		/>
		<span>{message}</span>
	</p>
	<form method="GET" class="mt-4">
		<Button type="submit" variant="outline">
			Retry
		</Button>
	</form>
</div>
