<script lang="ts">
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import {
		Card,
		CardContent,
		CardHeader,
	} from "#lib/components/ui/card/index.js";

	import { formatPhilippineDateTime } from "#lib/features/student/recruitment/shared/format.ts";

	import type { ApplicationComparePageData } from "./types.ts";
	import { outcomeLabel, outcomeTone } from "./view.ts";

	interface Props {
		data: ApplicationComparePageData;
	}

	let { data }: Props = $props();

	let selectedIds = $derived([...data.selectedIds]);

	const toggle = (id: string, checked: boolean) => {
		if (checked) {
			if (selectedIds.length >= 3 || selectedIds.includes(id)) {
				return;
			}

			selectedIds = [...selectedIds, id];

			return;
		}

		selectedIds = selectedIds.filter((value) => value !== id);
	};

	const backHref = $derived(
		data.postingId.length > 0
			? `/company-representative/applications?postingId=${encodeURIComponent(data.postingId)}`
			: "/company-representative/applications"
	);
</script>

<div class="flex flex-col gap-5">
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div>
			<h2 class="text-2xl leading-8 font-semibold">Compare candidates</h2>
			<p class="mt-1 text-sm text-muted-foreground">
				Compare up to 3 applicants for one posting using shared facts only. No rankings are shown.
			</p>
		</div>
		<Button href={backHref} variant="outline">
			<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
			Back to applications
		</Button>
	</div>

	{#if data.error}
		<Alert.Root>
			<Alert.Title>Choose candidates to compare</Alert.Title>
			<Alert.Description>{data.error}</Alert.Description>
		</Alert.Root>
	{/if}

	{#if data.candidates.length > 0}
		<Card>
			<CardHeader>
				<h3 class="text-base font-semibold">Select up to 3 candidates</h3>
			</CardHeader>
			<CardContent>
				<form method="GET" action="/company-representative/applications/compare" class="flex flex-col gap-3">
					<input type="hidden" name="postingId" value={data.postingId} />
					<ul class="flex flex-col gap-2">
						{#each data.candidates as candidate (candidate.applicationId)}
							{@const checked = selectedIds.includes(candidate.applicationId)}
							<li>
								<label class="flex items-start gap-3 rounded-lg border border-border bg-background p-3">
									<input
										type="checkbox"
										name="applicationId"
										value={candidate.applicationId}
										{checked}
										disabled={!checked && selectedIds.length >= 3}
										onchange={(event) =>
											toggle(
												candidate.applicationId,
												event.currentTarget.checked
											)}
									/>
									<span class="min-w-0">
										<span class="block text-sm font-medium">{candidate.studentName}</span>
										<span class="block text-xs text-muted-foreground">
											Attempt {candidate.attemptNumber} · {outcomeLabel(candidate.outcome)} · {candidate.programCode} · Year {candidate.yearLevel}
										</span>
									</span>
								</label>
							</li>
						{/each}
					</ul>
					<div>
						<Button type="submit" disabled={selectedIds.length === 0}>
							Compare selected ({selectedIds.length})
						</Button>
					</div>
				</form>
			</CardContent>
		</Card>
	{/if}

	{#if data.applications.length > 0}
		<div class="overflow-x-auto">
			<table class="w-full min-w-[720px] border-collapse text-left text-sm">
				<caption class="sr-only">Factual comparison of selected applicants</caption>
				<thead>
					<tr class="border-b border-border">
						<th scope="col" class="w-44 py-2 pr-3 align-top text-xs font-medium text-muted-foreground">Fact</th>
						{#each data.applications as application (application.applicationId)}
							<th scope="col" class="min-w-56 py-2 pr-3 align-top">
								<span class="block text-sm font-semibold">{application.studentName}</span>
								<StatusBadge
									label={outcomeLabel(application.outcome)}
									tone={outcomeTone(application.outcome)}
								/>
							</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					<tr class="border-b border-border align-top">
						<th scope="row" class="py-2 pr-3 font-medium text-muted-foreground">Program and year</th>
						{#each data.applications as application (application.applicationId)}
							<td class="py-2 pr-3">
								{application.applicant.programCode} · {application.applicant.programName} · Year {application.applicant.yearLevel}
							</td>
						{/each}
					</tr>
					<tr class="border-b border-border align-top">
						<th scope="row" class="py-2 pr-3 font-medium text-muted-foreground">Required hours</th>
						{#each data.applications as application (application.applicationId)}
							<td class="py-2 pr-3">
								{application.applicant.requiredHours === null ? "Not stated" : `${application.applicant.requiredHours} hours`}
							</td>
						{/each}
					</tr>
					<tr class="border-b border-border align-top">
						<th scope="row" class="py-2 pr-3 font-medium text-muted-foreground">Branch</th>
						{#each data.applications as application (application.applicationId)}
							<td class="py-2 pr-3">{application.branchName ?? "Not stated"}</td>
						{/each}
					</tr>
					<tr class="border-b border-border align-top">
						<th scope="row" class="py-2 pr-3 font-medium text-muted-foreground">Listed skills</th>
						{#each data.applications as application (application.applicationId)}
							<td class="py-2 pr-3">
								{#if application.accessRevoked}
									Not available
								{:else if application.applicant.skills.length === 0}
									No skills listed
								{:else}
									{application.applicant.skills.length} listed: {application.applicant.skills.join(", ")}
								{/if}
							</td>
						{/each}
					</tr>
					<tr class="border-b border-border align-top">
						<th scope="row" class="py-2 pr-3 font-medium text-muted-foreground">Matched required skills</th>
						{#each data.applications as application (application.applicationId)}
							<td class="py-2 pr-3">
								{application.applicant.matchedRequiredSkills.length === 0
									? "None matched"
									: application.applicant.matchedRequiredSkills.join(", ")}
							</td>
						{/each}
					</tr>
					<tr class="border-b border-border align-top">
						<th scope="row" class="py-2 pr-3 font-medium text-muted-foreground">Matched preferred skills</th>
						{#each data.applications as application (application.applicationId)}
							<td class="py-2 pr-3">
								{application.applicant.matchedPreferredSkills.length === 0
									? "None matched"
									: application.applicant.matchedPreferredSkills.join(", ")}
							</td>
						{/each}
					</tr>
					<tr class="border-b border-border align-top">
						<th scope="row" class="py-2 pr-3 font-medium text-muted-foreground">Application message</th>
						{#each data.applications as application (application.applicationId)}
							<td class="py-2 pr-3">
								{#if application.accessRevoked}
									Not available
								{:else if application.coverNote && application.coverNote.trim().length > 0}
									<span class="whitespace-pre-line">{application.coverNote}</span>
								{:else}
									No message
								{/if}
							</td>
						{/each}
					</tr>
					<tr class="border-b border-border align-top">
						<th scope="row" class="py-2 pr-3 font-medium text-muted-foreground">Submitted files</th>
						{#each data.applications as application (application.applicationId)}
							<td class="py-2 pr-3">
								{#if application.accessRevoked}
									Not available
								{:else if application.documents.length === 0}
									No files recorded
								{:else}
									<ul class="flex flex-col gap-1">
										{#each application.documents as document (document.id + document.kind)}
											<li>
												<Button href={document.downloadHref} variant="outline" size="sm" class="min-h-9">
													{document.label}: {document.fileName}
												</Button>
											</li>
										{/each}
									</ul>
								{/if}
							</td>
						{/each}
					</tr>
					<tr class="border-b border-border align-top">
						<th scope="row" class="py-2 pr-3 font-medium text-muted-foreground">Submitted</th>
						{#each data.applications as application (application.applicationId)}
							<td class="py-2 pr-3">
								{formatPhilippineDateTime(application.submittedAt)} · Attempt {application.attemptNumber}
							</td>
						{/each}
					</tr>
					<tr class="align-top">
						<th scope="row" class="py-2 pr-3 font-medium text-muted-foreground">Actions</th>
						{#each data.applications as application (application.applicationId)}
							<td class="py-2 pr-3">
								<Button href={`/company-representative/applications/${application.applicationId}`} variant="outline" size="sm">
									Open application
								</Button>
							</td>
						{/each}
					</tr>
				</tbody>
			</table>
		</div>
	{/if}
</div>
