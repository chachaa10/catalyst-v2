import { createHash } from "node:crypto";

import { Result, Schema } from "effect";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

import type { ProgramOption } from "./students";
import { csvColumns } from "./students";

export { splitSectionCourse } from "./students";

export type ImportFormat = "csv" | "xlsx";

export interface ImportTemplate {
  readonly bytes: Uint8Array;
  readonly contentType: string;
  readonly filename: string;
}

export interface ParsedImportRecord {
  readonly cells: string[];
  readonly line: number;
}

export type ParsedImportResult =
  | { readonly ok: true; readonly records: ParsedImportRecord[] }
  | {
      readonly ok: false;
      readonly reason:
        | "the_file_holds_no_row"
        | "the_header_does_not_match_the_template";
    };

const sampleRows = [
  [...csvColumns],
  [
    "20260001",
    "Maria",
    "",
    "Santos",
    "",
    "4",
    "BSIS",
    "BSIS4A OJT",
    "maria.santos@example.com",
  ],
  [
    "20260002",
    "Jose",
    "",
    "Cruz",
    "",
    "4",
    "BSIS",
    "BSIS4A OJT",
    "jose.cruz@example.com",
  ],
] as const;

const escapeXml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

const xmlEntityCode = (parts: readonly unknown[]) => {
  const groups = parts.at(-1);

  return Schema.is(Schema.Struct({ code: Schema.String }))(groups)
    ? groups.code
    : "0";
};

const unescapeXml = (value: string) =>
  value
    .replaceAll(/&#(?<code>\d+);/gu, (...parts) =>
      String.fromCodePoint(Number(xmlEntityCode(parts)))
    )
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'");

const columnName = (index: number) => {
  let value = index + 1;
  let name = "";

  while (value > 0) {
    value -= 1;
    name = String.fromCodePoint(65 + (value % 26)) + name;
    value = Math.floor(value / 26);
  }

  return name;
};

const columnIndex = (reference: string) => {
  const letters = reference.replaceAll(/[^A-Z]/giu, "").toUpperCase();
  let index = 0;

  for (const char of letters) {
    index = index * 26 + ((char.codePointAt(0) ?? 65) - 64);
  }

  return index - 1;
};

export const buildStudentImportXlsx = (
  rows: readonly (readonly string[])[]
) => {
  const sheetRows = rows
    .map((cells, rowIndex) => {
      const cellXml = cells
        .map((cell, column) => {
          const reference = `${columnName(column)}${rowIndex + 1}`;

          return `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(cell)}</t></is></c>`;
        })
        .join("");

      return `<row r="${rowIndex + 1}">${cellXml}</row>`;
    })
    .join("");

  const worksheet = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    "<sheetData>",
    sheetRows,
    "</sheetData>",
    "</worksheet>",
  ].join("");

  const workbook = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    '<sheets><sheet name="Students" sheetId="1" r:id="rId1"/></sheets>',
    "</workbook>",
  ].join("");

  const files = {
    "[Content_Types].xml": strToU8(
      [
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
        '<Default Extension="xml" ContentType="application/xml"/>',
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>',
        "</Types>",
      ].join("")
    ),
    "_rels/.rels": strToU8(
      [
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>',
        "</Relationships>",
      ].join("")
    ),
    "xl/workbook.xml": strToU8(workbook),
    "xl/_rels/workbook.xml.rels": strToU8(
      [
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>',
        "</Relationships>",
      ].join("")
    ),
    "xl/worksheets/sheet1.xml": strToU8(worksheet),
  };

  return zipSync(files, { level: 6 });
};

export const studentImportTemplate = (format: ImportFormat) => {
  if (format === "xlsx") {
    return {
      bytes: buildStudentImportXlsx(sampleRows),
      contentType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      filename: "student-import-template.xlsx",
    } satisfies ImportTemplate;
  }

  return {
    bytes: strToU8(
      `\uFEFF${sampleRows.map((cells) => cells.join(",")).join("\r\n")}\r\n`
    ),
    contentType: "text/csv; charset=utf-8",
    filename: "student-import-template.csv",
  } satisfies ImportTemplate;
};

const asBytes = (content: string | Uint8Array) =>
  content instanceof Uint8Array ? content : strToU8(content);

