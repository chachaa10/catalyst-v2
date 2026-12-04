<script lang="ts">
  import { navigating, page } from "$app/state";

  import LoadingButton from "#lib/components/app/loading-button.svelte";
  import type { ButtonProps } from "#lib/components/ui/button/index.js";

  
  let {
    label = "Apply filters",
    loadingLabel = "Applying filters",
    disabled = false,
    class: className,
    ...restProps
  }: Omit<ButtonProps, "children"> & {
    label?: string;
    loadingLabel?: string;
  } = $props();

  const busy = $derived(
    navigating.type === "form" && navigating.to?.url.pathname === page.url.pathname
  );
</script>

<LoadingButton
  {...restProps}
  {loadingLabel}
  class={className}
  disabled={disabled || busy}
  loading={busy}
  type="submit"
>
  {label}
</LoadingButton>
