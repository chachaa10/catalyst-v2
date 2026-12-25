<script lang="ts">
	import { resolve } from "$app/paths";
	import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";

	import {
		Alert,
		AlertDescription,
		AlertTitle,
	} from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import {
		Card,
		CardContent,
		CardHeader,
	} from "#lib/components/ui/card/index.js";
	import RoleHomeShell from "#lib/features/role-home/components/role-home-shell.svelte";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	const statusLabel = (status: string) => {
		if (status === "published") {
			return "Published";
		}

		if (status === "closed") {
			return "Closed";
		}

		return "Draft";
	};

	const takedownActive = (status: string | null) =>
		status === "taken_down" ||
		status === "pending_review" ||
		status === "returned";

	const nextAction = (status: string | null) => {
		if (status === "pending_review") {
			return "The Company Auditor is reviewing the corrected posting. It stays hidden until approval and republication.";
		}

		if (status === "approved") {
			return "The Company Auditor approved the correction. Open the posting and publish it.";
		}

		return "Correct the posting and request Company Auditor review before republication.";
	};
</script>

<svelte:head>
	<title>Internship postings · Catalyst</title>
</svelte:head>

<RoleHomeShell account={data.account} icon={Building02Icon}>
	<div class="flex flex-col gap-4">
		<div class="flex flex-wrap items-center justify-between gap-3">
			<div>
				<h1 class="text-2xl leading-8 font-semibold">Internship postings</h1>
				<p class="text-sm text-muted-foreground">
					Publish directly, close intake, or correct a posting after a takedown.
				</p>
			</div>
			<div class="flex flex-wrap gap-2">
				<Button href={resolve("company-representative/postings/new")}>
					New posting
				</Button>
				<Button href={resolve("company-representative")} variant="outline">
					Back to home
				</Button>
			</div>
		</div>

		{#if data.postings.length === 0}
			<Card>
				<CardContent class="py-8 text-center text-sm text-muted-foreground">
					No postings yet. Create a draft to publish directly when eligibility is verified.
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
										{posting.location} · {statusLabel(posting.status)} · {posting.applicationCount}
										{posting.applicationCount === 1 ? "application" : "applications"}
									</p>
								</div>
								{#if posting.takedownStatus !== null}
									<span class="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
										{data.statuses.find(
											(item) => item.value === posting.takedownStatus
										)?.label ?? posting.takedownStatus}
									</span>
								{/if}
							</div>
						</CardHeader>
						<CardContent class="flex flex-col gap-3">
							{#if takedownActive(posting.takedownStatus) || posting.takedownStatus === "approved"}
								<Alert>
									<AlertTitle>
										{posting.takedownStatus === "approved"
											? "Approved for republication"
											: "Posting takedown"}
									</AlertTitle>
									<AlertDescription>
										<p>
											Category:
											{posting.takedownCategory === null
												? "Not recorded"
												: (data.categories.find(
														(item) => item.value === posting.takedownCategory
													)?.label ?? posting.takedownCategory)}
										</p>
										{#if posting.takedownExplanation !== null}
											<p>Explanation: {posting.takedownExplanation}</p>
										{/if}
										{#if posting.takedownReviewNote !== null}
											<p>Auditor note: {posting.takedownReviewNote}</p>
										{/if}
										<p>Next step: {nextAction(posting.takedownStatus)}</p>
									</AlertDescription>
								</Alert>
							{/if}
							<div>
								<Button
									href={resolve("/(company-representative)/company-representative/postings/[posting]", {
										posting: posting.id,
									})}
									aria-label={`Manage posting: ${posting.title}`}
									variant="outline"
								>
									Manage posting
								</Button>
							</div>
						</CardContent>
					</Card>
				{/each}
			</div>
		{/if}
	</div>
</RoleHomeShell>
