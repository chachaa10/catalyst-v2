<script lang="ts">
  type StepState = "done" | "current" | "pending"

  interface ChainStep {
    description: string
    label: string
    state: StepState
  }

  interface RecordChainProps {
    steps: ChainStep[]
  }

  let { steps }: RecordChainProps = $props()

  const circles: Record<StepState, string> = {
    current: "bg-lcc-amber text-white",
    done: "border border-lcc-moss/30 bg-lcc-moss-soft text-lcc-moss",
    pending: "border border-lcc-line bg-lcc-chalk text-lcc-stone",
  }
</script>

<ol class="space-y-0">
  {#each steps as step, index (step.label)}
    <li
      class="relative flex gap-4 pb-6 last:pb-0"
      aria-current={step.state === "current" ? "step" : undefined}
    >
      {#if index < steps.length - 1}
        <span
          class="absolute left-[13px] top-8 h-[calc(100%-1.75rem)] w-px bg-lcc-line"
          aria-hidden="true"
        ></span>
      {/if}
      <span
        class="relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold {circles[
          step.state
        ]}"
        aria-hidden="true"
      >
        {index + 1}
      </span>
      <div class="min-w-0 pt-0.5">
        <p class="text-[15px] font-semibold text-lcc-ink">{step.label}</p>
        <p class="mt-0.5 text-[13px] leading-5 text-lcc-stone">
          {step.description}
        </p>
      </div>
    </li>
  {/each}
</ol>
