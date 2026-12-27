<script lang="ts">
  import { enhance } from "$app/forms";
  import { resolve } from "$app/paths";
  import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";

  import { Alert, AlertDescription, AlertTitle } from "#lib/components/ui/alert/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import { Card, CardContent } from "#lib/components/ui/card/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import RoleHomeShell from "#lib/features/role-home/components/role-home-shell.svelte";
  import { settle } from "#lib/settle.ts";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();
  let pending = $state(false);
  let connectionError = $state("");
</script>

<svelte:head>
  <title>New internship posting · Catalyst</title>
</svelte:head>

<RoleHomeShell account={data.account} icon={Building02Icon}>
  <div class="grid gap-4">
    <h1 class="text-2xl font-semibold">New internship posting</h1>

    {#if form?.error || connectionError}
      <Alert variant="destructive">
        <AlertTitle>Draft could not be created</AlertTitle>
        <AlertDescription>
          <p>{form?.error || connectionError}</p>
          {#each Object.values(form?.fieldErrors ?? {}) as message (message)}
            <p>{message}</p>
          {/each}
        </AlertDescription>
      </Alert>
    {/if}

    <Card>
      <CardContent>
        <form class="grid gap-4" method="POST" action="?/start" use:enhance={() => {
          pending = true;
          connectionError = "";
          return async ({ update }) => {
            const result = await settle(() => update({ reset: false }));
            pending = false;
            if (!result.ok) connectionError = "Could not save the draft. Try again.";
          };
        }}>
          <div class="grid gap-2">
            <Label for="posting-title">Position title (optional)</Label>
            <Input id="posting-title" name="title" value={form?.title ?? ""} maxlength={140} />
          </div>
          <div class="flex gap-2">
            <Button type="submit" disabled={pending} aria-busy={pending}>
              {pending ? "Saving draft…" : "Save draft"}
            </Button>
            <Button variant="outline" href={resolve("company-representative/postings")}>Cancel</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  </div>
</RoleHomeShell>
