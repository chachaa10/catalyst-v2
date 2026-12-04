<script lang="ts">
  import ArrowRightIcon from "@lucide/svelte/icons/arrow-right";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";
  import { z } from "zod";

  import {
    Banner,
    PageHeader,
    StatusBadge,
    SummaryCard,
  } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle
  } from "#lib/components/ui/card/index.js";
  import {
    applicationTone,
    companyTone,
    membershipTone,
    statusLabel
  } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";
  import EmployerNotices from "./employer-notices.svelte";
  import { employerOptions } from "./employer-query.js";

  let { data, form }: PageProps = $props();

  const client = useQueryClient();
  const scope = $derived(data.scope);

  const postingOptions = $derived(
    employerOptions({
      client,
      initialData: data.postings,
      params: { search: "" },
      parts: ["postings", ""],
      scope,
      url: "/employer/data/postings",
    })
  );

  const applicationOptions = $derived(
    employerOptions({
      client,
      initialData: data.applications,
      params: {},
      parts: ["applications", "", ""],
      scope,
      url: "/employer/data/applications",
    })
  );

  const placementOptions = $derived(
    employerOptions({
      client,
      initialData: data.placements,
      params: { search: "" },
      parts: ["placements", ""],
      scope,
      url: "/employer/data/placements",
    })
  );

  const postingQuery = createQuery(() => postingOptions);
  const applicationQuery = createQuery(() => applicationOptions);
  const placementQuery = createQuery(() => placementOptions);

  const postings: PageProps["data"]["postings"] = $derived(
    postingQuery.data ?? data.postings
  );

  const applications: PageProps["data"]["applications"] = $derived(
    applicationQuery.data ?? data.applications
  );

  const placements: PageProps["data"]["placements"] = $derived(
    placementQuery.data ?? data.placements
  );

  const company = $derived(data.company.ok ? data.company.value : null);
  const postingRows = $derived(postings.ok ? postings.value : []);
  const applicationRows = $derived(applications.ok ? applications.value : []);
  const placementRows = $derived(placements.ok ? placements.value : []);

  const openApplications = $derived(
    applicationRows.filter(
      (row) => !["rejected", "withdrawn", "accepted"].includes(row.status)
    )
  );

  const actionForm = $derived(form ?? {});

  const noticesFeedback = $derived.by(() => {
    if (!("outcome" in actionForm)) {
      return "";
    }

    const outcomeSchema = z.object({ message: z.string() }).loose();
    const parsed = outcomeSchema.safeParse(actionForm.outcome);

    return parsed.success ? parsed.data.message : "";
  });
</script>

<svelte:head>
  <title>Employer dashboard · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Post an opening, answer each application, and keep the placement record. The adviser clears the student, not the company."
    title="Employer workspace"
  >
    {#snippet actions()}
      <Button href="/employer/applications">
        Answer the applications
        <ArrowRightIcon class="size-4" aria-hidden="true" />
      </Button>
    {/snippet}
  </PageHeader>

  {#if noticesFeedback}
    <Banner description={noticesFeedback} tone="success" />
  {/if}

  {#if !data.company.ok && data.company.failure.code === "VALIDATION"}
    <Banner
      description="Add the company details once. The Company Auditor then checks the registration and your authority."
      title="No company record yet"
      tone="info"
    />
    <Button href="/employer/company">Add the company</Button>
  {:else if !data.company.ok}
    <Banner
      description={data.company.failure.message}
      title="The company record is not available"
      tone="warning"
    />
  {:else if company}
    <Card>
      <CardHeader class="gap-2">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle class="text-lg font-semibold">{company.name}</CardTitle>
            <CardDescription>
              Company registration and representative access are separate checks.
            </CardDescription>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <StatusBadge
              label={`Company: ${statusLabel(company.status)}`}
              tone={companyTone[company.status]}
            />
            <StatusBadge
              label={`Access: ${statusLabel(company.membershipStatus)}`}
              tone={membershipTone[company.membershipStatus]}
            />
          </div>
        </div>
      </CardHeader>
      <CardContent class="space-y-3">
        {#if !company.canRecruit && company.blockedReason}
          <Banner description={company.blockedReason} tone="warning" />
        {/if}
        <Button href="/employer/company" variant="outline">Open the company record</Button>
      </CardContent>
    </Card>
  {/if}

  <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
    <SummaryCard
      hint="Postings that accept applications now."
      label="Published postings"
      value={String(postingRows.filter((row) => row.status === "published").length)}
    />
    <SummaryCard
      hint="No useful answer yet."
      label="Applications open"
      tone={openApplications.length > 0 ? "attention" : "neutral"}
      value={String(openApplications.length)}
    />
    <SummaryCard
      hint="Offers that wait for the student."
      label="Offers open"
      value={String(
        applicationRows.filter((row) => row.offerStatus === "open").length
      )}
    />
    <SummaryCard hint="Students the school cleared." label="Hosted students" value={String(placementRows.length)} />
  </div>

  <EmployerNotices
    counts={data.counts}
    links={{
      "application": { href: "/employer/applications", label: "Open the application queue" },
      "offer": { href: "/employer/applications", label: "Open the application queue" },
      "company_document": { href: "/employer/company", label: "Open the company record" },
    }}
    notices={data.notices}
    {scope}
  />

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Latest applications</CardTitle>
      <CardDescription>
        Give the first useful response within five school days. Opening a row does not count.
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-3">
      {#if !applications.ok}
        <Banner description={applications.failure.message} tone="warning" />
      {:else if applicationRows.length === 0}
        <p class="text-sm text-muted-foreground">No application yet.</p>
      {:else}
        {#each applicationRows.slice(0, 5) as application (application.applicationId)}
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3">
            <div class="min-w-0">
              <p class="text-sm font-semibold text-foreground">
                {application.studentName}
              </p>
              <p class="text-[13px] text-muted-foreground">
                {application.postingTitle} · {application.programCode.toUpperCase()}
              </p>
            </div>
            <div class="flex items-center gap-2">
              <StatusBadge
                label={statusLabel(application.status)}
                tone={applicationTone[application.status]}
              />
              <Button
                href={`/employer/applications/${application.applicationId}`}
                size="sm"
                variant="outline"
              >
                Open
              </Button>
            </div>
          </div>
        {/each}
      {/if}
    </CardContent>
  </Card>
</div>
