<script lang="ts">
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import PageHeader from "#lib/components/shared/page-header.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import ApplicationDetailPage from "#lib/features/company/applications/application-detail-page.svelte";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();

	const application = $derived(data.application);
</script>

<svelte:head>
	<title>{data.application.postingTitle} · Applicant · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title={application.studentName}
		description={`${application.postingTitle} · ${application.companyName}${application.branchName ? ` · ${application.branchName}` : ""}`}
	>
		{#if !application.accessRevoked}
			<Button
				href={`/company-representative/inbox?about=internship_application:${encodeURIComponent(application.applicationId)}`}
				variant="outline"
			>
				Open conversation
			</Button>
		{/if}
		<Button
			href={`/company-representative/applications?postingId=${encodeURIComponent(application.postingId)}`}
			variant="outline"
		>
			<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
			Back to applications
		</Button>
	</PageHeader>

	<ApplicationDetailPage {data} {form} />
</div>
