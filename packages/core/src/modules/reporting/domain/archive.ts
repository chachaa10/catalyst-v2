/**
 * The archive holds closed records in the same row.
 * A record opens read-only. There is no restore action.
 */
export const archiveTypes = [
  "term",
  "section",
  "section_course",
  "placement",
  "audit",
] as const;

export type ArchiveType = (typeof archiveTypes)[number];

export const isArchiveType = (value: string): value is ArchiveType =>
  (archiveTypes as readonly string[]).includes(value);

export interface ArchiveFilter {
  /** The start of the archive time range, on or after. */
  from?: string | null;
  /** The end of the archive time range, on or before. */
  to?: string | null;
  type?: ArchiveType | "all" | null;
}

export interface ArchiveItem {
  archivedAt: string;
  href: string;
  id: string;
  subtitle: string;
  title: string;
  type: ArchiveType;
}

export interface ArchiveField {
  label: string;
  value: string;
}

export interface ArchiveRecord {
  archivedAt: string | null;
  children: ArchiveField[];
  fields: ArchiveField[];
  id: string;
  title: string;
  type: ArchiveType;
}

export interface ArchivePage {
  rowCount: number;
  rows: ArchiveItem[];
}
