<script lang="ts">
  import { Button } from "#lib/components/ui/button/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";

  import AuthorityHost from "./authority-host.svelte";

  interface Host {
    address: string;
    own: boolean;
    registeredName: string;
    represented: boolean;
    slug: string;
  }

  interface Props {
    hosts: Host[];
    message: string;
    query: string;
    student: boolean;
  }

  let { hosts, message, query, student }: Props = $props();
</script>

<section class="grid min-w-0 gap-5 wrap-anywhere">
  <h2 class="text-xl font-semibold">
    {student ? "Propose a company correction" : "Company claims and changes"}
  </h2>
  <p>
    Approved details and permissions stay in effect until an Auditor approves
    the request.
  </p>

  {#if message}
    <p role="status">{message}</p>
  {/if}

  {#if !hosts.some((host) => host.own)}
    <form method="GET" class="grid gap-2">
      <Label for="search">Company name</Label>
      <Input
        id="search"
        name="search"
        value={query}
        required
        minlength={2}
      />
      <Button type="submit">Search companies</Button>
    </form>
  {/if}

  {#if query.trim().length >= 2 && hosts.length === 0}
    <p>No eligible companies found. Check the name and try again.</p>
  {/if}

  {#each hosts as host (host.slug)}
    <AuthorityHost {host} {student} />
  {/each}
</section>
