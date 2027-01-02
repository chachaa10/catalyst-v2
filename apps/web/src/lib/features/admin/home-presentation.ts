import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
import BookUserIcon from "@hugeicons/core-free-icons/BookUserIcon";
import Briefcase01Icon from "@hugeicons/core-free-icons/Briefcase01Icon";
import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";
import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
import Compass01Icon from "@hugeicons/core-free-icons/Compass01Icon";
import InboxIcon from "@hugeicons/core-free-icons/InboxIcon";
import KeyRoundIcon from "@hugeicons/core-free-icons/KeyRoundIcon";
import Mail01Icon from "@hugeicons/core-free-icons/Mail01Icon";
import MailXIcon from "@hugeicons/core-free-icons/MailXIcon";
import ShieldCheckIcon from "@hugeicons/core-free-icons/ShieldCheckIcon";
import TriangleAlertIcon from "@hugeicons/core-free-icons/TriangleAlertIcon";
import type { IconSvgElement } from "@hugeicons/svelte";

import { formatDateTime } from "./format.ts";
import { adminSetupChecks, nextAdminAction } from "./home.ts";
import type { AdminSetupFacts, AdminTermFact } from "./home.ts";
import type { TableColumn } from "./presentation-types.ts";

export type AdminTableColumn<Row> = TableColumn<Row>;

export type SetupFactsRead =
  | { message?: string; ok: false }
  | { ok: true; value: AdminSetupFacts };

export interface AdminDashboardInput {
  setupFacts: SetupFactsRead;
  term: AdminTermFact | null;
}

export interface AdminDashboardModel {
  action: ReturnType<typeof nextAdminAction>;
  checks: ReturnType<typeof adminSetupChecks>;
  doneCount: number;
  statusIcon: IconSvgElement;
}

export const nextActionIcon = (tone: string) => {
  switch (tone) {
    case "success": {
      return CheckmarkCircle02Icon;
    }

    case "danger": {
      return TriangleAlertIcon;
    }

    case "attention":
    case "warning": {
      return AlertCircleIcon;
    }

    default: {
      return Compass01Icon;
    }
  }
};

export const adminDashboardModel = (input: AdminDashboardInput) => {
  const facts: { ok: false } | { ok: true; value: AdminSetupFacts } = input
    .setupFacts.ok
    ? { ok: true, value: input.setupFacts.value }
    : { ok: false };

  const setupInput = { facts, term: input.term };
  const action = nextAdminAction(setupInput);
  const checks = adminSetupChecks(setupInput);

  const model: AdminDashboardModel = {
    action,
    checks,
    doneCount: checks.filter((check) => check.state === "done").length,
    statusIcon: nextActionIcon(action.tone),
  };

  return model;
};

export interface QueueVisual {
  className: string;
  icon: IconSvgElement;
}

const queueVisuals = new Map<string, QueueVisual>([
  [
    "programs",
    {
      className: "bg-state-info-soft text-state-info-ink",
      icon: BookUserIcon,
    },
  ],
  [
    "corrections",
    {
      className: "bg-state-warning-soft text-state-warning-ink",
      icon: Clock01Icon,
    },
  ],
  [
    "activations",
    {
      className: "bg-state-info-soft text-state-info-ink",
      icon: Mail01Icon,
    },
  ],
  [
    "alerts",
    {
      className: "bg-state-danger-soft text-state-danger-ink",
      icon: TriangleAlertIcon,
    },
  ],
  [
    "open-overrides",
    {
      className: "bg-role-adviser-soft text-role-adviser-ink",
      icon: KeyRoundIcon,
    },
  ],
  [
    "pending-companies",
    {
      className: "bg-role-employer-soft text-role-employer-ink",
      icon: Building02Icon,
    },
  ],
  [
    "placements-near-end",
    {
      className: "bg-state-warning-soft text-state-warning-ink",
      icon: Briefcase01Icon,
    },
  ],
  [
    "verification-cases",
    {
      className: "bg-state-success-soft text-state-success-ink",
      icon: ShieldCheckIcon,
    },
  ],
]);

export const queueVisual = (key: string, value: number) => {
  if (key === "failed-notices") {
    return {
      className:
        value > 0
          ? "bg-state-danger-soft text-state-danger-ink"
          : "bg-muted text-muted-foreground",
      icon: MailXIcon,
    };
  }

  return (
    queueVisuals.get(key) ?? {
      className: "bg-muted text-muted-foreground",
      icon: InboxIcon,
    }
  );
};

export interface FailedNoticeRow {
  attempts: number;
  createdAt: string;
  error: string | null;
  id: string;
  recipientEmail: string;
  subject: string;
}

export const failedNoticeColumns: readonly AdminTableColumn<FailedNoticeRow>[] =
  [
    {
      id: "subject",
      label: "Subject",
      value: (notice) => notice.subject,
    },
    {
      id: "recipient",
      label: "Recipient",
      value: (notice) => notice.recipientEmail,
    },
    {
      id: "attempts",
      label: "Attempts",
      value: (notice) => notice.attempts,
    },
    {
      id: "error",
      label: "Error",
      value: (notice) => notice.error ?? "No error recorded",
    },
    {
      id: "created",
      label: "Created",
      value: (notice) => formatDateTime(notice.createdAt),
    },
    {
      fixed: true,
      id: "action",
      label: "Action",
      sortable: false,
      value: (notice) => notice.subject,
    },
  ];

export type FailedNoticeCell =
  | { kind: "action" }
  | { kind: "empty" }
  | { kind: "numeric"; text: string }
  | { kind: "primary"; text: string }
  | { kind: "text"; text: string }
  | { kind: "truncated"; text: string };

export const failedNoticeCell = (notice: FailedNoticeRow, columnId: string) => {
  switch (columnId) {
    case "subject": {
      return {
        kind: "primary",
        text: notice.subject,
      } satisfies FailedNoticeCell;
    }

    case "recipient": {
      return {
        kind: "text",
        text: notice.recipientEmail,
      } satisfies FailedNoticeCell;
    }

    case "attempts": {
      return {
        kind: "numeric",
        text: String(notice.attempts),
      } satisfies FailedNoticeCell;
    }

    case "error": {
      return {
        kind: "truncated",
        text: notice.error ?? "No error recorded",
      } satisfies FailedNoticeCell;
    }

    case "created": {
      return {
        kind: "text",
        text: formatDateTime(notice.createdAt),
      } satisfies FailedNoticeCell;
    }

    case "action": {
      return { kind: "action" } satisfies FailedNoticeCell;
    }

    default: {
      return { kind: "empty" } satisfies FailedNoticeCell;
    }
  }
};
