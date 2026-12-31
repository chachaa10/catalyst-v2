<script lang="ts">
	import { resolve } from "$app/paths";

	import PageHeader from "#lib/components/shared/page-header.svelte";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { toneForStatus } from "#lib/components/shared/status-tone.ts";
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
	import {
		optionLabel,
		postingNextAction,
		postingStatusText,
		postingTakedownDisplayed,
	} from "#lib/features/company/postings/presentation.ts";
	import { actionToast } from "#lib/feedback/action-toast.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

    $effect(() => {
      if (data.flash) {actionToast(data.flash);}
    });
  </script>

<svelte:head>
	<title>Internship postings · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Internship postings"
		description="Publish directly, close intake, or correct a posting after a takedown."
	>
		<Button href={resolve("company-representative/postings/new")}>
			New posting
		</Button>
		<Button href={resolve("company-representative")} variant="outline">
			Back to home
		</Button>
	</PageHeader>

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
									<h2 class="text-lg leading-6 font-semibold">{posting.title || "Untitled internship"}</h2>
									<p class="text-sm text-muted-foreground">
										{posting.location} · {posting.scheduledAt ? "Scheduled" : postingStatusText(posting.status)} · {posting.applicationCount}
										{posting.applicationCount === 1 ? "application" : "applications"}
									</p>
								</div>
								{#if posting.takedownStatus !== null}
									<StatusBadge
										label={optionLabel(data.statuses, posting.takedownStatus, "")}
										tone={toneForStatus(optionLabel(data.statuses, posting.takedownStatus, ""))}
									/>
								{/if}
							</div>
						</CardHeader>
						<CardContent class="flex flex-col gap-3">
							{#if postingTakedownDisplayed(posting.takedownStatus)}
								<Alert>
									<AlertTitle>
										{posting.takedownStatus === "approved"
											? "Approved for republication"
											: "Posting takedown"}
									</AlertTitle>
									<AlertDescription>
										<p>
											Category:
											{optionLabel(data.categories, posting.takedownCategory)}
										</p>
										{#if posting.takedownExplanation !== null}
											<p>Explanation: {posting.takedownExplanation}</p>
										{/if}
										{#if posting.takedownReviewNote !== null}
											<p>Auditor note: {posting.takedownReviewNote}</p>
										{/if}
										<p>Next step: {postingNextAction(posting.takedownStatus)}</p>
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
