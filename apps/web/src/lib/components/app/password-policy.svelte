<script lang="ts">
  import { passwordRequirements, passwordScore } from "@catalyst-v2/auth/password-policy";

  import { Progress } from "#lib/components/ui/progress/index.js";
  import { cn } from "#lib/utils.js";

  let {
    password,
    class: className,
  }: {
    password: string;
    class?: string;
  } = $props();

  const requirements = $derived(passwordRequirements(password));
  const score = $derived(passwordScore(password));
  const value = $derived((score / requirements.length) * 100);
</script>

<div class={cn("grid gap-2", className)}>
  <Progress
    {value}
    class="h-1.5"
    aria-label={`Password strength ${score} of ${requirements.length}`}
  />

  <ul class="grid gap-1">
    {#each requirements as requirement (requirement.id)}
      <li
        class={cn(
          "text-[13px] leading-5",
          requirement.met ? "text-lcc-moss" : "text-muted-foreground"
        )}
      >
        {requirement.label}
      </li>
    {/each}
  </ul>
</div>
