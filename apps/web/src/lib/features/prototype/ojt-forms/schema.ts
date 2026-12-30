export type FormValues = Record<string, string>;

export type FieldKind =
  | "checkbox"
  | "date"
  | "email"
  | "number"
  | "photo"
  | "text"
  | "textarea"
  | "time";

export type FieldWidth = "full" | "half" | "third";

export interface FieldDef {
  display?: "box" | "plain" | "underline";
  hint?: string;
  inlineLabel?: string;
  inlineWidth?: number;
  kind: FieldKind;
  label: string;
  maxLength?: number;
  name: string;
  placeholder?: string;
  rows?: number;
  section: string;
  width?: FieldWidth;
}

export interface TableColumnDef {
  align?: "center" | "left" | "right";
  key: string;
  kind: "date" | "number" | "static" | "text" | "textarea";
  label: string;
  placeholder?: string;
  width: number;
}

export interface TableRowDef {
  cells?: Record<string, string>;
  group?: boolean;
  id: string;
  label?: string;
}

export interface TableSummaryDef {
  compute: (values: FormValues) => string;
  label: string;
}

export interface TableDef {
  columns: TableColumnDef[];
  name: string;
  note?: string;
  rows: TableRowDef[];
  section: string;
  summary?: TableSummaryDef;
  variant?: "dashed" | "grid";
}

export interface SignatureColumnDef {
  caption: string;
  dateField?: string;
  nameField: string;
  role?: string;
  titleField?: string;
}

export type BlockDef =
  | { kind: "letterhead"; variant: "classic" | "compact" | "full" }
  | {
      align?: "center" | "left" | "right";
      bold?: boolean;
      indent?: number;
      italic?: boolean;
      kind: "paragraph";
      size?: "md" | "sm" | "xs";
      spaceAfter?: number;
      text: string;
      tone?: "body" | "muted";
    }
  | { kind: "heading"; text: string }
  | {
      align?: "center" | "left";
      kind: "title";
      size?: "lg" | "md";
      subtitle?: string;
      text: string;
    }
  | {
      align?: "center" | "left";
      indent?: number;
      kind: "inline";
      size?: "md" | "sm";
      spaceAfter?: number;
      text: string;
    }
  | { fields: string[]; kind: "fields" }
  | { kind: "table"; table: string }
  | {
      align?: "center" | "left" | "right";
      columns: SignatureColumnDef[];
      kind: "signature";
      widthRatio?: number;
    }
  | { columns?: 1 | 2; fields: string[]; kind: "checklist" }
  | { count?: number; kind: "lines"; label?: string }
  | {
      addressField: string;
      kind: "photoHeader";
      nameField: string;
      photoField?: string;
      photoNote: string[];
      title: string;
    }
  | { height: number; kind: "spacer" }
  | { kind: "page-break" };

export interface OjtFormDef {
  blocks: BlockDef[];
  bodyFont?: "sans" | "serif";
  category: "during" | "pre";
  description: string;
  fields: FieldDef[];
  fileName: string;
  id: string;
  inlineFieldsFixed?: boolean;
  number: string;
  shortTitle: string;
  tables: TableDef[];
  title: string;
}

export const emptyValues = () => ({});

export const valueOf = (values: FormValues, name: string) => values[name] ?? "";

export const isChecked = (values: FormValues, name: string) =>
  values[name] === "true";

export const fieldWidthRatio = (field: FieldDef) => {
  if (field.width === "half") {
    return 0.5;
  }

  if (field.width === "third") {
    return 1 / 3;
  }

  return 1;
};

export const cellName = (tableName: string, rowId: string, key: string) =>
  `${tableName}.${rowId}.${key}`;

export const parseHours = (raw: string) => {
  const text = raw.trim().toLowerCase();

  if (text.length === 0) {
    return 0;
  }

  const hourMinute =
    /^(?<hours>\d+(?:\.\d+)?)\s*h(?:rs?|ours?)?\s*(?<minutes>\d+)?\s*m?(?:in)?/u.exec(
      text
    );

  const hoursText = hourMinute?.groups?.["hours"];
  const minutesText = hourMinute?.groups?.["minutes"];

  if (hoursText !== undefined) {
    const hours = Number(hoursText);
    const minutes = minutesText === undefined ? 0 : Number(minutesText);

    return hours + minutes / 60;
  }

  const decimal = Number(text);

  return Number.isFinite(decimal) ? decimal : 0;
};

export const formatHours = (hours: number) => {
  const rounded = Math.round(hours * 100) / 100;
  const whole = Math.floor(rounded + 0.0001);
  const minutes = Math.round((rounded - whole) * 60);

  if (minutes === 0) {
    return `${whole}H`;
  }

  return `${whole}H ${minutes}M`;
};

export const sumRatings = (values: FormValues, table: TableDef) => {
  let total = 0;

  for (const row of table.rows) {
    const raw = valueOf(values, cellName(table.name, row.id, "rating"));
    const parsed = Number(raw);

    if (Number.isFinite(parsed)) {
      total += parsed;
    }
  }

  return total;
};

const hasValue = (values: FormValues, name: string) =>
  valueOf(values, name).trim().length > 0;

export const filledCount = (form: OjtFormDef, values: FormValues) => {
  let filled = 0;

  for (const field of form.fields) {
    if (field.kind === "checkbox" || hasValue(values, field.name)) {
      filled += 1;
    }
  }

  for (const table of form.tables) {
    for (const row of table.rows) {
      for (const column of table.columns) {
        if (
          column.kind !== "static" &&
          hasValue(values, cellName(table.name, row.id, column.key))
        ) {
          filled += 1;
        }
      }
    }
  }

  return filled;
};

export const totalInputCount = (form: OjtFormDef) => {
  let count = form.fields.length;

  for (const table of form.tables) {
    const inputColumns = table.columns.filter(
      (column) => column.kind !== "static"
    ).length;

    for (const row of table.rows) {
      if (row.group !== true) {
        count += inputColumns;
      }
    }
  }

  return count;
};

interface EditorSection {
  fields: FieldDef[];
  name: string;
  tables: TableDef[];
}

export const editorSections = (form: OjtFormDef) => {
  const sections = new Map<string, EditorSection>();

  const ensure = (name: string) => {
    let section = sections.get(name);

    if (section === undefined) {
      section = { fields: [], name, tables: [] };
      sections.set(name, section);
    }

    return section;
  };

  for (const field of form.fields) {
    ensure(field.section).fields.push(field);
  }

  for (const table of form.tables) {
    ensure(table.section).tables.push(table);
  }

  return [...sections.values()];
};
