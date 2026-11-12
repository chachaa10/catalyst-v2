<script lang="ts">
  import { passwordRequirements, passwordScore } from "@catalyst-v2/auth/password-policy"

  import Icon from "./icon.svelte"

  import { passwordView } from "./models.js"
  import type { PasswordPolicyProps } from "./models.js"

  let { value = "", class: className = "" }: PasswordPolicyProps = $props()

  const view = $derived(passwordView(value, passwordScore(value)))
</script>

<div class={`space-y-2.5 ${className}`}>
  <div class="flex items-center justify-between gap-3">
    <span
      class="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground"
    >
      Password strength
    </span>

    <span class={`text-xs font-semibold ${view.tone}`} aria-live="polite">
      {view.label}
    </span>
  </div>

  <div class="grid grid-cols-3 gap-1.5" aria-hidden="true">
    {#each [0, 1, 2] as index (index)}
      <span
        class={`h-1 rounded-full transition-colors duration-200 ${
          index < view.grade ? view.bar : "bg-lcc-line"
        }`}
      ></span>
    {/each}
  </div>

  <ul
    class="space-y-2 rounded-lg border border-lcc-line bg-lcc-chalk/50 px-3 py-2.5"
  >
    {#each passwordRequirements(value) as requirement (requirement.id)}
      <li
        class={`flex items-center gap-2.5 text-[13px] ${
          requirement.met ? "font-medium text-foreground" : "text-muted-foreground"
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
