<script lang="ts">
  import { recordCircles } from "./models.js"
  import type { RecordChainProps } from "./models.js"

  let { steps }: RecordChainProps = $props()
</script>

<ol class="space-y-0">
  {#each steps as step, index (step.label)}
    <li
      class="relative flex gap-4 pb-6 last:pb-0"
      aria-current={step.state === "current" ? "step" : undefined}
    >
      {#if index < steps.length - 1}
        <span
          class="absolute left-[13px] top-8 h-[calc(100%-1.75rem)] w-px bg-border"
          aria-hidden="true"
        ></span>
      {/if}

      <span
        class="relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold {recordCircles[
          step.state
        ]}"
        aria-hidden="true"
      >
        {index + 1}
      </span>

      <div class="min-w-0 pt-0.5">
        <p class="text-[15px] font-semibold text-foreground">{step.label}</p>

        <p class="mt-0.5 text-[13px] leading-5 text-muted-foreground">
          {step.description}
        </p>
      </div>
    </li>
  {/each}
</ol>
