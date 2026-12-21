<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import File02Icon from "@hugeicons/core-free-icons/File02Icon";
	import FileCheckIcon from "@hugeicons/core-free-icons/FileCheckIcon";
	import Folder01Icon from "@hugeicons/core-free-icons/Folder01Icon";
	import HelpCircleIcon from "@hugeicons/core-free-icons/HelpCircleIcon";
	import LayoutTemplateIcon from "@hugeicons/core-free-icons/LayoutTemplateIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	const links = [
		{
			href: "/student/requirements",
			icon: FileCheckIcon,
			label: "Requirements",
		},
		{
			href: "/student/templates",
			icon: LayoutTemplateIcon,
			label: "Forms and templates",
		},
		{
			href: "/student/records",
			icon: Folder01Icon,
			label: "OJT records",
		},
		{
			href: "/student/requests/new?type=placement-change",
			icon: HelpCircleIcon,
			label: "Request a placement change",
		},
		{
			href: "/student/requests/new?type=concern",
			icon: File02Icon,
			label: "Report a concern",
		},
		{
			href: "/student/requests",
			icon: HelpCircleIcon,
			label: "Help and requests",
		},
	];
</script>

<nav
	class="rounded-xl border border-border bg-card p-4 sm:p-5"
	aria-labelledby="placement-links-heading"
>
	<h2 id="placement-links-heading" class="text-lg font-semibold">
		Help and records
	</h2>
	<ul class="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
		{#each links as link (link.href)}
			<li>
				<a
					href={resolve(toAppPath(link.href))}
					class="flex h-full min-h-11 items-center justify-between gap-2 rounded-xl border border-border px-3 py-2.5 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
				>
					<span class="flex min-w-0 items-center gap-2.5">
						<HugeiconsIcon
							icon={link.icon}
							class="size-4 shrink-0 text-primary"
							aria-hidden="true"
						/>
						<span class="break-words">{link.label}</span>
					</span>
					<HugeiconsIcon
						icon={ArrowRight01Icon}
						class="size-4 shrink-0 text-muted-foreground"
						aria-hidden="true"
					/>
				</a>
			</li>
		{/each}
	</ul>
</nav>
