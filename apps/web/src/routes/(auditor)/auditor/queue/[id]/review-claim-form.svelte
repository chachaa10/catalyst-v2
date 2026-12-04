<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";

  import { LoadingButton } from "#lib/components/app/index.js";

  import type { ReviewScope } from "./review.js";
  import { claimSchema } from "./schema.js";

  let {
    caseId,
    disabled,
    onClaim,
    scope,
  }: {
    caseId: string;
    disabled: boolean;
    onClaim: () => Promise<boolean>;
    scope: ReviewScope;
  } = $props();

  const claimForm = createForm(() => ({
    defaultValues: { assignment: scope.assignmentId, requestId: caseId },
    onSubmit: () => onClaim(),
    validators: { onSubmit: claimSchema },
  }));

  const submitting = claimForm.useSelector((state) => state.isSubmitting);
</script>

<form
  action="?/claim"
  method="post"
  onsubmit={(event) => {
    event.preventDefault();
    if (!disabled && !claimForm.state.isSubmitting) {
      void claimForm.handleSubmit();
    }
  }}
>
  <input name="assignment" type="hidden" value={scope.assignmentId} />
  <input name="requestId" type="hidden" value={caseId} />
  <LoadingButton
    disabled={disabled || submitting.current}
    loading={submitting.current}
    loadingLabel="Claiming…"
    type="submit"
  >
    Claim the request
  </LoadingButton>
</form>
