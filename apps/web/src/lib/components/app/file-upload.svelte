<script lang="ts">
  import CircleCheckIcon from "@lucide/svelte/icons/circle-check";
  import FileUpIcon from "@lucide/svelte/icons/file-up";
  import XIcon from "@lucide/svelte/icons/x";

  import { Button } from "#lib/components/ui/button/index.js";
  import { Progress } from "#lib/components/ui/progress/index.js";
  import { cn } from "#lib/utils.js";

  let {
    id,
    name,
    label,
    description,
    descriptionClass = "",
    accept = "application/pdf",
    maxSizeMb = 10,
    value = $bindable(null),
    progress = null,
    disabled = false,
    error = "",
    onSelect,
    class: className,
  }: {
    id: string;
    name: string;
    label: string;
    description?: string;
    descriptionClass?: string;
    accept?: string;
    maxSizeMb?: number;
    value?: File | null;
    progress?: number | null;
    disabled?: boolean;
    error?: string;
    onSelect?: (file: File | null) => void;
    class?: string;
  } = $props();

  let input = $state<HTMLInputElement | null>(null);
  let dragging = $state(false);
  let localError = $state("");

  const errorText = $derived(error || localError);
  const busy = $derived(progress !== null && progress !== undefined);

  const describedBy = $derived(
    [description ? `${id}-description` : "", errorText ? `${id}-error` : ""]
      .filter(Boolean)
      .join(" ") || undefined
  );

  const fileName = $derived(value?.name ?? "");

  const acceptLabel = $derived.by(() => {
    const clean = accept.toLowerCase();

    if (clean.includes("csv")) {
      return "CSV";
    }

    if (clean.includes("pdf")) {
      return "PDF";
    }

    return accept.replaceAll(".", "").toUpperCase();
  });

  const formatSize: (size: number) => string = (size) => {
    const mb = size / (1024 * 1024);

    return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.ceil(size / 1024)} KB`;
  };

  const matchesAccept: (file: File) => boolean = (file) => {
    if (!accept || accept === "*") {
      return true;
    }

    return accept.split(",").some((rule) => {
      const clean = rule.trim().toLowerCase();

      if (clean.startsWith(".")) {
        return file.name.toLowerCase().endsWith(clean);
      }

      return file.type.toLowerCase() === clean;
    });
  };

  const choose = () => {
    if (disabled) {
      return;
    }

    input?.click();
  };

  const pick = (file: File | null) => {
    localError = "";

    if (disabled || !file) {
      return;
    }

    if (!matchesAccept(file)) {
      localError = `Choose a ${acceptLabel} file.`;

      return;
    }

    if (file.size > maxSizeMb * 1024 * 1024) {
      localError = `The file is larger than ${maxSizeMb} MB.`;

      return;
    }

    value = file;
    onSelect?.(file);
  };

  const handleInput = (event: Event) => {
    if (!(event.currentTarget instanceof HTMLInputElement)) {
      return;
    }

    const { files } = event.currentTarget;
    pick(files?.[0] ?? null);
  };

  const handleDrop = (event: DragEvent) => {
    event.preventDefault();
    dragging = false;
    pick(event.dataTransfer?.files?.[0] ?? null);
  };

  const remove = () => {
    value = null;
    localError = "";

    if (input) {
      input.value = "";
    }

    onSelect?.(null);
  };
</script>

<div class={cn("grid gap-1.5", className)}>
  <span class="text-sm font-semibold text-foreground">{label}</span>

  {#if description}
    <p
      id={`${id}-description`}
      class={cn("text-meta leading-5 font-normal text-muted-foreground", descriptionClass)}
    >
      {description}
    </p>
  {/if}

  <input
    bind:this={input}
    {id}
    {name}
    type="file"
    {accept}
    {disabled}
    class="sr-only"
    tabindex="-1"
    aria-hidden="true"
    onchange={handleInput}
  />

  {#if value}
    <div
      class="flex items-center justify-between gap-3 rounded-xl bg-muted px-3 py-3"
    >
      <div class="flex min-w-0 items-center gap-2">
        <CircleCheckIcon class="size-4 shrink-0 text-success" aria-hidden="true" />
        <div class="min-w-0">
          <p class="truncate text-sm font-semibold text-foreground">{fileName}</p>
          <p class="text-meta font-normal text-muted-foreground">{formatSize(value.size)}</p>
        </div>
      </div>

      <div class="flex shrink-0 items-center gap-1">
        <Button aria-describedby={describedBy} type="button" variant="ghost" size="sm" onclick={choose} {disabled}>
          Replace
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Remove ${fileName}`}
          title={`Remove ${fileName}`}
          onclick={remove}
          {disabled}
        >
          <XIcon class="size-4" aria-hidden="true" />
        </Button>
      </div>
    </div>

    {#if busy}
      <div class="grid gap-1.5">
        <Progress value={progress} aria-label="Upload progress" />
        <p class="text-meta font-normal text-muted-foreground">Keep this page open.</p>
      </div>
    {/if}
  {:else}
    <div
      role="group"
      aria-label={label}
      class={cn(
        "flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card px-4 py-6 text-center transition-colors",
        dragging && "border-primary bg-primary-soft",
        errorText && "border-danger",
        disabled && "opacity-50"
      )}
      ondragover={(event) => {
        event.preventDefault();
        dragging = true;
      }}
      ondragleave={() => {
        dragging = false;
      }}
      ondrop={handleDrop}
    >
      <FileUpIcon class="size-5 text-muted-foreground" aria-hidden="true" />
      <div class="grid gap-0.5">
        <p class="text-sm font-semibold text-foreground">
          Drop the file here, or choose a file.
        </p>
        <p class="text-meta font-normal text-muted-foreground">
          {acceptLabel}, up to {maxSizeMb} MB.
        </p>
      </div>
      <Button aria-describedby={describedBy} type="button" variant="outline" size="sm" {disabled} onclick={choose}>
        Choose a file
      </Button>
    </div>
  {/if}

  {#if errorText}
    <p id={`${id}-error`} class="text-meta font-semibold text-danger" role="alert">{errorText}</p>
  {/if}
</div>
