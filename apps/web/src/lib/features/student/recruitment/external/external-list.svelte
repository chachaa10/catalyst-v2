<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import Briefcase01Icon from "@hugeicons/core-free-icons/Briefcase01Icon";
	import Building03Icon from "@hugeicons/core-free-icons/Building03Icon";
	import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { untrack } from "svelte";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Card, CardContent } from "#lib/components/ui/card/index.js";
	import * as Empty from "#lib/components/ui/empty/index.js";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import {
		formatStudentDate,
		formatStudentDateTime,
	} from "#lib/features/student/format.ts";
	import EmployerMark from "#lib/features/student/recruitment/shared/employer-mark.svelte";

	import type { ExternalListPageData } from "./types.ts";
	import {
		companyReviewMeta,
		externalStatusMeta,
		nextStepFor,
	} from "./view.ts";

	interface Props {
		data: ExternalListPageData;
	}

	let { data }: Props = $props();

	const initial = untrack(() => ({
		blocked:
			data.kind === "ready" ? data.ongoingPlacement !== null : false,
		ongoing: data.kind === "ready" ? data.ongoingRequest : null,
	}));

	const {blocked} = initial;
	const {ongoing} = initial;
</script>

<div class="flex flex-col gap-6">
	<PageHeader
		title="External internship"
		description="Register a company you secured yourself. Company verification and adviser review happen before you can confirm a placement."
	>
		{#if data.kind === "ready" && !blocked && ongoing === null}
			<Button href="/student/external/new">
				Start new registration
				<HugeiconsIcon
					icon={ArrowRight01Icon}
					data-icon="inline-end"
					aria-hidden="true"
				/>
			</Button>
		{/if}
	</PageHeader>
<Button variant="outline" href={resolve(toAppPath('/student/authority'))}>Propose a company correction</Button>

	{#if data.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load your external registrations"
			description={data.message}
			href="/student/external"
			actionLabel="Try again"
		/>
	{:else}
		{#if data.ongoingPlacement !== null}
			<Alert.Root>
				<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
				<Alert.Title>New registration is blocked</Alert.Title>
				<Alert.Description>
					You already have an ongoing placement at {data.ongoingPlacement.companyName}.
					Your adviser handles initial requirements and deployment clearance. Your
					registration history stays available below.
				</Alert.Description>
			</Alert.Root>
		{:else if data.ongoingRequest !== null}
			<Card class="border-primary/25">
				<CardContent class="flex flex-wrap items-center justify-between gap-4 py-5">
					<div class="min-w-0">
						<p class="text-xs font-semibold tracking-wide text-state-info-ink uppercase">
							Ongoing registration
						</p>
						<p class="mt-1 text-lg font-semibold">
							{data.ongoingRequest.companyName}
						</p>
						<p class="text-sm text-muted-foreground">
							{data.ongoingRequest.positionTitle} ·
							{externalStatusMeta(data.ongoingRequest.status).label}
						</p>
						<p class="mt-1 text-sm text-muted-foreground">
							{nextStepFor({
								companyReviewStatus: data.ongoingRequest.companyReviewStatus,
								status: data.ongoingRequest.status,
							}).actor} — {nextStepFor({
								companyReviewStatus: data.ongoingRequest.companyReviewStatus,
								status: data.ongoingRequest.status,
							}).action}.
						</p>
					</div>
					{#if data.ongoingRequest.status === "draft"}
						<Button
							href={`/student/external/new?request=${encodeURIComponent(data.ongoingRequest.slug)}&step=1`}
						>
							Resume draft
							<HugeiconsIcon
								icon={ArrowRight01Icon}
								data-icon="inline-end"
								aria-hidden="true"
							/>
						</Button>
					{:else}
						<Button
							href={`/student/external/${encodeURIComponent(data.ongoingRequest.slug)}`}
						>
							View request
							<HugeiconsIcon
								icon={ArrowRight01Icon}
								data-icon="inline-end"
								aria-hidden="true"
							/>
						</Button>
					{/if}
				</CardContent>
			</Card>
		{/if}

		{#if data.requests.length === 0}
			<Empty.Root class="rounded-xl border border-dashed border-border bg-card py-12">
				<Empty.Header>
					<Empty.Media variant="icon">
						<HugeiconsIcon icon={Briefcase01Icon} aria-hidden="true" />
					</Empty.Media>
					<Empty.Title>No external internship requests yet</Empty.Title>
					<Empty.Description>
						{#if blocked}
							Your ongoing placement blocks a new registration. Your history will appear
							here after placement activity.
						{:else}
							Search verified companies or propose the company that accepted you, then
							track verification and adviser review in one place.
						{/if}
					</Empty.Description>
				</Empty.Header>
				{#if data.ongoingRequest === null && !blocked}
					<Empty.Content>
						<Button href="/student/external/new">
							Start new registration
							<HugeiconsIcon
								icon={ArrowRight01Icon}
								data-icon="inline-end"
								aria-hidden="true"
							/>
						</Button>
					</Empty.Content>
				{/if}
			</Empty.Root>
		{:else}
			<section aria-labelledby="external-history-heading">
				<div class="flex flex-wrap items-end justify-between gap-2">
					<h2
						id="external-history-heading"
						class="text-sm font-semibold tracking-wide text-muted-foreground uppercase"
					>
						Your registrations
					</h2>
					<p class="text-xs text-muted-foreground">
						Newest first · {data.requests.length}
						{data.requests.length === 1 ? "request" : "requests"}
					</p>
				</div>

				<ul class="mt-2 flex flex-col gap-3">
					{#each data.requests as request (request.slug)}
						{@const status = externalStatusMeta(request.status)}
						{@const next = nextStepFor({
							companyReviewStatus: request.companyReviewStatus,
							status: request.status,
						})}
						{@const review = companyReviewMeta(request.companyReviewStatus)}
						<li>
							<a
								href={resolve(toAppPath(`/student/external/${encodeURIComponent(request.slug)}`))}
								class="block rounded-xl border border-border bg-card p-4 outline-none transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
							>
								<div class="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
									<div class="flex min-w-0 flex-1 items-start gap-3">
										<EmployerMark name={request.companyName} />
										<div class="min-w-0">
											<h3 class="truncate text-[17px] leading-snug font-semibold text-foreground">
												{request.companyName}
											</h3>
											<p class="mt-0.5 text-sm text-muted-foreground">
												{request.positionTitle}
											</p>
											<div class="mt-2 flex flex-wrap items-center gap-2">
												<StatusBadge label={status.label} tone={status.tone} />
												{#if request.status !== "draft" && request.status !== "withdrawn"}
													<StatusBadge label={review.label} tone={review.tone} />
												{/if}
											</div>
										</div>
									</div>
									<HugeiconsIcon
										icon={ArrowRight01Icon}
										class="mt-1 hidden size-4 shrink-0 text-muted-foreground sm:block"
										aria-hidden="true"
									/>
								</div>

								<div class="mt-3 grid gap-2 border-t border-border pt-3 text-sm sm:grid-cols-2">
									<div class="flex items-start gap-2">
										<HugeiconsIcon
											icon={Clock01Icon}
											class="mt-0.5 size-4 shrink-0 text-muted-foreground"
											aria-hidden="true"
										/>
										<p class="text-muted-foreground">
											{#if request.submittedAt}
												Submitted {formatStudentDateTime(request.submittedAt)}
											{:else}
												Updated {formatStudentDate(request.updatedAt)}
											{/if}
										</p>
									</div>
									<div class="flex items-start gap-2">
										<HugeiconsIcon
											icon={Building03Icon}
											class="mt-0.5 size-4 shrink-0 text-muted-foreground"
											aria-hidden="true"
										/>
										<p class="min-w-0 text-foreground">
											<span class="font-medium">{next.actor}</span>
											<span class="text-muted-foreground"> — {next.action}</span>
										</p>
									</div>
								</div>
							</a>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	{/if}
</div>
