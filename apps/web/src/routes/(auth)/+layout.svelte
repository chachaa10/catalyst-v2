<script lang="ts">
	import { ModeWatcher } from "mode-watcher";
	import type { Snippet } from "svelte";

	interface Props {
		children: Snippet;
	}

	let { children }: Props = $props();
</script>

<ModeWatcher />

{@render children()}
