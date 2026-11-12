<script lang="ts">
  import RoleDashboard from "../../../components/role-dashboard.svelte";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  interface DashboardCard {
    description: string;
    label: string;
    value: string;
  }

  interface QuickAction {
    description: string;
    label: string;
    planned?: boolean;
  }

  const cards: DashboardCard[] = [
    {
      description: "The admin reviews the company before postings go live.",
      label: "Company status",
      value: "Pending"
    },
    {
      description: "Postings that accept applications now.",
      label: "Active postings",
      value: "0"
    },
    {
      description: "Applications for your company postings.",
      label: "Applications",
      value: "0"
    },
    {
      description: "Students placed at your company.",
      label: "Placements",
      value: "—"
    }
  ];

  const quickActions: QuickAction[] = [
    {
      description: "Add a posting for students in the correct year level.",
      label: "Publish internship posting",
      planned: true
    },
    {
      description: "Read applications for your company postings.",
      label: "Review applications",
      planned: true
    },
    {
      description: "Approve time entries for your placements.",
      label: "Approve time entries",
      planned: true
    },
    {
      description: "Add a comment. The adviser approves the report.",
      label: "Comment on weekly report",
      planned: true
    },
    {
      description: "Submit the company evaluation for a placement.",
      label: "Submit evaluation",
      planned: true
    },
    {
      description: "Confirm completion after the two evaluations.",
      label: "Confirm completion",
      planned: true
    }
  ];

  const planned = [
    "Company profile and membership records.",
    "Verification documents for accreditation.",
    "Interview scheduling and offer management.",
    "Company engagement reports."
  ];
</script>

<svelte:head>
  <title>Employer dashboard · Catalyst</title>
  <meta
    name="description"
    content="Employer dashboard with company status, postings, applications, and placements."
  />
</svelte:head>

<RoleDashboard
  {cards}
  description="Manage company postings, applications, placements, and reports from one workspace."
  eyebrow="Employer workspace"
  {planned}
  {quickActions}
  scopeLabel={data.actor.scopeType}
  scopeValue={data.actor.scopeId ?? "Not assigned"}
  title="Employer dashboard · Catalyst"
/>
