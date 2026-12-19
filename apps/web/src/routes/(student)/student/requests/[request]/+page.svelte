<script lang="ts">
	import type { RequestDetail } from "@catalyst-v2/core/requests";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import { requestFiltersHref } from "#lib/features/student/account/requests/helpers.ts";
	import RequestDetailView from "#lib/features/student/account/requests/request-detail.svelte";
	import WithdrawDialog from "#lib/features/student/account/requests/withdraw-dialog.svelte";
	import type { RequestActionData } from "#lib/features/student/account/requests/types.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const detail = $derived(data.detail.kind === "ready" ? data.detail.value : null);

	const actionForm = $derived(
		form === null || form === undefined
			? undefined
			: (form as unknown as RequestActionData)
	);

	const withdrawError = $derived(
		actionForm?.intent === "withdraw" ? actionForm.error : undefined
	);

	const titleOf = (value: RequestDetail) =>
		value.kind === "placement_change"
			? `${value.typeLabel} request`
			: "Account correction request";

	const descriptionOf = (value: RequestDetail) =>
		value.kind === "placement_change"
			? `${value.placement.companyName} · Reference ${value.slug}`
			: `Reference ${value.slug} · Admin decides protected changes`;

	const withdrawSubjectOf = (value: RequestDetail) =>
		value.kind === "placement_change"
			? `${value.typeLabel.toLowerCase()} request for ${value.placement.companyName}`
			: "account correction request";
</script>

<svelte:head>
	<title>{detail === null ? "Request" : titleOf(detail)} · Help and requests · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	{#if data.detail.kind === "ready" && detail}
		<PageHeader title={titleOf(detail)} description={descriptionOf(detail)}>
			<Button href={requestFiltersHref(data.filters)} variant="outline" class="min-h-11">
				Back to requests
			</Button>
			{#if detail.canWithdraw}
				<WithdrawDialog
					error={withdrawError}
					filters={data.filters}
					office={detail.office}
					subjectLabel={withdrawSubjectOf(detail)}
				/>
			{/if}
		</PageHeader>
		<RequestDetailView {detail} />
	{:else if data.detail.kind === "error"}
		<PageHeader
			title="Request"
			description="We could not load this request."
		/>
		<FeedbackState
			kind="error"
			title="We could not load this request"
			description={data.detail.message}
			href={`/student/requests/${encodeURIComponent(data.reference)}`}
			actionLabel="Try again"
		/>
	{/if}
</div>
