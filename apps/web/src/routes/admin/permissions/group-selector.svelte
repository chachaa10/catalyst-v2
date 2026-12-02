<script lang="ts">
  import { goto } from "$app/navigation";
  import { createForm } from "@tanstack/svelte-form";

  import { Button } from "#lib/components/ui/button/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import {
    NativeSelect,
    NativeSelectOptGroup,
    NativeSelectOption,
  } from "#lib/components/ui/native-select/index.js";

  import type { PageProps } from "./$types";

  interface Props {
    groups: PageProps["data"]["groups"];
    view: string;
  }

  let { groups, view }: Props = $props();

  const groupForm = createForm(() => ({
    defaultValues: { view },
    onSubmit: async ({ value }) => {
      await goto(`/admin/permissions?view=${encodeURIComponent(value.view)}`);
    },
  }));
</script>

<form
  action="/admin/permissions"
  class="grid gap-3 sm:flex sm:items-end"
  method="get"
  onsubmit={(event) => {
    event.preventDefault();
    void groupForm.handleSubmit();
  }}
>
  <div class="grid w-full gap-2 sm:max-w-80">
    <Label for="matrix-view">Role or resource</Label>
    <groupForm.Field name="view">
      {#snippet children(field)}
        <NativeSelect
          class="h-12 w-full [&_select]:h-12"
          id="matrix-view"
          name={field.name}
          onchange={(event) => field.handleChange(event.currentTarget.value)}
          value={field.state.value}
        >
          {#each groups as option (option.label)}
            <NativeSelectOptGroup label={option.label}>
              {#each option.options as choice (choice.value)}
                <NativeSelectOption value={choice.value}>
                  {choice.label}
                </NativeSelectOption>
              {/each}
            </NativeSelectOptGroup>
          {/each}
        </NativeSelect>
      {/snippet}
    </groupForm.Field>
  </div>
  <Button class="min-h-12" type="submit">Show group</Button>
</form>