const splitCsvLine = (line: string) => {
  const cells: string[] = [];
  let value = "";
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];

    if (quoted) {
      if (char === '"' && line[index + 1] === '"') {
        value += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        value += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      cells.push(value.trim());
      value = "";
    } else {
      value += char;
    }
  }

  cells.push(value.trim());

  return cells;
};

const worksheetPathOf = (files: ReturnType<typeof unzipSync>) => {
  const workbook = files["xl/workbook.xml"];
  const rels = files["xl/_rels/workbook.xml.rels"];

  if (workbook !== undefined && rels !== undefined) {
    const sheetId = /<sheet\b[^>]*\br:id="(?<ref>[^"]+)"/u.exec(
      strFromU8(workbook)
    )?.groups?.["ref"];

    const target =
      sheetId === undefined
        ? undefined
        : new RegExp(
            `<Relationship\\b[^>]*\\bId="${sheetId}"[^>]*\\bTarget="(?<path>[^"]+)"`,
            "u"
          ).exec(strFromU8(rels))?.groups?.["path"];

    if (target !== undefined) {
      const normalized = target.startsWith("/")
        ? target.slice(1)
        : `xl/${target.replace(/^\.\//u, "")}`;

      if (files[normalized] !== undefined) {
        return normalized;
      }
    }
  }

  return files["xl/worksheets/sheet1.xml"] === undefined
    ? null
    : "xl/worksheets/sheet1.xml";
};

const sharedStringsOf = (files: ReturnType<typeof unzipSync>) => {
  const shared = files["xl/sharedStrings.xml"];

  if (shared === undefined) {
    return [];
  }

  return [
    ...strFromU8(shared).matchAll(/<si\b[^>]*>(?<body>[\s\S]*?)<\/si>/gu),
  ].map((entry) =>
    [
      ...(entry.groups?.["body"] ?? "").matchAll(
        /<t\b[^>]*>(?<text>[\s\S]*?)<\/t>/gu
      ),
    ]
      .map((text) => unescapeXml(text.groups?.["text"] ?? ""))
      .join("")
  );
};

const cellTextOf = (
  attributes: string,
  body: string,
  sharedStrings: readonly string[]
) => {
  const type = /\bt="(?<type>[^"]+)"/u.exec(attributes)?.groups?.["type"] ?? "";

  if (type === "inlineStr") {
    return [...body.matchAll(/<t\b[^>]*>(?<text>[\s\S]*?)<\/t>/gu)]
      .map((text) => unescapeXml(text.groups?.["text"] ?? ""))
      .join("")
      .trim();
  }

  const raw = unescapeXml(
    /<v\b[^>]*>(?<value>[\s\S]*?)<\/v>/u.exec(body)?.groups?.["value"] ?? ""
  );

  return (type === "s" ? (sharedStrings[Number(raw)] ?? "") : raw).trim();
};

const rowsFromWorksheetXml = (
  xml: string,
  sharedStrings: readonly string[]
) => {
  const rows: ParsedImportRecord[] = [];

  for (const rowMatch of xml.matchAll(
    /<row\b[^>]*\br="(?<line>\d+)"[^>]*>(?<body>[\s\S]*?)<\/row>/gu
  )) {
    const line = Number(rowMatch.groups?.["line"] ?? 0);
    const cells: string[] = [];

    for (const cellMatch of (rowMatch.groups?.["body"] ?? "").matchAll(
      /<c\b(?<attributes>[^>]*)>(?<body>[\s\S]*?)<\/c>|<c\b(?<selfClosing>[^>]*)\/>/gu
    )) {
      const attributes =
        cellMatch.groups?.["attributes"] ??
        cellMatch.groups?.["selfClosing"] ??
        "";

      const reference =
        /\br="(?<ref>[A-Z]+\d+)"/u.exec(attributes)?.groups?.["ref"] ?? "";

      const index = reference === "" ? cells.length : columnIndex(reference);

      while (cells.length < index) {
        cells.push("");
      }

      cells[index] = cellTextOf(
        attributes,
        cellMatch.groups?.["body"] ?? "",
        sharedStrings
      );
    }

    if (cells.some((cell) => cell.length > 0)) {
      rows.push({ cells, line });
    }
  }

  return rows;
};

