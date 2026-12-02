<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { useQueryClient } from "@tanstack/svelte-query";
  import type { QueryKey } from "@tanstack/svelte-query";

  import { FileUpload } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";

  import type { EmployerScope } from "../employer-scope.js";
  import { employerWrite } from "../employer-query.js";

  let {
    action,
    buttonLabel,
    description,
    id,
    label,
    queryKey,
    scope,
  }: {
    action: string;
    buttonLabel: string;
    description: string;
    id: string;
    label: string;
    queryKey: QueryKey;
    scope: EmployerScope;
  } = $props();

  const client = useQueryClient();
  let file = $state<File | null>(null);
  let message = $state("");
  let problem = $state("");

  const uploadForm = createForm(() => ({
    defaultValues: { file: null as File | null },
    onSubmit: async () => {
      if (!file) {
        problem = "Choose a PDF file first.";
        return;
      }
      problem = "";
      message = "";
      const body = new FormData();
      body.set("assignment", scope.assignmentId);
      body.set("company", scope.companyId);
      body.set("file", file);
      const result = await employerWrite({
        action,
        body,
        client,
        queryKey,
      });
      if (result.ok) {
        message = result.outcome.message ?? "The evidence was sent.";
        file = null;
        return;
      }
      problem = "transport" in result
        ? "The result is unknown. Open the company record again."
        : result.failure.error;
    },
  }));
  const submitting = uploadForm.useSelector((state) => state.isSubmitting);
</script>

<form
  action="?/{action}"
  class="grid gap-3"
  enctype="multipart/form-data"
  method="POST"
  onsubmit={(event) => {
    event.preventDefault();
    if (!submitting.current) {
      void uploadForm.handleSubmit();
    }
  }}
>
  <input name="assignment" type="hidden" value={scope.assignmentId} />
  <input name="company" type="hidden" value={scope.companyId} />
  <FileUpload
    {description}
    {id}
    {label}
    name="file"
    bind:value={file}
  />
  <div class="flex justify-end">
    <Button
      class="w-full sm:w-auto"
      disabled={submitting.current}
      type="submit"
      variant="outline"
    >
      {submitting.current ? "Sending…" : buttonLabel}
    </Button>
  </div>
  {#if message}
    <p class="text-[13px] font-medium text-success" role="status">{message}</p>
  {/if}
  {#if problem}
    <p class="text-[13px] font-medium text-destructive" role="alert">{problem}</p>
  {/if}
</form>
