<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { useQueryClient } from "@tanstack/svelte-query";
  import type { QueryKey } from "@tanstack/svelte-query";

  import { Button } from "#lib/components/ui/button/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";

  import { closePostingDraftSchema } from "./schemas.js";
  import type { EmployerScope } from "@/routes/(employer)/employer/employer-scope.js";
  import { employerBody, employerWrite } from "@/routes/(employer)/employer/employer-query.js";
  import type { EmployerFailure } from "@/routes/(employer)/employer/employer-query.js";
  import type { PageProps } from "./$types";

  type PostingData = PageProps["data"]["postings"];

  let {
    postingId,
    queryKey,
    scope,
  }: {
    postingId: string;
    queryKey: QueryKey;
    scope: EmployerScope;
  } = $props();

  const hasFailure = (result: {
    ok: boolean;
    failure?: EmployerFailure;
  }): result is { ok: false; failure: EmployerFailure } =>
    !result.ok && result.failure !== undefined;

  const client = useQueryClient();
  let problem = $state("");

  const isClosedPosting = (
    value: unknown
  ): value is { id: string; status: "closed" } =>
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "status" in value &&
    value.status === "closed";

  const closeForm = createForm(() => ({
    defaultValues: { postingId, reason: "" },
    onSubmit: async ({ value }) => {
      problem = "";

      const result = await employerWrite<PostingData>({
        action: "close",
        body: employerBody(scope, {
          postingId: value.postingId,
          reason: value.reason.trim(),
        }),
        client,
        optimistic: (current) => {
          if (!current.ok) {
            return current;
          }

          return {
            ok: true as const,
            value: current.value.map((row) =>
              row.id === value.postingId ? { ...row, status: "closed" as const } : row
            ),
          };
        },
        queryKey,
        reconcile: (snapshot, raw) => {
          const saved: unknown = raw.data;

          if (!isClosedPosting(saved) || !snapshot.ok) {
            return snapshot;
          }

          return {
            ok: true as const,
            value: snapshot.value.map((row) =>
              row.id === saved.id ? { ...row, status: saved.status } : row
            ),
          };
        },
      });

      if (hasFailure(result)) {
        problem = result.failure.error;
      }
    },
    validators: { onSubmit: closePostingDraftSchema },
  }));

  const submitting = closeForm.useSelector((state) => state.isSubmitting);
</script>

<form
  action="?/close"
  class="flex flex-wrap items-end gap-2"
  method="POST"
  novalidate
  onsubmit={(event) => {
    event.preventDefault();
    if (!submitting.current && !closeForm.state.isSubmitting) {
      void closeForm.handleSubmit();
    }
  }}
>
  <input name="assignment" type="hidden" value={scope.assignmentId} />
  <input name="company" type="hidden" value={scope.companyId} />
  <closeForm.Field name="reason">
    {#snippet children(field)}
      <div class="grid gap-1.5">
        <Label for={`close-${postingId}`}>Close reason</Label>
        <Input
          class="w-56"
          id={`close-${postingId}`}
          name={field.name}
          onblur={field.handleBlur}
          oninput={(event) => field.handleChange(event.currentTarget.value)}
          value={field.state.value}
        />
      </div>
    {/snippet}
  </closeForm.Field>
  <input name="postingId" type="hidden" value={postingId} />
  <Button disabled={submitting.current} size="sm" type="submit" variant="outline">
    {submitting.current ? "Closing…" : "Close"}
  </Button>
  {#if problem}
    <p class="w-full text-[13px] font-medium text-destructive" role="alert">{problem}</p>
  {/if}
</form>
