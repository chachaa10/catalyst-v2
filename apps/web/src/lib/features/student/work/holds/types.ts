export type HoldSourceKey = "school" | "company";

export type HoldStatusKey = "active" | "released";

export interface PlacementHoldView {
  active: boolean;
  createdByName: string | null;
  createdAt: string;
  endsOn: string | null;
  key: string;
  reason: string;
  releaseReason: string | null;
  releasedAt: string | null;
  sourceKey: HoldSourceKey;
  sourceLabel: string;
  startsOn: string;
  statusKey: HoldStatusKey;
  statusLabel: string;
}

export interface HoldsPageView {
  activeCount: number;
  blockedReason: string | null;
  canRecord: boolean;
  companyName: string;
  holds: PlacementHoldView[];
  positionTitle: string;
}

export type HoldsPageRead =
  | { kind: "error"; message: string }
  | { kind: "not_found" }
  | { kind: "ready"; value: HoldsPageView };
