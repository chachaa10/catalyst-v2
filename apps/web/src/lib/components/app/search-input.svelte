<script lang="ts">
  import SearchIcon from "@lucide/svelte/icons/search";
  import XIcon from "@lucide/svelte/icons/x";
  import { onMount } from "svelte";

  import { Input } from "#lib/components/ui/input/index.js";
  import { cn } from "#lib/utils.js";

  let {
    value = $bindable(""),
    label = "Search",
    placeholder = "Search",
    delay = 300,
    onSearch,
    class: className,
  }: {
    value?: string;
    label?: string;
    placeholder?: string;
    delay?: number;
    onSearch?: (value: string) => void;
    class?: string;
  } = $props();

  let text = $state(value);
  let timer: ReturnType<typeof setTimeout> | undefined;

  onMount(() => () => clearTimeout(timer));

  const handleInput = (event: Event) => {
    const target = event.currentTarget;

    if (!(target instanceof HTMLInputElement)) {
      return;
    }

    text = target.value;
    clearTimeout(timer);
    timer = setTimeout(() => {
      value = text;
      onSearch?.(text);
    }, delay);
  };

  const clear = () => {
    clearTimeout(timer);
    text = "";
    value = "";
    onSearch?.("");
  };
</script>

<label class={cn("relative block", className)}>
  <span class="sr-only">{label}</span>
  <SearchIcon
    class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
    aria-hidden="true"
  />
  <Input
    type="search"
    {placeholder}
    value={text}
    oninput={handleInput}
    class="h-10 pr-9 pl-9"
  />
  {#if text}
    <button
      type="button"
      class="absolute top-1/2 right-1 grid size-8 -translate-y-1/2 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      aria-label="Clear search"
      title="Clear search"
      onclick={clear}
    >
      <XIcon class="size-4" aria-hidden="true" />
    </button>
  {/if}
</label>
