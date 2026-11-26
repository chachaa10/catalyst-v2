<script lang="ts">

	import UserMenu from './user-menu.svelte';

</script>

<div>
	<div class="flex flex-row items-center justify-between px-4 py-2 md:px-6">
		<nav class="flex gap-4 text-lg">
			<a href="/" class="hover:text-neutral-400 transition-colors">Home</a>
			<a href="/dashboard" class="hover:text-neutral-400 transition-colors">Dashboard</a>
			<a href="/ai" class="hover:text-neutral-400 transition-colors">AI Chat</a>
			<a href="/terms-and-conditions" class="hover:text-muted-foreground transition-colors">Terms</a>
		</nav>
		<div class="flex items-center gap-2">
            <UserMenu />
		</div>
	</div>
	<hr class="border-neutral-800" />
</div>
