<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
	import NotebookPenIcon from "@hugeicons/core-free-icons/NotebookPenIcon";
	import ScaleIcon from "@hugeicons/core-free-icons/ScaleIcon";
	import Shield01Icon from "@hugeicons/core-free-icons/Shield01Icon";
	import Wallet01Icon from "@hugeicons/core-free-icons/Wallet01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	interface Props {
		placementSlug: string;
	}

	let { placementSlug }: Props = $props();

	const links = $derived.by(() => {
		const encoded = encodeURIComponent(placementSlug);

		return [
			{
				href: `/student/records/${encoded}/credit`,
				icon: Wallet01Icon,
				label: "Work credit summary",
			},
			{
				href: `/student/records/${encoded}/ledger`,
				icon: NotebookPenIcon,
				label: "Apprentice Ledger",
			},
			{
				href: `/student/records/${encoded}/overtime`,
				icon: Clock01Icon,
				label: "Overtime letters",
			},
			{
				href: `/student/records/${encoded}/holds`,
				icon: Shield01Icon,
				label: "Placement holds",
			},
			{
				href: `/student/records/${encoded}/moa`,
				icon: ScaleIcon,
				label: "MOA terms",
			},
		];
	});
</script>

<section
	class="rounded-xl border border-border bg-card p-4 sm:p-5"
	aria-labelledby="work-record-links-heading"
>
	<h2 id="work-record-links-heading" class="text-lg font-semibold">
		Placement work records
	</h2>
	<p class="mt-0.5 text-sm text-muted-foreground">
		Credit, Ledger, overtime letters, formal holds and MOA terms for this
		placement.
	</p>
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
</section>
