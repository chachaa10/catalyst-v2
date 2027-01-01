export interface BaseTableColumn<Row> {
  align?: "right";
  id: string;
  label: string;
  value: (row: Row) => string | number;
}

export interface TableColumn<Row> extends BaseTableColumn<Row> {
  fixed?: boolean;
  sortable?: boolean;
}

export interface DescribedTableColumn<Row> extends TableColumn<Row> {
  description?: string;
}

export interface FilterOption {
  label: string;
  value: string;
}

export interface DetailHeading {
  description: string;
  pageTitle: string;
  title: string;
}

export interface ArchiveConfirmation {
  action: string;
  description: string;
  label: string;
  reasonLabel: string;
  reasonRequired: boolean;
  submitLabel: string;
  title: string;
  variant: "default" | "destructive";
}
