<script lang="ts">
	import Home01Icon from "@hugeicons/core-free-icons/Home01Icon";
	import Compass01Icon from "@hugeicons/core-free-icons/Compass01Icon";
	import Bookmark01Icon from "@hugeicons/core-free-icons/Bookmark01Icon";
	import Briefcase01Icon from "@hugeicons/core-free-icons/Briefcase01Icon";
	import FolderOpenIcon from "@hugeicons/core-free-icons/FolderOpenIcon";
	import Briefcase02Icon from "@hugeicons/core-free-icons/Briefcase02Icon";
	import FileCheckIcon from "@hugeicons/core-free-icons/FileCheckIcon";
	import Notebook01Icon from "@hugeicons/core-free-icons/Notebook01Icon";
	import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
	import File02Icon from "@hugeicons/core-free-icons/File02Icon";
	import Folder01Icon from "@hugeicons/core-free-icons/Folder01Icon";
	import LayoutTemplateIcon from "@hugeicons/core-free-icons/LayoutTemplateIcon";
	import Megaphone01Icon from "@hugeicons/core-free-icons/Megaphone01Icon";
	import HelpCircleIcon from "@hugeicons/core-free-icons/HelpCircleIcon";
	import InboxIcon from "@hugeicons/core-free-icons/InboxIcon";
	import Notification01Icon from "@hugeicons/core-free-icons/Notification01Icon";
	import Menu01Icon from "@hugeicons/core-free-icons/Menu01Icon";
	import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
	import ChevronRightIcon from "@hugeicons/core-free-icons/ChevronRightIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { browser } from "$app/env";
	import { onMount } from "svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import { NativeSelect, NativeSelectOption } from "#lib/components/ui/native-select/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";

	import Home from "./home.svelte";
	import Recruitment from "./recruitment.svelte";
	import Work from "./work.svelte";
	import Resources from "./resources.svelte";

	type NavIcon = typeof Home01Icon;

	interface NavItem { screen: string; label: string; icon: NavIcon }

	interface NavGroup { label: string | null; items: NavItem[] }

	const navGroups: NavGroup[] = [
		{
			label: null,
			items: [{ screen: "home", label: "Home", icon: Home01Icon }]
		},
		{
			label: "Internships",
			items: [
				{ screen: "explore", label: "Explore internships", icon: Compass01Icon },
				{ screen: "saved", label: "Saved", icon: Bookmark01Icon },
				{ screen: "applications", label: "My applications", icon: Briefcase01Icon },
				{ screen: "external", label: "External internship", icon: FolderOpenIcon }
			]
		},
		{
			label: "My OJT",
			items: [
				{ screen: "placement", label: "My placement", icon: Briefcase02Icon },
				{ screen: "requirements", label: "Requirements", icon: FileCheckIcon },
				{ screen: "journal", label: "Daily journal", icon: Notebook01Icon },
				{ screen: "time", label: "Time records", icon: Clock01Icon },
				{ screen: "war", label: "Weekly reports", icon: File02Icon },
				{ screen: "records", label: "OJT records", icon: Folder01Icon }
			]
		},
		{
			label: "Resources",
			items: [
				{ screen: "templates", label: "Forms and templates", icon: LayoutTemplateIcon },
				{ screen: "announcements", label: "Announcements", icon: Megaphone01Icon },
				{ screen: "help", label: "Help and requests", icon: HelpCircleIcon }
			]
		}
	];

	const screenLabels = {
		home: "Home",
		explore: "Explore internships",
		saved: "Saved",
		applications: "My applications",
		external: "External internship",
		placement: "My placement",
		requirements: "Requirements",
		journal: "Daily journal",
		time: "Time records",
		war: "Weekly reports",
		records: "OJT records",
		templates: "Forms and templates",
		announcements: "Announcements",
		help: "Help and requests",
		inbox: "Inbox",
		notifications: "Notifications",
		profile: "My profile"
	} satisfies Record<string, string>;

	const scenarios = new Set(["new", "offer", "external", "returned", "cleared", "active", "completed", "hold"]);

	const scenarioLabels = {
		new: "New student",
		offer: "Offer received",
		external: "External review",
		returned: "Folder returned",
		cleared: "Cleared to start",
		active: "Active OJT",
		completed: "Completed",
		hold: "On hold"
	} satisfies Record<string, string>;

	const recruitmentScreens = ["explore", "saved", "applications", "external"];
	const workScreens = ["placement", "requirements", "journal", "time", "war", "records"];

	let screen = $state("home");
	let scenario = $state("active");
	let drawerOpen = $state(false);
	let menuButton = $state<HTMLElement | null>(null);

	const lookupLabel = (labels: Record<string, string>, key: string) => labels[key];

	let currentLabel = $derived(lookupLabel(screenLabels, screen) ?? "Home");

	const readHash = () => {
		if (!browser) {
			return null;
		}

		const raw = window.location.hash.replace(/^#/u, "");
		const [hashScenario = "", hashScreen = ""] = raw.split("/");

		return {
			scenario: scenarios.has(hashScenario) ? hashScenario : "active",
			screen: Object.hasOwn(screenLabels, hashScreen) ? hashScreen : "home"
		};
	};

	const writeHash = () => {
		if (browser) {
			window.location.hash = `${scenario}/${screen}`;
		}
	};

	const scrollToTop = () => {
		if (browser) {
			window.scrollTo({ top: 0 });
		}
	};

	const handleHashChange = () => {
		const next = readHash();

		if (!next) {
			return;
		}

		const { scenario: nextScenario, screen: nextScreen } = next;

		scenario = nextScenario;
		screen = nextScreen;
		scrollToTop();
	};

	const closeDrawer = () => {
		drawerOpen = false;
		menuButton?.focus();
	};

	const handleKeydown = (event: KeyboardEvent) => {
		if (event.key === "Escape" && drawerOpen) {
			closeDrawer();
		}
	};

	onMount(() => {
		handleHashChange();
		writeHash();
	});

	const go = (nextScreen: string) => {
		screen = nextScreen;
		drawerOpen = false;
		writeHash();
		scrollToTop();
	};

	const change = (nextScenario: string) => {
		scenario = nextScenario;
		screen = "home";
		drawerOpen = false;
		writeHash();
		scrollToTop();
	};
</script>

<svelte:head>
	<title>Student portal preview · Catalyst</title>
</svelte:head>

<svelte:window onhashchange={handleHashChange} onkeydown={handleKeydown} />

{#snippet brandMark()}
	<img src="/favicon.png" alt="Catalyst" class="size-7 shrink-0 object-contain" />
	<span class="truncate text-xl font-semibold tracking-tight">Catalyst</span>
{/snippet}

{#snippet sidebarNav()}
	<nav class="flex-1 overflow-y-auto px-3 py-2" aria-label="Student portal sections">
		{#each navGroups as group (group.label ?? "home")}
			<div class="mb-4">
				{#if group.label}
					<p class="mb-2 px-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
						{group.label}
					</p>
				{/if}
				<div class="flex flex-col gap-0.5">
					{#each group.items as item (item.screen)}
						<Button
							variant="ghost"
							onclick={() => go(item.screen)}
							aria-current={screen === item.screen ? "page" : undefined}
							class={[
								"h-9 w-full justify-start gap-2 px-2 text-sm font-medium",
								screen === item.screen
									? "bg-primary/10 text-primary hover:bg-primary/10 hover:text-primary"
									: "text-muted-foreground hover:text-foreground"
							]}
						>
							<HugeiconsIcon icon={item.icon} class="size-4 shrink-0" aria-hidden="true" />
							<span class="truncate">{item.label}</span>
						</Button>
					{/each}
				</div>
			</div>
		{/each}
	</nav>
{/snippet}

{#snippet sidebarAccount()}
	<div class="border-t px-3 py-3">
		<Button
			variant="ghost"
			onclick={() => go("profile")}
			class="h-9 w-full justify-start gap-2 px-2 text-sm font-medium"
		>
			<span
				class="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary"
			>
				MR
			</span>
			<span class="flex min-w-0 flex-col truncate text-left">
				<span class="truncate">Mika Reyes</span>
				<span class="truncate text-xs text-muted-foreground">BSIT · 4A</span>
			</span>
			<HugeiconsIcon icon={ChevronRightIcon} class="ml-auto size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
		</Button>
	</div>
{/snippet}

<aside
	class="fixed inset-y-0 left-0 z-40 hidden w-[248px] flex-col border-r bg-card min-[900px]:flex"
	aria-label="Student portal navigation"
>
	<div class="flex h-16 shrink-0 items-center gap-2 border-b px-4">
		{@render brandMark()}
	</div>
	{@render sidebarNav()}
	{@render sidebarAccount()}
</aside>

{#if drawerOpen}
	<div class="fixed inset-0 z-50 min-[900px]:hidden">
		<Button
			variant="ghost"
			class="absolute inset-0 h-full w-full rounded-none bg-foreground/40 p-0 hover:bg-foreground/40"
			aria-label="Close navigation"
			onclick={closeDrawer}
		></Button>
		<div
			class="absolute inset-y-0 left-0 flex w-[248px] flex-col border-r bg-card shadow-lg"
			role="dialog"
			aria-modal="true"
			aria-label="Student portal navigation"
		>
			<div class="flex h-16 shrink-0 items-center gap-2 border-b px-4">
				{@render brandMark()}
				<Button
					variant="ghost"
					size="icon"
					class="ml-auto"
					aria-label="Close navigation"
					onclick={closeDrawer}
				>
					<HugeiconsIcon icon={Cancel01Icon} class="size-5" aria-hidden="true" />
				</Button>
			</div>
			{@render sidebarNav()}
			{@render sidebarAccount()}
		</div>
	</div>
{/if}

<div class="min-h-screen bg-muted/30 min-[900px]:pl-[248px]">
	<header class="sticky top-0 z-30 flex h-16 items-center gap-2 border-b bg-card px-3 sm:gap-3 sm:px-6">
		<Button
			variant="ghost"
			size="icon"
			class="min-[900px]:hidden"
			aria-label="Open navigation"
			bind:ref={menuButton}
			onclick={() => (drawerOpen = true)}
		>
			<HugeiconsIcon icon={Menu01Icon} class="size-5" aria-hidden="true" />
		</Button>
		<Separator orientation="vertical" class="h-5 min-[900px]:hidden" />
		<nav class="hidden min-w-0 items-center gap-2 text-sm sm:flex" aria-label="Breadcrumb">
			<span class="shrink-0 text-muted-foreground">Student portal</span>
			<HugeiconsIcon icon={ChevronRightIcon} class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
			<span class="truncate font-medium">{currentLabel}</span>
		</nav>

		<div class="ml-auto flex shrink-0 items-center gap-2">
			<label for="prototype-scenario" class="hidden text-xs font-medium text-muted-foreground sm:inline">
				Prototype
			</label>
			<NativeSelect
				id="prototype-scenario"
				aria-label="Prototype scenario"
				class="w-[135px] sm:w-[158px]"
				bind:value={scenario}
				onchange={(event) => change((event.currentTarget as HTMLSelectElement).value)}
			>
				{#each scenarios as option (option)}
					<NativeSelectOption value={option}>{lookupLabel(scenarioLabels, option) ?? option}</NativeSelectOption>
				{/each}
			</NativeSelect>
			<Separator orientation="vertical" class="mx-1 h-5" />
			<Button
				variant="ghost"
				size="icon"
				aria-label="Inbox"
				title="Inbox"
				onclick={() => go("inbox")}
			>
				<HugeiconsIcon icon={InboxIcon} class="size-5" aria-hidden="true" />
			</Button>
			<Button
				variant="ghost"
				size="icon"
				aria-label="Notifications"
				title="Notifications"
				onclick={() => go("notifications")}
			>
				<HugeiconsIcon icon={Notification01Icon} class="size-5" aria-hidden="true" />
			</Button>
		</div>
	</header>

	<main class="mx-auto max-w-[1184px] px-8 py-7">
		{#key `${scenario}-${recruitmentScreens.includes(screen) ? "recruitment" : screen}`}
			{#if screen === "home"}
				<Home {screen} {scenario} {go} {change} />
			{:else if recruitmentScreens.includes(screen)}
				<Recruitment {screen} {scenario} {go} {change} />
			{:else if workScreens.includes(screen)}
				<Work {screen} {scenario} {go} {change} />
			{:else}
				<Resources {screen} {scenario} {go} {change} />
			{/if}
		{/key}
	</main>
</div>
