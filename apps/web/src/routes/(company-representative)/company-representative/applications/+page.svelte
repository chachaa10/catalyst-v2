<script lang="ts">
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import PageHeader from "#lib/components/shared/page-header.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import ApplicationsPage from "#lib/features/applications/company/applications-page.svelte";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Applications · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Applicant review"
		description="Opening an application marks it read. Status changes happen only through an explicit decision."
	>
		<Button href="/company-representative/postings" variant="outline">
			<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
			Internship postings
		</Button>
	</PageHeader>

	<ApplicationsPage {data} {form} />
</div>
