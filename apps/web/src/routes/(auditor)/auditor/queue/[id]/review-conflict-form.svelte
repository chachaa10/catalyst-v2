<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";

  import { LoadingButton } from "#lib/components/app/index.js";

  import type { ReviewScope } from "./review.js";
  import { conflictSchema } from "./schema.js";

  let {
    caseId,
    disabled,
    onConflict,
    scope,
  }: {
    caseId: string;
    disabled: boolean;
    onConflict: () => Promise<boolean>;
    scope: ReviewScope;
  } = $props();

  const conflictForm = createForm(() => ({
    defaultValues: { assignment: scope.assignmentId, requestId: caseId },
    onSubmit: () => onConflict(),
    validators: { onSubmit: conflictSchema },
  }));

  const submitting = conflictForm.useSelector((state) => state.isSubmitting);
</script>

<form
  action="?/conflict"
  class="grid gap-3"
  method="post"
  onsubmit={(event) => {
    event.preventDefault();
    if (!disabled && !conflictForm.state.isSubmitting) {
      void conflictForm.handleSubmit();
    }
  }}
>
  <input name="assignment" type="hidden" value={scope.assignmentId} />
  <input name="requestId" type="hidden" value={caseId} />
  <p class="text-sm text-muted-foreground" id="conflict-help">
    If you declare a conflict, you lose access to this request and cannot claim it again.
  </p>
  <LoadingButton
    aria-describedby="conflict-help"
    class="justify-self-start"
    disabled={disabled || submitting.current}
    loading={submitting.current}
    loadingLabel="Saving…"
    type="submit"
    variant="outline"
  >
    Declare a conflict
  </LoadingButton>
</form>
