<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { removeHolidaySchema } from "@catalyst-v2/core/academics/contract";

  import { Button } from "#lib/components/ui/button/index.js";

  let { id, assignment, disabled, onRemove }: {
    id: string;
    assignment: string;
    disabled: boolean;
    onRemove: (id: string) => Promise<void>;
  } = $props();

  const removeForm = createForm(() => ({
    defaultValues: { id },
    onSubmit: ({ value }) => onRemove(value.id),
    validators: { onSubmit: removeHolidaySchema },
  }));
</script>

<form action="?/remove" method="post" onsubmit={(event) => {
  event.preventDefault();
  if (!disabled && !removeForm.state.isSubmitting) {
    void removeForm.handleSubmit();
  }
}}>
  <input name="id" type="hidden" value={id} />
  <input name="assignment" type="hidden" value={assignment} />
  <Button {disabled} size="sm" type="submit" variant="ghost">Remove</Button>
</form>
