<script lang="ts">
	import { untrack } from "svelte";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import { formatStudentDate } from "#lib/features/student/format.ts";

	import {
		allowanceSummary,
		formatPhilippineDateTime
	} from "#lib/features/student/recruitment/shared/format.ts";
	import type { OfferComparePageData } from "./types.ts";
	import {
		offerPayLabel,
		offerStatusLabel,
		offerStatusTone
	} from "./view.ts";

	interface Props {
		data: OfferComparePageData;
	}

	let { data }: Props = $props();

	let selected = $state<string[]>(
		untrack(() => (data.kind === "ready" ? data.selected.slice(0, 3) : []))
	);

	const toggle = (offerId: string, checked: boolean) => {
		if (checked) {
			if (!selected.includes(offerId)) {
				selected = [...selected, offerId];
			}

			return;
		}

		selected = selected.filter((id) => id !== offerId);
	};
</script>

<div class="flex min-w-0 flex-col gap-5">
	<PageHeader
		title="Compare offers"
		description="Compare up to three offers by role, applied and offered location, schedule, allowance, expected start, exact response deadline and outcome."
	>
		<Button href="/student/applications?tab=offers" variant="outline">
			<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
			Back to offers
		</Button>
	</PageHeader>

	{#if data.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load the offer comparison"
			description={data.message}
			href="/student/offers/compare"
			actionLabel="Try again"
		/>
	{:else if data.allOffers.length === 0}
		<FeedbackState
			kind="empty"
			title="No offers to compare yet"
			description="When an employer sends you an offer it appears here for comparison."
			href="/student/applications"
			actionLabel="My applications"
		/>
	{:else}
		<form
			method="GET"
			action="/student/offers/compare"
			class="rounded-xl border border-border bg-card p-4"
		>
			<Field.FieldSet>
				<Field.FieldLegend variant="legend">Choose up to 3 offers</Field.FieldLegend>
				<Field.FieldDescription>
					Selected offers stay in the page address so you can bookmark or share the comparison. Clear a checkbox to remove an offer.
				</Field.FieldDescription>
				<Field.FieldGroup class="mt-2 gap-2">
					{#each data.allOffers as offer (offer.id)}
						{@const id = `compare-${offer.id}`}
						<Field.Field orientation="horizontal" class="items-start rounded-lg border border-border bg-background p-3">
							<Checkbox
								{id}
								checked={selected.includes(offer.id)}
								onCheckedChange={(checked) => toggle(offer.id, checked === true)}
							/>
							<Field.FieldLabel for={id} class="min-w-0 flex-1 flex-col items-start gap-0.5 font-normal">
								<span class="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
									<span>{offer.role}</span>
									<StatusBadge label={offerStatusLabel(offer.status)} tone={offerStatusTone(offer.status)} />
								</span>
								<span class="text-xs text-muted-foreground">
									{offer.companyName} · Respond by {formatPhilippineDateTime(offer.responseDeadline)}
								</span>
							</Field.FieldLabel>
						</Field.Field>
					{/each}
				</Field.FieldGroup>
			</Field.FieldSet>

			<input type="hidden" name="offers" value={selected.join(",")} />
			<div class="mt-4 flex flex-wrap items-center gap-3">
				<Button type="submit" disabled={selected.length === 0} class="min-h-9">
					Compare selected offers
				</Button>
				<span class="text-xs text-muted-foreground">
					{selected.length} of 3 selected
				</span>
				{#if selected.length > 3}
					<span class="text-xs font-medium text-destructive">
						Remove an offer to compare at most 3.
					</span>
				{/if}
			</div>
		</form>

		{#if data.errorMessage}
			<Alert.Root variant="destructive">
				<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
				<Alert.Title>We could not compare these offers</Alert.Title>
				<Alert.Description>{data.errorMessage}</Alert.Description>
			</Alert.Root>
		{/if}

		{#if data.offers.length === 0}
			<FeedbackState
				kind="empty"
				title="Choose offers to compare"
				description="Select up to three offers above and submit the comparison."
			/>
		{:else}
			<div
				class="max-w-full min-w-0 overflow-x-auto rounded-xl border border-border bg-card"
				role="region"
				aria-label="Offer comparison table"
			>
				<table class="w-full min-w-[760px] border-collapse text-left text-sm">
					<thead>
						<tr class="border-b border-border">
							<th
								scope="col"
								class="sticky left-0 z-10 w-36 bg-card px-4 py-3 text-xs font-semibold text-muted-foreground"
							>
								Field
							</th>
							{#each data.offers as offer (offer.id)}
								<th scope="col" class="min-w-52 px-4 py-3 align-top">
									<span class="block text-sm font-semibold text-foreground">{offer.role}</span>
									<span class="mt-0.5 block text-xs font-normal text-muted-foreground">
										{offer.companyName}
									</span>
								</th>
							{/each}
						</tr>
					</thead>
					<tbody>
						<tr class="border-b border-border">
							<th scope="row" class="sticky left-0 z-10 bg-card px-4 py-3 text-xs font-medium text-muted-foreground">
								Status
							</th>
							{#each data.offers as offer (offer.id)}
								<td class="px-4 py-3">
									<StatusBadge label={offerStatusLabel(offer.status)} tone={offerStatusTone(offer.status)} />
								</td>
							{/each}
						</tr>
						<tr class="border-b border-border">
							<th scope="row" class="sticky left-0 z-10 bg-card px-4 py-3 text-xs font-medium text-muted-foreground">
								Role
							</th>
							{#each data.offers as offer (offer.id)}
								<td class="px-4 py-3 font-medium text-foreground">{offer.role}</td>
							{/each}
						</tr>
						<tr class="border-b border-border">
							<th scope="row" class="sticky left-0 z-10 bg-card px-4 py-3 text-xs font-medium text-muted-foreground">
								Applied location
							</th>
							{#each data.offers as offer (offer.id)}
								<td class="px-4 py-3 text-foreground">{offer.appliedLocation}</td>
							{/each}
						</tr>
						<tr class="border-b border-border">
							<th scope="row" class="sticky left-0 z-10 bg-card px-4 py-3 text-xs font-medium text-muted-foreground">
								Offered location
							</th>
							{#each data.offers as offer (offer.id)}
								<td class="px-4 py-3 text-foreground">
									{offer.offeredLocation}
									{#if offer.alternateLocation}
										<span class="block text-xs text-muted-foreground">Alternate branch · separate consent required</span>
									{/if}
								</td>
							{/each}
						</tr>
						<tr class="border-b border-border">
							<th scope="row" class="sticky left-0 z-10 bg-card px-4 py-3 text-xs font-medium text-muted-foreground">
								Outcome
							</th>
							{#each data.offers as offer (offer.id)}
								<td class="px-4 py-3 text-foreground">
									{offerStatusLabel(offer.status)}
									{#if offer.withdrawnReason}
										<span class="block text-xs text-muted-foreground">Reason: {offer.withdrawnReason}</span>
									{/if}
									{#if offer.declineReason}
										<span class="block text-xs text-muted-foreground">Reason: {offer.declineReason}</span>
									{/if}
								</td>
							{/each}
						</tr>
						<tr class="border-b border-border">
							<th scope="row" class="sticky left-0 z-10 bg-card px-4 py-3 text-xs font-medium text-muted-foreground">
								Schedule
							</th>
							{#each data.offers as offer (offer.id)}
								<td class="px-4 py-3 text-foreground">{offer.schedule ?? "Not stated"}</td>
							{/each}
						</tr>
						<tr class="border-b border-border">
							<th scope="row" class="sticky left-0 z-10 bg-card px-4 py-3 text-xs font-medium text-muted-foreground">
								Allowance
							</th>
							{#each data.offers as offer (offer.id)}
								<td class="px-4 py-3 text-foreground">
									{offerPayLabel(
										allowanceSummary(offer.allowanceCentavos, offer.allowanceContext),
										offer.allowanceCentavos
									)}
								</td>
							{/each}
						</tr>
						<tr class="border-b border-border">
							<th scope="row" class="sticky left-0 z-10 bg-card px-4 py-3 text-xs font-medium text-muted-foreground">
								Expected start
							</th>
							{#each data.offers as offer (offer.id)}
								<td class="px-4 py-3 text-foreground">{formatStudentDate(offer.expectedStartDate)}</td>
							{/each}
						</tr>
						<tr>
							<th scope="row" class="sticky left-0 z-10 bg-card px-4 py-3 text-xs font-medium text-muted-foreground">
								Response deadline
							</th>
							{#each data.offers as offer (offer.id)}
								<td class="px-4 py-3 font-medium text-foreground">
									{formatPhilippineDateTime(offer.responseDeadline)}
								</td>
							{/each}
						</tr>
					</tbody>
				</table>
			</div>
		{/if}
	{/if}
</div>
