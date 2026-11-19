<script lang="ts">
  import CheckIcon from "@lucide/svelte/icons/check";

  import { Badge } from "#lib/components/ui/badge/index.js";
  import { cn } from "#lib/utils.js";
  import type { ChainStep, ChainStepState } from "./types.js";

  let {
    steps,
    class: className,
  }: {
    steps: ChainStep[];
    class?: string;
  } = $props();

  const stateLabels: Record<ChainStepState, string> = {
    current: "Current",
    done: "Done",
    pending: "Pending",
  };

  const stateClasses: Record<ChainStepState, string> = {
    current: "bg-attention text-[#3d1c00] ring-2 ring-attention/30",
    done: "bg-success-soft text-success-ink",
    pending: "bg-muted text-muted-foreground",
  };
</script>

<ol class={cn("grid gap-0", className)}>
  {#each steps as step, index (`${step.title}-${index}`)}
    <li class="relative flex gap-3 pb-5 last:pb-0">
      {#if index < steps.length - 1}
        <span
          class="absolute top-7 left-3.5 h-[calc(100%-1.25rem)] w-px bg-border"
          aria-hidden="true"
        ></span>
      {/if}

      <span
        class={cn(
          "z-10 grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold",
          stateClasses[step.state]
        )}
        aria-hidden="true"
      >
        {#if step.state === "done"}
          <CheckIcon class="size-3.5" />
        {:else}
          {index + 1}
        {/if}
      </span>

      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="text-sm font-semibold text-foreground">{step.title}</h3>
          <Badge variant="secondary" class="h-5 px-1.5 text-[11px]">
            {stateLabels[step.state]}
          </Badge>
        </div>

        {#if step.description}
          <p class="mt-1 text-[13px] leading-5 text-muted-foreground">
            {step.description}
          </p>
        {/if}

        {#if step.meta}
          <p class="mt-1 text-[13px] leading-5 text-muted-foreground">
            {step.meta}
          </p>
        {/if}
      </div>
    </li>
  {/each}
</ol>
