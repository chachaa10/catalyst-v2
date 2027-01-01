<script lang="ts">
	import { goto } from "$app/navigation";
	import { resolve } from "$app/paths";
	import ChevronDownIcon from "@hugeicons/core-free-icons/ChevronDownIcon";
	import FolderOpenIcon from "@hugeicons/core-free-icons/FolderOpenIcon";
	import LockKeyholeIcon from "@hugeicons/core-free-icons/LockKeyholeIcon";
	import LogoutIcon from "@hugeicons/core-free-icons/Logout01Icon";
	import Notification01Icon from "@hugeicons/core-free-icons/Notification01Icon";
	import ScrollIcon from "@hugeicons/core-free-icons/ScrollIcon";
	import Shield01Icon from "@hugeicons/core-free-icons/Shield01Icon";
	import ShieldCheckIcon from "@hugeicons/core-free-icons/ShieldCheckIcon";
	import UserRoundIcon from "@hugeicons/core-free-icons/UserRoundIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import * as DropdownMenu from "#lib/components/ui/dropdown-menu/index.js";
	import { toAppPath } from "#lib/navigation/app-path.js";

	interface AccountLink {
		href: string;
		label: string;
	}

	interface Props {
		accountLinks: readonly AccountLink[];
		collapsed: boolean;
		email: string;
		name: string;
	}

	let { accountLinks, collapsed, email, name }: Props = $props();

	let signOutForm = $state<HTMLFormElement | null>(null);

	const iconForLink = (link: AccountLink) => {
		if (link.href.endsWith("/profile")) {
			return UserRoundIcon;
		}

		if (link.href.endsWith("/security")) {
			return LockKeyholeIcon;
		}

		if (link.href === "/privacy") {
			return ShieldCheckIcon;
		}

		if (link.href === "/terms-and-conditions") {
			return ScrollIcon;
		}

		if (link.href === "/student/documents") {
			return FolderOpenIcon;
		}

		if (link.href === "/student/notification-preferences") {
			return Notification01Icon;
		}

		return Shield01Icon;
	};

	const displayName = $derived(name || email.split("@")[0] || "User");

	const initials = $derived(
		displayName
			.split(/\s+/u)
			.filter(Boolean)
			.slice(0, 2)
			.map((part) => part.charAt(0).toUpperCase())
			.join("") || "U"
	);

	const signOut = () => {
		signOutForm?.requestSubmit();
	};
</script>

<form bind:this={signOutForm} method="POST" action="/logout" hidden></form>

<DropdownMenu.Root>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}
			<Button
				variant="ghost"
				class={collapsed
					? "size-10 justify-center rounded-lg p-0"
					: "h-auto w-full justify-start gap-2 px-2 py-2 text-start"}
				aria-label="Account menu"
				tooltip={collapsed ? "Account menu" : undefined}
				{...props}
			>
				<span
					class="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-semibold text-primary"
					aria-hidden="true"
				>
					{initials}
				</span>
				{#if !collapsed}
					<span class="min-w-0 flex-1">
						<span class="block truncate text-sm font-medium">{displayName}</span>
						<span class="block truncate text-xs text-muted-foreground">
							{email}
						</span>
					</span>
					<HugeiconsIcon
						icon={ChevronDownIcon}
						class="size-4 shrink-0 text-muted-foreground"
						aria-hidden="true"
					/>
				{/if}
			</Button>
		{/snippet}
	</DropdownMenu.Trigger>
	<DropdownMenu.Content
		side={collapsed ? "right" : "top"}
		align="start"
		class="w-64"
	>
		<DropdownMenu.Label>{displayName}</DropdownMenu.Label>
		<DropdownMenu.Separator />
		{#each accountLinks as link (link.href)}
			<DropdownMenu.Item onSelect={() => goto(resolve(toAppPath(link.href)))}>
				<HugeiconsIcon
					icon={iconForLink(link)}
					class="size-4"
					aria-hidden="true"
				/>
				{link.label}
			</DropdownMenu.Item>
		{/each}
		<DropdownMenu.Separator />
		<DropdownMenu.Item onSelect={signOut} class="text-destructive">
			<HugeiconsIcon icon={LogoutIcon} class="size-4" aria-hidden="true" />
			Sign out
		</DropdownMenu.Item>
	</DropdownMenu.Content>
</DropdownMenu.Root>