const xlsxRowsOf = (bytes: Uint8Array) => {
  const unzipped = Result.try({
    catch: () => null,
    try: () => unzipSync(bytes),
  });

  if (Result.isFailure(unzipped)) {
    return null;
  }

  const files = unzipped.success;
  const path = worksheetPathOf(files);
  const worksheet = path === null ? undefined : files[path];

  return worksheet === undefined
    ? null
    : rowsFromWorksheetXml(strFromU8(worksheet), sharedStringsOf(files));
};

const csvRowsOf = (content: string | Uint8Array) => {
  const text = (
    content instanceof Uint8Array ? strFromU8(content) : content
  ).replace(/^\uFEFF/u, "");

  return text
    .split(/\r?\n/u)
    .map((line, index) => ({ cells: splitCsvLine(line), line: index + 1 }))
    .filter((entry) => entry.cells.some((cell) => cell.length > 0));
};

const normalizedHeader = (cells: readonly string[]) =>
  cells.map((cell) => {
    const normalized = cell.trim().toLowerCase();

    return normalized === "section" ? "sectioncourse" : normalized;
  });

export const parseStudentImport = (input: {
  content: string | Uint8Array;
  format: ImportFormat;
}) => {
  const bytes = asBytes(input.content);

  if (bytes.byteLength === 0) {
    return { ok: false, reason: "the_file_holds_no_row" } as const;
  }

  const rows =
    input.format === "xlsx" ? xlsxRowsOf(bytes) : csvRowsOf(input.content);

  if (rows === null || rows.length < 2) {
    return { ok: false, reason: "the_file_holds_no_row" } as const;
  }

  const header = normalizedHeader(rows[0]?.cells ?? []);
  const expected = csvColumns.map((column) => column.toLowerCase());
  const withStatus = [...expected, "status"];

  const matches = (candidate: readonly string[]) =>
    candidate.length === header.length &&
    header.every((cell, index) => cell === candidate[index]);

  if (!matches(expected) && !matches(withStatus)) {
    return {
      ok: false,
      reason: "the_header_does_not_match_the_template",
    } as const;
  }

  const records = rows.slice(1).map((entry) => {
    const cells = [...entry.cells];

    while (cells.length < header.length) {
      cells.push("");
    }

    return {
      cells: cells.slice(0, header.length).map((cell) => cell.trim()),
      line: entry.line,
    };
  });

  return { ok: true, records } as const;
};

export const importDigest = (input: {
  content: string | Uint8Array;
  format: ImportFormat;
  termCode: string;
}) => {
  const contentHash = createHash("sha256")
    .update(asBytes(input.content))
    .digest("hex");

  return createHash("sha256")
    .update(`${input.format}\u0000${input.termCode.trim()}\u0000${contentHash}`)
    .digest("hex");
};

export interface ParsedSectionValue {
  readonly courseCode: string;
  readonly letter: string;
  readonly name: string;
}

export const parseSectionValue = (value: string, program: ProgramOption) => {
  const trimmed = value.trim();

  if (trimmed === "") {
    return { ok: false, reason: "Enter the section." } as const;
  }

  const parts = trimmed.split(/[\s/]+/u).filter(Boolean);
  const first = parts[0]?.toUpperCase() ?? "";

  const courseCode =
    parts.length > 1 ? (parts.at(-1)?.toUpperCase() ?? "OJT") : "OJT";

  const prefix = program.code.toUpperCase();
  const letterOnly = /^(?<letter>[A-Z]{1,3})$/u.exec(first);

  if (letterOnly !== null) {
    const letter = letterOnly.groups?.["letter"] ?? "A";

    return {
      ok: true,
      section: {
        courseCode,
        letter,
        name: `${prefix}${program.ojtStartYear}${letter}`,
      },
    } as const;
  }

  const fullName = /^(?<prefix>[A-Z]+)(?<year>\d)(?<letter>[A-Z]{1,3})$/u.exec(
    first
  );

  if (fullName !== null) {
    const namePrefix = fullName.groups?.["prefix"] ?? "";
    const year = Number(fullName.groups?.["year"] ?? 0);
    const letter = fullName.groups?.["letter"] ?? "A";

    if (namePrefix !== prefix || year !== program.ojtStartYear) {
      return {
        ok: false,
        reason: "The section does not belong to the program and year.",
      } as const;
    }

    return {
      ok: true,
      section: { courseCode, letter, name: first },
    } as const;
  }

  return {
    ok: false,
    reason: "Enter a valid section (for example BSIS4A).",
  } as const;
};
