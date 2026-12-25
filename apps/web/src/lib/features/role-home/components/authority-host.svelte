<script lang="ts">
  import { enhance } from "$app/forms";

  import { Button } from "#lib/components/ui/button/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import * as RadioGroup from "#lib/components/ui/radio-group/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";

  interface Host {
    address: string;
    own: boolean;
    registeredName: string;
    represented: boolean;
    slug: string;
  }

  interface Props {
    host: Host;
    student: boolean;
  }

  let { host, student }: Props = $props();
  let pending = $state("");
  let selectedField = $state("address");

  const change = $derived(student || host.own);

  const options = $derived(
    student
      ? [
          { label: "Registered address", value: "address" },
          { label: "Legal name", value: "registeredName" },
        ]
      : [
          { label: "Registered address", value: "address" },
          { label: "Legal name", value: "registeredName" },
          { label: "Representative name", value: "fullName" },
          { label: "Job title", value: "jobTitle" },
          { label: "Account email", value: "email" },
        ]
  );

  const valueLimitFor = (field: string) => {
    if (field === "address") {
      return 500;
    }

    if (field === "registeredName") {
      return 255;
    }

    if (field === "fullName") {
      return 150;
    }

    if (field === "email") {
      return 254;
    }

    return 100;
  };

  const valueLimit = $derived(valueLimitFor(selectedField));

  const actionLabel = $derived.by(() => {
    if (pending === "submit") {
      return "Submitting…";
    }

    if (change) {
      return "Submit correction";
    }

    return host.represented ? "Request replacement" : "Claim company";
  });

</script>

<article class="grid gap-3 border-t pt-4">
  <h3 class="font-semibold">{host.registeredName}</h3>
  <p>{host.address}</p>

  {#if host.own}
    <form
      method="POST"
      class="grid gap-2"
      use:enhance={() => {
        pending = "verify";
        return async ({ update }) => {
          pending = "";
          await update();
        };
      }}
    >
      <Label for={`new-mail-${host.slug}`}>New account email (optional)</Label>
      <Input
        id={`new-mail-${host.slug}`}
        type="email"
        name="address"
        maxlength={254}
      />
      <Button
        type="submit"
        name="intent"
        value="verify"
        disabled={pending !== ""}
        aria-busy={pending === "verify"}
      >
        {pending === "verify" ? "Sending…" : "Send verification code"}
      </Button>
    </form>
  {/if}

  <form
    method="POST"
    enctype="multipart/form-data"
    class="grid min-w-0 gap-3"
    use:enhance={() => {
      pending = "submit";
      return async ({ update }) => {
        pending = "";
        await update();
      };
    }}
  >
    <Input type="hidden" name="company" value={host.slug} />

    {#if change}
      <fieldset class="grid gap-2">
        <legend>Detail to correct</legend>
        <RadioGroup.Root name="field" required bind:value={selectedField}>
          {#each options as option (option.value)}
            <div class="flex items-center gap-2">
              <RadioGroup.Item
                id={`${host.slug}-${option.value}`}
                value={option.value}
              />
              <Label for={`${host.slug}-${option.value}`}>
                {option.label}
              </Label>
            </div>
          {/each}
        </RadioGroup.Root>
      </fieldset>
      <Label for={`value-${host.slug}`}>Proposed value</Label>
      <Input
        id={`value-${host.slug}`}
        name="value"
        type={selectedField === "email" ? "email" : "text"}
        maxlength={valueLimit}
        required
      />
      {#if host.own}
        <Label for={`proof-${host.slug}`}>
          Email verification code (optional for other changes)
        </Label>
        <Input
          id={`proof-${host.slug}`}
          name="proof"
          autocomplete="one-time-code"
        />
      {/if}
    {:else}
      <Input type="hidden" name="field" value="authority" />
      {#if host.represented}
        <p>
          The current representative will be notified and keeps access during
          review.
        </p>
      {/if}
    {/if}

    {#if change || host.represented}
      <Label for={`reason-${host.slug}`}>
        {change ? "Correction reason" : "Replacement reason"}
      </Label>
      <Textarea
        id={`reason-${host.slug}`}
        name="reason"
        required
        maxlength={1000}
      />
    {/if}

    <Label for={`evidence-${host.slug}`}>
      {change ? "Supporting evidence" : "Authority evidence"} (JPEG, up to 1.2
      MB)
    </Label>
    <Input
      id={`evidence-${host.slug}`}
      type="file"
      name="evidence"
      accept="image/jpeg"
      required
    />
    <Button
      type="submit"
      disabled={pending !== ""}
      aria-busy={pending === "submit"}
    >
      {actionLabel}
    </Button>
  </form>
</article>
