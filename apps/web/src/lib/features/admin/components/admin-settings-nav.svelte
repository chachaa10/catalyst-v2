<script lang="ts">
	import { Button } from "#lib/components/ui/button/index.js";

	type Tab = "email" | "profile" | "security";

	interface Props {
		active: Tab;
	}

	let { active }: Props = $props();

	const tabs: readonly { href: string; id: Tab; label: string }[] = [
		{ href: "/admin/settings/profile", id: "profile", label: "Profile" },
		{ href: "/admin/settings/security", id: "security", label: "Account security" },
		{ href: "/admin/settings/email", id: "email", label: "Email configuration" },
	];
</script>

<nav aria-label="Account settings" class="flex flex-wrap gap-2">
	{#each tabs as tab (tab.id)}
		<Button href={tab.href} variant={tab.id === active ? "default" : "outline"}>
			{tab.label}
		</Button>
	{/each}
</nav>
