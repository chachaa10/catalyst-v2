<script lang="ts">
  import ArrowRightIcon from "@lucide/svelte/icons/arrow-right";

  import {
    Banner,
    NoticeCard,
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

  let { data }: PageProps = $props();

  const company = $derived(data.company.ok ? data.company.value : null);
  const postings = $derived(data.postings.ok ? data.postings.value : []);
  const applications = $derived(
    data.applications.ok ? data.applications.value : []
  );
  const placements = $derived(
    data.placements.ok ? data.placements.value : []
  );

  const openApplications = $derived(
    applications.filter(
      (row) => !["rejected", "withdrawn", "accepted"].includes(row.status)
    )
  );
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
      value={String(postings.filter((row) => row.status === "published").length)}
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
        applications.filter((row) => row.offerStatus === "open").length
      )}
    />
    <SummaryCard hint="Students the school cleared." label="Hosted students" value={String(placements.length)} />
  </div>

  <NoticeCard
    links={{
      "application": { href: "/employer/applications", label: "Open the application queue" },
      "offer": { href: "/employer/applications", label: "Open the application queue" },
      "company_document": { href: "/employer/company", label: "Open the company record" },
    }}
    markReadAction="?/markRead"
    notices={data.notices}
    title="Notices"
    unread={data.counts.unread}
  />

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Latest applications</CardTitle>
      <CardDescription>
        Give the first useful response within five school days. Opening a row does not count.
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-3">
      {#if !data.applications.ok}
        <Banner description={data.applications.failure.message} tone="warning" />
      {:else if applications.length === 0}
        <p class="text-sm text-muted-foreground">No application yet.</p>
      {:else}
        {#each applications.slice(0, 5) as application (application.applicationId)}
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
