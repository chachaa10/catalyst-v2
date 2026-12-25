<script lang="ts">
	import { resolve } from "$app/paths";
	import Search01Icon from "@hugeicons/core-free-icons/Search01Icon";
	import ShieldCheckIcon from "@hugeicons/core-free-icons/ShieldCheckIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import {
		Card,
		CardContent,
		CardHeader,
	} from "#lib/components/ui/card/index.js";
	import {
		Field,
		FieldLabel,
	} from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import RoleHomeShell from "#lib/features/role-home/components/role-home-shell.svelte";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	const postingStatusLabel = (status: string) => {
		if (status === "published") {
			return "Published";
		}

		if (status === "closed") {
			return "Closed";
		}

		return "Draft";
	};

	const takedownLabel = (status: string | null) => {
		switch (status) {
			case "taken_down": {
				return "Taken down";
			}

			case "pending_review": {
				return "Awaiting Auditor review";
			}

			case "returned": {
				return "Returned for correction";
			}

			case "approved": {
				return "Approved for republication";
			}

			case "cleared": {
				return "Cleared";
			}

			default: {
				return null;
			}
		}
	};
</script>

<svelte:head>
	<title>Posting takedowns · Catalyst</title>
</svelte:head>

<RoleHomeShell account={data.account} icon={ShieldCheckIcon}>
	<div class="flex flex-col gap-4">
		<div class="flex flex-wrap items-center justify-between gap-3">
			<div>
				<h1 class="text-2xl leading-8 font-semibold">Posting takedowns</h1>
				<p class="text-sm text-muted-foreground">
					Review internship postings and manage posting-specific takedowns.
				</p>
			</div>
			<Button href={resolve("auditor")} variant="outline">Back to home</Button>
		</div>

		<form class="flex flex-wrap items-end gap-2" method="GET">
			<Field class="min-w-64 flex-1">
				<FieldLabel for="posting-search">Search postings (optional)</FieldLabel>
				<Input
					id="posting-search"
					name="search"
					placeholder="Title, location or company"
					value={data.search}
				/>
			</Field>
			<Button type="submit">
				<HugeiconsIcon icon={Search01Icon} class="size-4" aria-hidden="true" />
				Search
			</Button>
		</form>

		{#if data.postings.length === 0}
			<Card>
				<CardContent class="py-8 text-center text-sm text-muted-foreground">
					No postings match this search.
				</CardContent>
			</Card>
		{:else}
			<div class="grid gap-3">
				{#each data.postings as posting (posting.id)}
					<Card>
						<CardHeader>
							<div class="flex flex-wrap items-start justify-between gap-3">
								<div>
									<h2 class="text-lg leading-6 font-semibold">{posting.title}</h2>
									<p class="text-sm text-muted-foreground">
										{posting.companyName} · {posting.location} · {postingStatusLabel(posting.status)}
									</p>
								</div>
								{#if takedownLabel(posting.takedownStatus) !== null}
									<span class="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
										{takedownLabel(posting.takedownStatus)}
									</span>
								{/if}
							</div>
						</CardHeader>
						<CardContent class="flex flex-wrap items-center justify-between gap-3">
							<p class="text-sm text-muted-foreground">
								Deadline {posting.applicationDeadline.slice(0, 10)} · {posting.applicationCount}
								{posting.applicationCount === 1 ? "application" : "applications"}
							</p>
							<Button
								href={resolve("/(auditor)/auditor/postings/[posting]", {
									posting: posting.id,
								})}
								aria-label={`Review posting: ${posting.title}`}
								variant="outline"
							>
								Review posting
							</Button>
						</CardContent>
					</Card>
				{/each}
			</div>
		{/if}
	</div>
</RoleHomeShell>
