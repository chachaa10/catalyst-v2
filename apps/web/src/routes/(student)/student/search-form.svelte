<script lang="ts">
  /** A GET form. Without JavaScript the browser posts it to `load` as before. */
  import { goto } from "$app/navigation";
  import { createForm } from "@tanstack/svelte-form";

  import { Button } from "#lib/components/ui/button/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";

  let {
    id,
    label = "Search",
    onSearch,
    placeholder,
    value,
  }: {
    id: string;
    label?: string;
    onSearch?: (term: string) => void;
    placeholder: string;
    value: string;
  } = $props();

  const searchForm = createForm(() => ({
    defaultValues: { search: value },
    onSubmit: async ({ value: values }) => {
      const term = values.search.trim();
      if (onSearch) {
        // The caller owns a scoped query and only changes the address.
        onSearch(term);
        const url = new URL(window.location.href);
        if (term.length > 0) {
          url.searchParams.set("search", term);
        } else {
          url.searchParams.delete("search");
        }
        window.history.replaceState(window.history.state, "", url.href);
        return;
      }
      const url = new URL(window.location.href);
      if (term.length > 0) {
        url.searchParams.set("search", term);
      } else {
        url.searchParams.delete("search");
      }
      await goto(url.href);
    },
  }));
</script>

<form
  class="flex flex-wrap items-end gap-3"
  method="get"
  role="search"
  onsubmit={(event) => {
    event.preventDefault();
    void searchForm.handleSubmit();
  }}
>
  <searchForm.Field name="search">
    {#snippet children(field)}
      <div class="grid gap-1.5">
        <Label for={id}>{label}</Label>
        <Input
          class="w-64"
          {id}
          name={field.name}
          {placeholder}
          type="search"
          value={field.state.value}
          onblur={field.handleBlur}
          oninput={(event) => field.handleChange(event.currentTarget.value)}
        />
      </div>
    {/snippet}
  </searchForm.Field>
  <Button type="submit" size="lg" variant="outline">Search</Button>
</form>
