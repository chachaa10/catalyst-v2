<script lang="ts">
  import { goto } from "$app/navigation";
  import { createForm } from "@tanstack/svelte-form";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";
  import { untrack } from "svelte";

  import {
    Banner,
    EmptyState,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js";
  import type { StatusTone } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { formatManilaDate } from "#lib/ojt/manila.js";

  import type { PageProps } from "./$types";
  import { employerOptions } from "@/routes/(employer)/employer/employer-query.js";

  let { data }: PageProps = $props();

  const client = useQueryClient();

  const options = $derived(
    employerOptions({
      client,
      initialData: { placements: data.placements, search: data.search },
      params: { search: data.search },
      parts: ["placements", data.search],
      scope: data.scope,
      url: "/employer/data/placements",
    })
  );

  const query = createQuery(() => options);

  const confirmed: {
    placements: PageProps["data"]["placements"];
    search: string;
  } = $derived(query.data ?? { placements: data.placements, search: data.search });

  const placements = $derived(
    confirmed.placements.ok ? confirmed.placements.value : []
  );

  const filterForm = createForm(() => ({
    defaultValues: { search: data.search },
    onSubmit: async ({ value }) => {
      const params = new URLSearchParams();

      if (value.search.trim()) {params.set("search", value.search.trim());}

      const search = params.toString();
      await goto(search ? `/employer/placements?${search}` : "/employer/placements");
    },
  }));

  $effect(() => {
    const {search} = data;
    untrack(() => filterForm.setFieldValue("search", search));
  });

  const toneByStatus = {
    active: "success",
    completed: "active",
  } as const satisfies Partial<Record<string, StatusTone>>;

  const toneFor = (status: string) =>
    status === "active" || status === "completed"
      ? (toneByStatus[status] satisfies StatusTone)
      : ("neutral" satisfies StatusTone);
</script>

<svelte:head>
  <title>Hosted students · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="The students the school placed at your company. Name, program, year level, and the placement dates only."
    title="Hosted students"
  />

  <p class="text-[13px] text-muted-foreground">
    Every row belongs to your company. Another company never reads these records.
  </p>

  <form
    action="/employer/placements"
    class="flex flex-wrap items-end gap-3"
    method="get"
    onsubmit={(event) => {
      event.preventDefault();
      void filterForm.handleSubmit();
    }}
  >
    <filterForm.Field name="search">
      {#snippet children(field)}
        <div class="grid gap-1.5">
          <Label for="hosted-search">Search</Label>
          <Input
            class="w-full sm:w-64"
            id="hosted-search"
            name={field.name}
            onblur={field.handleBlur}
            oninput={(event) => field.handleChange(event.currentTarget.value)}
            placeholder="Student or program"
            type="search"
            value={field.state.value}
          />
        </div>
      {/snippet}
    </filterForm.Field>
    <Button type="submit" variant="outline">Search</Button>
  </form>

  {#if query.isRefetchError}
    <Banner
      description="The hosted students could not refresh. Reopen the hosted students to check the list."
      title="The refresh failed"
      tone="warning"
    />
  {/if}

  {#if "failure" in confirmed.placements}
    <Banner
      description={confirmed.placements.failure.message}
      title="The hosted students are not available"
      tone="warning"
    />
  {:else if placements.length === 0}
    <EmptyState
      description={confirmed.search
        ? "No student at your company matches this search."
        : "A student appears here after the adviser clears the folder and the placement starts."}
      title={confirmed.search ? "No match" : "No student yet"}
    />
  {:else}
    <div class="grid gap-3">
      {#each placements as placement (placement.id)}
        <Card>
          <CardHeader class="gap-1">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0">
                <CardTitle class="text-base font-semibold">
                  {placement.studentName}
                </CardTitle>
                <CardDescription>
                  {placement.programCode.toUpperCase()} · year {placement.yearLevel}
                </CardDescription>
              </div>
              <StatusBadge label={placement.status} tone={toneFor(placement.status)} />
            </div>
          </CardHeader>
          <CardContent class="grid gap-1 text-[13px] text-muted-foreground">
            <p>
              {formatManilaDate(placement.startedAt)} to
              {formatManilaDate(placement.endsAt)}
            </p>
            <p>
              Supervisor:
              {placement.supervisorName ?? "Not named yet"}
            </p>
            <p>{placement.companyName}</p>
          </CardContent>
        </Card>
      {/each}
    </div>
  {/if}

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">The supervisor and the evaluation</CardTitle>
      <CardDescription>
        The supervisor signs each printed weekly report. After the adviser signs the PEF,
        the supervisor evaluates the student and signs the same form on paper.
      </CardDescription>
    </CardHeader>
    <CardContent>
      <p class="text-[13px] leading-5 text-muted-foreground">
        Catalyst holds no company evaluation of its own, and this screen shows no hours.
        The adviser records the hours from the signed reports, and the school keeps the
        signed evaluation.
      </p>
    </CardContent>
  </Card>
</div>
