export const archiveTypes = [
  "term",
  "section",
  "student",
  "staff",
  "program",
  "course",
  "announcement",
] as const;

export type ArchiveType = (typeof archiveTypes)[number];

export const isArchiveType = (value: string): value is ArchiveType =>
  archiveTypes.some((type) => type === value);

export interface ArchiveFilter {
  search?: string | undefined;
  from?: string | null;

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

export interface ArchivePagination {
  page: number;
  size: number;
}

export interface ArchivePage {
  rowCount: number;
  rows: ArchiveItem[];
}

export interface ArchiveRestore {
  id: string;
  type: string;
  archivedAt: string;
  actorId: string;
}
