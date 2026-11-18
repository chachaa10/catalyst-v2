<script lang="ts">
  import DownloadIcon from "@lucide/svelte/icons/download";
  import ExternalLinkIcon from "@lucide/svelte/icons/external-link";

  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
  } from "#lib/components/ui/dialog/index.js";
  import { Progress } from "#lib/components/ui/progress/index.js";
  import { cn } from "#lib/utils.js";

  let {
    open = $bindable(false),
    src,
    title,
    fileName,
    downloadHref,
    loading = false,
    class: className,
  }: {
    open?: boolean;
    src: string;
    title: string;
    fileName?: string;
    downloadHref?: string;
    loading?: boolean;
    class?: string;
  } = $props();
</script>

<Dialog bind:open>
  <DialogContent class={cn("sm:max-w-3xl", className)}>
    <DialogHeader>
      <DialogTitle>{title}</DialogTitle>
      {#if fileName}
        <DialogDescription>{fileName}</DialogDescription>
      {/if}
    </DialogHeader>

    <div class="overflow-hidden rounded-lg border border-border bg-muted">
      {#if loading}
        <Progress class="h-1" aria-label="Loading the file" />
      {/if}
      <iframe {src} title={title} class="h-[60vh] w-full"></iframe>
    </div>

    <div class="flex flex-wrap items-center justify-end gap-2">
      <Button variant="outline" href={src} target="_blank" rel="noreferrer">
        <ExternalLinkIcon class="size-4" aria-hidden="true" />
        Open in a new tab
      </Button>
      {#if downloadHref}
        <Button href={downloadHref} download>
          <DownloadIcon class="size-4" aria-hidden="true" />
          Download
        </Button>
      {/if}
    </div>
  </DialogContent>
</Dialog>
