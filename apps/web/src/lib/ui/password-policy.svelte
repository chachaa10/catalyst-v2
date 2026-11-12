<script lang="ts">
  import {
    passwordRequirements,
    passwordScore,
  } from "@catalyst-v2/auth/password-policy"
  import Icon from "./icon.svelte"

  let {
    value = "",
    class: className = "",
  }: { value?: string; class?: string } = $props()

  const requirements = $derived(passwordRequirements(value))
  const score = $derived(passwordScore(value))
  const labels = ["None", "Weak", "Medium", "Strong"]
  const tones = [
    "text-lcc-stone",
    "text-lcc-error",
    "text-lcc-amber",
    "text-lcc-moss",
  ]
  const bars = [
    "bg-lcc-line",
    "bg-lcc-error",
    "bg-lcc-amber",
    "bg-lcc-moss",
  ]
  const grade = $derived(value.length === 0 ? 0 : Math.max(score, 1))
  const strengthLabel = $derived(labels[grade] ?? "None")
  const strengthTone = $derived(tones[grade] ?? "text-lcc-stone")
  const barTone = $derived(bars[grade] ?? "bg-lcc-line")
</script>

<div class={`space-y-2.5 ${className}`}>
  <div class="flex items-center justify-between gap-3">
    <span
      class="text-[10px] font-semibold uppercase tracking-[0.08em] text-lcc-stone"
    >
      Password strength
    </span>
    <span class={`text-xs font-semibold ${strengthTone}`} aria-live="polite">
      {strengthLabel}
    </span>
  </div>

  <div class="grid grid-cols-3 gap-1.5" aria-hidden="true">
    {#each [0, 1, 2] as index (index)}
      <span
        class={`h-1 rounded-full transition-colors duration-200 ${
          index < grade ? barTone : "bg-lcc-line"
        }`}
      ></span>
    {/each}
  </div>

  <ul
    class="space-y-2 rounded-lg border border-lcc-line bg-lcc-chalk/50 px-3 py-2.5"
  >
    {#each requirements as requirement (requirement.id)}
      <li
        class={`flex items-center gap-2.5 text-[13px] ${
          requirement.met ? "font-medium text-lcc-ink" : "text-lcc-stone"
        }`}
      >
        <span
          class={`flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors duration-200 ${
            requirement.met
              ? "border-lcc-moss bg-lcc-moss text-white"
              : "border-lcc-line bg-lcc-paper"
          }`}
        >
          {#if requirement.met}
            <Icon name="check" class="size-3" strokeWidth={3} />
          {/if}
        </span>
        {requirement.label}
      </li>
    {/each}
  </ul>
</div>
