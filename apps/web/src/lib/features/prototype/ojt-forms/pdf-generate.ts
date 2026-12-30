import type { PDFDocument, PDFFont, PDFImage, PDFPage, RGB } from "pdf-lib";

import { LCC_LOGO_BASE64 } from "./logo.ts";
import { wrapTextWith } from "./pdf-text.ts";
import type {
  BlockDef,
  FieldDef,
  FormValues,
  OjtFormDef,
  SignatureColumnDef,
  TableColumnDef,
  TableDef,
} from "./schema.ts";
import { cellName, fieldWidthRatio, isChecked, valueOf } from "./schema.ts";

const LETTER_WIDTH_PT = 612;
const LETTER_HEIGHT_PT = 792;
const PAGE_WIDTH = LETTER_WIDTH_PT;
const PAGE_HEIGHT = LETTER_HEIGHT_PT;
const MARGIN_LEFT = 54;
const MARGIN_RIGHT = 54;
const MARGIN_TOP = 46;
const MARGIN_BOTTOM = 50;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT;
const CONTENT_LEFT = MARGIN_LEFT;
const CONTENT_RIGHT = PAGE_WIDTH - MARGIN_RIGHT;
const FIELD_GAP = 12;
const TABLE_FONT_SIZE = 7.7;
const TABLE_LINE_HEIGHT = 9.3;

const pdfY = (top: number) => PAGE_HEIGHT - top;

const wrapText = (text: string, font: PDFFont, size: number, width: number) =>
  wrapTextWith(text, (value) => font.widthOfTextAtSize(value, size), width);

const decodeBase64 = (base64: string) => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.codePointAt(index) ?? 0;
  }

  return bytes;
};

const decodeLogo = () => decodeBase64(LCC_LOGO_BASE64);

const embedPhoto: (
  doc: PDFDocument,
  dataUrl: string
) => Promise<PDFImage> = async (doc, dataUrl) => {
  const match = /^data:image\/(?<type>jpeg|jpg|png);base64,(?<data>.+)$/u.exec(
    dataUrl
  );

  const data = match?.groups?.["data"];

  if (data === undefined) {
    throw new Error("Invalid photo data.");
  }

  const bytes = decodeBase64(data);

  return match?.groups?.["type"] === "png"
    ? await doc.embedPng(bytes)
    : await doc.embedJpg(bytes);
};

const fitSize = (
  value: string,
  width: number,
  font: PDFFont,
  maxSize: number,
  minSize: number
) => {
  if (value.length === 0 || width <= 0) {
    return maxSize;
  }

  const measured = font.widthOfTextAtSize(value, maxSize);

  if (measured <= width) {
    return maxSize;
  }

  return Math.max(minSize, (maxSize * width) / measured);
};

const columnWidths = (table: TableDef) => {
  let totalWeight = 0;

  for (const column of table.columns) {
    totalWeight += column.width;
  }

  const widths: number[] = [];

  for (const column of table.columns) {
    widths.push((CONTENT_WIDTH * column.width) / totalWeight);
  }

  return widths;
};

const groupFieldRows = (defs: FieldDef[]) => {
  const rows: FieldDef[][] = [];
  let currentRow: FieldDef[] = [];
  let used = 0;

  const flush = () => {
    if (currentRow.length > 0) {
      rows.push(currentRow);
      currentRow = [];
      used = 0;
    }
  };

  for (const def of defs) {
    const ratio = fieldWidthRatio(def);

    if (ratio >= 0.999) {
      flush();
      rows.push([def]);
      continue;
    }

    if (used + ratio > 1.001) {
      flush();
    }

    currentRow.push(def);
    used += ratio;
  }

  flush();

  return rows;
};

export interface GeneratedPdf {
  bytes: Uint8Array;
  pageCount: number;
}

export interface PdfGenerationOptions {
  showFieldLabels?: boolean;
}

type PdfLib = typeof import("pdf-lib");

interface Fonts {
  helvetica: PDFFont;
  helveticaBold: PDFFont;
  helveticaBoldOblique: PDFFont;
  helveticaOblique: PDFFont;
  times: PDFFont;
  timesBold: PDFFont;
  timesBoldItalic: PDFFont;
  timesItalic: PDFFont;
}

interface Palette {
  body: RGB;
  border: RGB;
  field: RGB;
  header: RGB;
  light: RGB;
  muted: RGB;
  navy: RGB;
  white: RGB;
}

interface InlineItem {
  text?: string;
  type: "field" | "space" | "text";
  width: number;
}

interface InlineLine {
  items: InlineItem[];
  width: number;
}

class FormPdfRenderer {
  private readonly form: OjtFormDef;
  private readonly values: FormValues;
  private readonly doc: PDFDocument;
  private readonly fonts: Fonts;
  private readonly bodyFontKind: "sans" | "serif";
  private readonly logo: PDFImage | undefined;
  private readonly photos: Map<string, PDFImage>;
  private readonly showFieldLabels: boolean;
  private readonly colors: Palette;
  private readonly fieldMap = new Map<string, FieldDef>();
  private readonly tableMap = new Map<string, TableDef>();
  private readonly pages: PDFPage[] = [];
  private page: PDFPage;
  private y = MARGIN_TOP;

  constructor(
    lib: PdfLib,
    form: OjtFormDef,
    values: FormValues,
    doc: PDFDocument,
    fonts: Fonts,
    showFieldLabels: boolean,
    logo: PDFImage | undefined,
    photos: Map<string, PDFImage>
  ) {
    this.form = form;
    this.values = values;
    this.doc = doc;
    this.fonts = fonts;
    this.bodyFontKind = form.bodyFont ?? "sans";
    this.logo = logo;
    this.photos = photos;
    this.showFieldLabels = showFieldLabels;

    const { rgb: makeColor } = lib;
    const black = makeColor(0, 0, 0);
    const white = makeColor(1, 1, 1);
    this.colors = {
      body: black,
      border: black,
      field: black,
      header: black,
      light: white,
      muted: black,
      navy: black,
      white,
    };

    for (const fieldDef of form.fields) {
      this.fieldMap.set(fieldDef.name, fieldDef);
    }

    for (const tableDef of form.tables) {
      this.tableMap.set(tableDef.name, tableDef);
    }

    this.page = this.newPage();
  }

  private bodyFontFor(bold = false, italic = false) {
    if (this.bodyFontKind === "serif") {
      if (bold && italic) {
        return this.fonts.timesBoldItalic;
      }

      if (bold) {
        return this.fonts.timesBold;
      }

      return italic ? this.fonts.timesItalic : this.fonts.times;
    }

    if (bold && italic) {
      return this.fonts.helveticaBoldOblique;
    }

    if (bold) {
      return this.fonts.helveticaBold;
    }

    return italic ? this.fonts.helveticaOblique : this.fonts.helvetica;
  }

  render() {
    this.doc.setTitle(`${this.form.title} · La Concepcion College`);
    this.doc.setAuthor("Catalyst · La Concepcion College");
    this.doc.setSubject(`CATALYST_OJT_FORM:${this.form.id}:v1`);
    const snapshotValues: FormValues = {};

    for (const [name, value] of Object.entries(this.values)) {
      if (this.fieldMap.get(name)?.kind !== "photo") {
        snapshotValues[name] = value;
      }
    }

    this.doc.setKeywords([
      "Catalyst",
      "OJT form",
      this.form.id,
      "read-only PDF",
      `CATALYST_OJT_SNAPSHOT:${JSON.stringify({
        formId: this.form.id,
        savedAt: new Date().toISOString(),
        values: snapshotValues,
        version: 1,
      })}`,
    ]);

    for (const block of this.form.blocks) {
      this.drawBlock(block);
    }

    const pageCount = this.pages.length;

    for (const [index, page] of this.pages.entries()) {
      const footerY = 26;
      page.drawText("La Concepcion College · Information Technology Division", {
        x: CONTENT_LEFT,
        y: footerY,
        size: 6.8,
        font: this.fonts.helvetica,
        color: this.colors.muted,
      });

      const pageLabel = `Page ${index + 1} of ${pageCount}`;

      const pageLabelWidth = this.fonts.helvetica.widthOfTextAtSize(
        pageLabel,
        6.8
      );

      page.drawText(pageLabel, {
        x: CONTENT_RIGHT - pageLabelWidth,
        y: footerY,
        size: 6.8,
        font: this.fonts.helvetica,
        color: this.colors.muted,
      });
    }
  }

  async result() {
    const bytes = await this.doc.save({
      updateFieldAppearances: false,
      useObjectStreams: false,
    });

    return {
      bytes,
      pageCount: this.pages.length,
    };
  }

  private newPage() {
    const page = this.doc.addPage([LETTER_WIDTH_PT, LETTER_HEIGHT_PT]);
    page.setMediaBox(0, 0, LETTER_WIDTH_PT, LETTER_HEIGHT_PT);
    page.setCropBox(0, 0, LETTER_WIDTH_PT, LETTER_HEIGHT_PT);
    this.pages.push(page);
    this.y = MARGIN_TOP;

    return page;
  }

  private ensure(space: number) {
    if (this.y + space > PAGE_HEIGHT - MARGIN_BOTTOM) {
      this.page = this.newPage();
    }
  }

  private drawText(
    text: string,
    x: number,
    top: number,
    font: PDFFont,
    size: number,
    color: RGB
  ) {
    this.page.drawText(text, {
      x,
      y: pdfY(top) - size * 0.82,
      size,
      font,
      color,
    });
  }

  private drawCentered(
    text: string,
    top: number,
    font: PDFFont,
    size: number,
    color: RGB,
    left = CONTENT_LEFT,
    width = CONTENT_WIDTH
  ) {
    const textWidth = font.widthOfTextAtSize(text, size);
    this.drawText(text, left + (width - textWidth) / 2, top, font, size, color);
  }

  private drawBlock(block: BlockDef) {
    switch (block.kind) {
      case "letterhead": {
        this.drawLetterhead(block.variant);

        return;
      }

      case "title": {
        this.drawTitle(block.text, block.subtitle, block.size, block.align);

        return;
      }

      case "heading": {
        this.drawHeading(block.text);

        return;
      }

      case "paragraph": {
        this.drawParagraph(block);

        return;
      }

      case "inline": {
        this.drawInline(block);

        return;
      }

      case "fields": {
        this.drawFields(block.fields);

        return;
      }

      case "table": {
        this.drawTable(block.table);

        return;
      }

      case "signature": {
        this.drawSignature(block.columns, block.align, block.widthRatio);

        return;
      }

      case "checklist": {
        this.drawChecklist(block.fields, block.columns ?? 2);

        return;
      }

      case "lines": {
        this.drawRuledLines(block);

        return;
      }

      case "photoHeader": {
        this.drawPhotoHeader(block);

        return;
      }

      case "spacer": {
        this.ensure(block.height);
        this.y += block.height;

        return;
      }

      case "page-break": {
        this.page = this.newPage();

        break;
      }

      default: {
        break;
      }
    }
  }

  private drawLogo(x: number, top: number, width: number) {
    if (this.logo === undefined) {
      return;
    }

    const height = (width * 196) / 201;

    this.page.drawImage(this.logo, {
      x,
      y: pdfY(top + height),
      width,
      height,
    });
  }

  private drawLetterhead(variant: "classic" | "compact" | "full") {
    if (variant === "full") {
      const logoWidth = 62;
      let top = this.y;

      if (this.logo !== undefined) {
        const logoHeight = (logoWidth * 196) / 201;

        this.drawLogo(
          CONTENT_LEFT + (CONTENT_WIDTH - logoWidth) / 2,
          top,
          logoWidth
        );
        top += logoHeight + 2;
      }

      this.y = top;

      this.drawCentered(
        "LA CONCEPCION COLLEGE",
        this.y,
        this.fonts.times,
        14,
        this.colors.body
      );
      this.y += 16;
      this.drawCentered(
        "Kaypian Rd. cor. Quirino Highway, City of San Jose del Monte, Bulacan",
        this.y,
        this.fonts.timesItalic,
        8.2,
        this.colors.body
      );
      this.y += 10.5;
      this.drawCentered(
        "Email Address: laconcepcioncollege@gmail.com",
        this.y,
        this.fonts.times,
        8,
        this.colors.body
      );
      this.y += 9.8;
      this.drawCentered(
        "Web Site: www.laconcepcioncollege.com",
        this.y,
        this.fonts.times,
        8,
        this.colors.body
      );
      this.y += 9.8;
      this.drawCentered(
        "Tel. no. (044) 769-1151",
        this.y,
        this.fonts.times,
        8,
        this.colors.body
      );
      this.y += 12;
      this.drawCentered(
        "Information Technology Division",
        this.y,
        this.fonts.helveticaBold,
        10.2,
        this.colors.body
      );
      this.y += 15;
    } else if (variant === "classic") {
      const top = this.y;
      const logoWidth = 58;

      this.drawLogo(CONTENT_RIGHT - logoWidth, top, logoWidth);

      const left = CONTENT_LEFT + 78;
      let textTop = top + 2;

      this.drawText(
        "LA CONCEPCION COLLEGE",
        left,
        textTop,
        this.fonts.times,
        13.5,
        this.colors.body
      );
      textTop += 16;
      this.drawText(
        "Kaypian Rd. cor. Quirino Highway, City of San Jose del Monte, Bulacan",
        left,
        textTop,
        this.fonts.timesItalic,
        8.2,
        this.colors.body
      );
      textTop += 10;
      this.drawText(
        "Email Address: laconcepcioncollege@gmail.com",
        left,
        textTop,
        this.fonts.times,
        8.1,
        this.colors.body
      );
      textTop += 9.8;
      this.drawText(
        "Web Site: www.laconcepcioncollege.com",
        left,
        textTop,
        this.fonts.times,
        8.1,
        this.colors.body
      );
      textTop += 9.8;
      this.drawText(
        "Tel. no. (044) 769-1151",
        left,
        textTop,
        this.fonts.times,
        8.1,
        this.colors.body
      );
      textTop += 11.5;
      this.drawText(
        "Information Technology Division",
        left,
        textTop,
        this.fonts.helveticaBold,
        10.2,
        this.colors.body
      );
      textTop += 11;
      this.y = Math.max(textTop + 4, top + 58);
    } else {
      this.drawCentered(
        "LA CONCEPCION COLLEGE",
        this.y,
        this.fonts.helveticaBold,
        10.5,
        this.colors.body
      );
      this.y += 13;
      this.drawCentered(
        "Kaypian Rd. cor. Quirino Highway, City of San Jose del Monte, Bulacan",
        this.y,
        this.fonts.times,
        7.4,
        this.colors.body
      );
      this.y += 9.5;
      this.drawCentered(
        "Information Technology Division  ·  (044) 769-1151  ·  laconcepcioncollege@gmail.com",
        this.y,
        this.fonts.times,
        7,
        this.colors.body
      );
      this.y += 11;
    }

    this.page.drawLine({
      start: { x: CONTENT_LEFT, y: pdfY(this.y) },
      end: { x: CONTENT_RIGHT, y: pdfY(this.y) },
      thickness: 1,
      color: this.colors.body,
    });
    this.y += 10;
  }

  private drawTitle(
    text: string,
    subtitle: string | undefined,
    size: "lg" | "md" | undefined,
    align: "center" | "left" | undefined
  ) {
    const large = size === "lg";
    const fontSize = large ? 14 : 12;
    const lineHeight = large ? 19 : 16;
    const font = this.bodyFontFor(true);
    const lines = wrapText(text, font, fontSize, CONTENT_WIDTH);

    this.ensure(lines.length * lineHeight + (subtitle === undefined ? 8 : 22));

    for (const line of lines) {
      if (align === "left") {
        this.drawText(
          line,
          CONTENT_LEFT,
          this.y,
          font,
          fontSize,
          this.colors.body
        );
      } else {
        this.drawCentered(line, this.y, font, fontSize, this.colors.body);
      }

      this.y += lineHeight;
    }

    if (subtitle !== undefined) {
      const subtitleFont = this.bodyFontFor(false, true);

      if (align === "left") {
        this.drawText(
          subtitle,
          CONTENT_LEFT,
          this.y - 1,
          subtitleFont,
          9.3,
          this.colors.body
        );
      } else {
        this.drawCentered(
          subtitle,
          this.y - 1,
          subtitleFont,
          9.3,
          this.colors.body
        );
      }

      this.y += 14;
    }

    this.y += large ? 7 : 5;
  }

  private drawHeading(text: string) {
    this.ensure(22);
    this.y += 2;
    this.drawText(
      text.toUpperCase(),
      CONTENT_LEFT,
      this.y,
      this.bodyFontFor(true),
      8.4,
      this.colors.body
    );
    this.y += 13;
  }

  private drawParagraph(block: Extract<BlockDef, { kind: "paragraph" }>) {
    const sans = this.bodyFontKind === "sans";

    const sizeMap = sans
      ? ({ xs: 7.4, sm: 8.6, md: 9.35 } as const)
      : ({ xs: 7.3, sm: 8.8, md: 9.8 } as const);

    const lineHeightMap = sans
      ? ({ xs: 10, sm: 11.5, md: 12.6 } as const)
      : ({ xs: 10, sm: 12.2, md: 13.4 } as const);

    const size = sizeMap[block.size ?? "md"];
    const lineHeight = lineHeightMap[block.size ?? "md"];
    const font = this.bodyFontFor(block.bold === true, block.italic === true);
    const color = block.tone === "muted" ? this.colors.muted : this.colors.body;
    const indent = block.indent ?? 0;
    const width = CONTENT_WIDTH - indent;
    const left = CONTENT_LEFT + indent;
    const lines = wrapText(block.text, font, size, width);
    const spaceAfter = block.spaceAfter ?? (block.size === "xs" ? 2 : 5);

    for (const line of lines) {
      if (this.y + lineHeight > PAGE_HEIGHT - MARGIN_BOTTOM) {
        this.page = this.newPage();
      }

      if (line.length > 0) {
        let x = left;

        if (block.align === "center") {
          x = left + (width - font.widthOfTextAtSize(line, size)) / 2;
        } else if (block.align === "right") {
          x = left + width - font.widthOfTextAtSize(line, size);
        }

        this.drawText(line, x, this.y, font, size, color);
      }

      this.y += lineHeight;
    }

    this.y += spaceAfter;
  }

  private drawPhotoHeader(block: Extract<BlockDef, { kind: "photoHeader" }>) {
    const left = CONTENT_LEFT;
    const top = this.y;
    const height = 126;
    const gap = 12;
    const leftWidth = CONTENT_WIDTH * 0.71;
    const rightWidth = CONTENT_WIDTH - leftWidth - gap;

    this.ensure(height + 12);

    this.page.drawRectangle({
      x: left,
      y: pdfY(top + height),
      width: leftWidth,
      height,
      color: this.colors.white,
      borderColor: this.colors.border,
      borderWidth: 1.2,
    });

    for (const ruleTop of [top + 34, top + 72]) {
      this.page.drawLine({
        start: { x: left, y: pdfY(ruleTop) },
        end: { x: left + leftWidth, y: pdfY(ruleTop) },
        thickness: 0.9,
        color: this.colors.border,
      });
    }

    const titleFont = this.bodyFontFor(true);
    const titleSize = 14.5;

    this.drawText(
      block.title,
      left +
        (leftWidth - titleFont.widthOfTextAtSize(block.title, titleSize)) / 2,
      top + 9,
      titleFont,
      titleSize,
      this.colors.body
    );

    if (this.showFieldLabels) {
      this.drawText(
        "NAME",
        left + 4,
        top + 36,
        this.fonts.helveticaBold,
        5.4,
        this.colors.body
      );
      this.drawText(
        "ADDRESS",
        left + 4,
        top + 74,
        this.fonts.helveticaBold,
        5.4,
        this.colors.body
      );
    }

    const name = valueOf(this.values, block.nameField);
    const nameFont = this.bodyFontFor(true);

    if (name.length > 0) {
      const nameSize = fitSize(name, leftWidth - 20, nameFont, 12.5, 8);

      this.drawText(
        name,
        left + (leftWidth - nameFont.widthOfTextAtSize(name, nameSize)) / 2,
        top + 34 + (38 - nameSize * 0.8) / 2,
        nameFont,
        nameSize,
        this.colors.body
      );
    }

    const addressFont = this.bodyFontFor();

    const addressLines = wrapText(
      valueOf(this.values, block.addressField),
      addressFont,
      9.2,
      leftWidth - 20
    );

    const addressLineHeight = 11.2;

    const addressTop =
      top +
      72 +
      (height - 72 - addressLines.length * addressLineHeight) / 2 +
      1;

    for (const [index, line] of addressLines.entries()) {
      if (line.length > 0) {
        this.drawText(
          line,
          left + (leftWidth - addressFont.widthOfTextAtSize(line, 9.2)) / 2,
          addressTop + index * addressLineHeight,
          addressFont,
          9.2,
          this.colors.body
        );
      }
    }

    const photoX = left + leftWidth + gap;

    this.page.drawRectangle({
      x: photoX,
      y: pdfY(top + height),
      width: rightWidth,
      height,
      color: this.colors.white,
      borderColor: this.colors.border,
      borderWidth: 1.2,
    });

    const photo =
      block.photoField === undefined
        ? undefined
        : this.photos.get(block.photoField);

    if (photo === undefined) {
      const noteFont = this.bodyFontFor(false, true);
      const noteLineHeight = 10.2;

      const noteTop =
        top + (height - block.photoNote.length * noteLineHeight) / 2 + 2;

      for (const [index, line] of block.photoNote.entries()) {
        this.drawText(
          line,
          photoX + (rightWidth - noteFont.widthOfTextAtSize(line, 8.2)) / 2,
          noteTop + index * noteLineHeight,
          noteFont,
          8.2,
          this.colors.body
        );
      }
    } else {
      const maxWidth = rightWidth - 8;
      const maxHeight = height - 8;
      const ratio = photo.width / photo.height;
      let width = maxWidth;
      let heightFit = width / ratio;

      if (heightFit > maxHeight) {
        heightFit = maxHeight;
        width = heightFit * ratio;
      }

      this.page.drawImage(photo, {
        x: photoX + (rightWidth - width) / 2,
        y: pdfY(top + (height - heightFit) / 2 + heightFit),
        width,
        height: heightFit,
      });
    }

    this.y = top + height + 10;
  }

  private drawRuledLines(block: Extract<BlockDef, { kind: "lines" }>) {
    const count = block.count ?? 3;
    const lineGap = 20;
    const labelHeight = block.label === undefined ? 0 : 16;

    this.ensure(labelHeight + count * lineGap + 6);

    if (block.label !== undefined) {
      this.drawText(
        block.label,
        CONTENT_LEFT,
        this.y,
        this.bodyFontFor(true, true),
        9.2,
        this.colors.body
      );
      this.y += labelHeight;
    }

    for (let index = 0; index < count; index += 1) {
      const lineTop = this.y + 13;

      this.page.drawLine({
        start: { x: CONTENT_LEFT, y: pdfY(lineTop) },
        end: { x: CONTENT_RIGHT, y: pdfY(lineTop) },
        thickness: 0.6,
        color: this.colors.border,
      });
      this.y += lineGap;
    }

    this.y += 4;
  }

  private inlineLines(text: string, size: number) {
    const lines: InlineLine[] = [];
    const font = this.bodyFontFor();
    const spaceWidth = font.widthOfTextAtSize(" ", size);
    const maxWidth = CONTENT_WIDTH;
    let current: InlineLine = { items: [], width: 0 };
    let pendingSpace = false;

    const pushLine = () => {
      lines.push(current);
      current = { items: [], width: 0 };
      pendingSpace = false;
    };

    const addSpace = () => {
      if (current.items.length > 0) {
        current.items.push({ type: "space", text: " ", width: spaceWidth });
        current.width += spaceWidth;
      }
    };

    const pushWord = (word: string) => {
      const wordWidth = font.widthOfTextAtSize(word, size);

      if (current.items.length > 0 && pendingSpace) {
        if (current.width + spaceWidth + wordWidth > maxWidth) {
          pushLine();
        } else {
          addSpace();
        }
      }

      if (current.items.length > 0 && current.width + wordWidth > maxWidth) {
        pushLine();
      }

      current.items.push({ text: word, type: "text", width: wordWidth });
      current.width += wordWidth;
      pendingSpace = false;
    };

    const pushField = (name: string) => {
      const fieldDef = this.fieldMap.get(name);

      if (fieldDef === undefined) {
        pushWord(`[${name}]`);

        return;
      }

      const fullWidth =
        fieldDef.inlineWidth ??
        Math.min(180, Math.max(64, fieldDef.label.length * 4.6 + 28));

      const value = valueOf(this.values, name);

      const useFullWidth =
        value.length === 0 || this.form.inlineFieldsFixed === true;

      const width = useFullWidth
        ? fullWidth
        : Math.max(
            14,
            Math.min(fullWidth, font.widthOfTextAtSize(value, size) + 4)
          );

      if (
        current.items.length > 0 &&
        pendingSpace &&
        current.width + spaceWidth + width > maxWidth
      ) {
        pushLine();
      } else if (current.items.length > 0 && pendingSpace) {
        addSpace();
      }

      if (current.items.length > 0 && current.width + width > maxWidth) {
        pushLine();
      }

      current.items.push({ text: name, type: "field", width });
      current.width += width;
      pendingSpace = false;
    };

    const pattern =
      /\[(?<fieldName>[a-zA-Z0-9_]+)\]|(?<lineBreak>\n|[^\S\n]+|[^\s[]+|\[)/gu;

    for (const match of text.matchAll(pattern)) {
      const [full] = match;
      const { fieldName, lineBreak } = match.groups ?? {};

      if (fieldName !== undefined) {
        pushField(fieldName);
        continue;
      }

      if (lineBreak === "\n") {
        pushLine();
        continue;
      }

      if (lineBreak !== undefined) {
        if (lineBreak.trim().length > 0) {
          pushWord(full);
        } else {
          pendingSpace = true;
        }

        continue;
      }

      pushWord(full);
    }

    if (current.items.length > 0 || lines.length === 0) {
      lines.push(current);
    }

    return lines;
  }

  private drawInlineItem(
    item: InlineItem,
    x: number,
    top: number,
    size: number
  ) {
    if (item.text === undefined) {
      return;
    }

    if (item.type === "field") {
      const fieldDef = this.fieldMap.get(item.text);

      if (fieldDef !== undefined) {
        this.drawInlineField(fieldDef, x, top, item.width, {
          showLabel: true,
        });
      }

      return;
    }

    this.drawText(
      item.text,
      x,
      top + 1.5,
      this.bodyFontFor(),
      size,
      this.colors.body
    );
  }

  private drawInline(block: Extract<BlockDef, { kind: "inline" }>) {
    const sans = this.bodyFontKind === "sans";
    let size = sans ? 9.2 : 9.6;
    const lineHeight = sans ? 22 : 23;

    if (block.size === "sm") {
      size = sans ? 8.4 : 8.9;
    }

    const indent = block.indent ?? 0;
    const maxWidth = CONTENT_WIDTH - indent;
    const left = CONTENT_LEFT + indent;
    const lines = this.inlineLines(block.text, size);

    for (const line of lines) {
      if (this.y + lineHeight > PAGE_HEIGHT - MARGIN_BOTTOM) {
        this.page = this.newPage();
      }

      let x =
        block.align === "center"
          ? left + Math.max(0, (maxWidth - line.width) / 2)
          : left;

      for (const item of line.items) {
        this.drawInlineItem(item, x, this.y, size);
        x += item.width;
      }

      this.y += lineHeight;
    }

    this.y += block.spaceAfter ?? 3;
  }

  private drawFields(names: string[]) {
    const defs = names.flatMap((name) => {
      const fieldDef = this.fieldMap.get(name);

      return fieldDef === undefined ? [] : [fieldDef];
    });

    for (const row of groupFieldRows(defs)) {
      this.drawFieldRow(row);
    }
  }

  private drawFieldRow(row: FieldDef[]) {
    const [first] = row;

    if (row.length === 1 && first !== undefined && first.kind === "textarea") {
      this.drawTextareaFlow(first, CONTENT_LEFT, CONTENT_WIDTH);

      return;
    }

    const ratios = row.map((def) => fieldWidthRatio(def));
    let totalRatio = 0;

    for (const ratio of ratios) {
      totalRatio += ratio;
    }

    const available = CONTENT_WIDTH - FIELD_GAP * (row.length - 1);

    const rowHeight = Math.max(
      ...row.map((def) => this.fieldBoxHeight(def, available))
    );

    if (this.y + rowHeight > PAGE_HEIGHT - MARGIN_BOTTOM) {
      this.page = this.newPage();
    }

    let x = CONTENT_LEFT;

    for (const [index, def] of row.entries()) {
      const width = (available * (ratios[index] ?? 1)) / totalRatio;
      this.drawBoxField(def, x, this.y, width);
      x += width + FIELD_GAP;
    }

    this.y += rowHeight;
  }

  private fieldBoxHeight(def: FieldDef, availableWidth: number) {
    if (def.kind !== "textarea") {
      return 33;
    }

    const width = availableWidth * fieldWidthRatio(def);
    const display = def.display ?? "box";

    const lineCount = Math.max(
      def.rows ?? 3,
      wrapText(
        valueOf(this.values, def.name),
        this.bodyFontFor(),
        8.9,
        width - 10
      ).length,
      display === "box" ? 2 : 1
    );

    if (display === "plain") {
      return 10 + lineCount * 11.8 + 8;
    }

    if (display === "underline") {
      return 10 + lineCount * 12.5 + 8;
    }

    return 12 + lineCount * 11.2 + 14;
  }

  private drawFreeTextField(
    display: "plain" | "underline",
    x: number,
    boxTop: number,
    width: number,
    value: string,
    multiline: boolean
  ) {
    const font = this.bodyFontFor();
    const lines = multiline ? wrapText(value, font, 8.9, width - 10) : [value];
    const lineStep = display === "underline" ? 12.4 : 11.8;

    for (const [index, line] of lines.entries()) {
      const lineTop = boxTop + 1 + index * lineStep;

      if (line.length > 0) {
        this.drawText(line, x, lineTop, font, 8.9, this.colors.body);
      }

      if (display === "underline") {
        const ruleTop = lineTop + 10.5;

        this.page.drawLine({
          start: { x, y: pdfY(ruleTop) },
          end: { x: x + width, y: pdfY(ruleTop) },
          thickness: 0.6,
          color: this.colors.border,
        });
      }
    }
  }

  private drawBoxField(def: FieldDef, x: number, top: number, width: number) {
    if (this.showFieldLabels) {
      this.drawText(
        def.label.toUpperCase(),
        x,
        top,
        this.fonts.helveticaBold,
        6.6,
        this.colors.muted
      );
    }

    const boxTop = top + 9;
    const value = valueOf(this.values, def.name);
    const display = def.display ?? "box";
    const multiline = def.kind === "textarea";

    if (display === "plain" || display === "underline") {
      this.drawFreeTextField(display, x, boxTop, width, value, multiline);

      return;
    }

    const height = multiline
      ? Math.max(
          44,
          Math.min(
            150,
            wrapText(value, this.bodyFontFor(), 8.5, width - 10).length * 11.2 +
              12
          )
        )
      : 19;

    this.page.drawRectangle({
      x,
      y: pdfY(boxTop + height),
      width,
      height,
      color: this.colors.white,
      borderColor: this.colors.field,
      borderWidth: 0.6,
    });

    if (multiline) {
      const lines = wrapText(value, this.bodyFontFor(), 8.5, width - 10);

      for (const [index, line] of lines.entries()) {
        if (line.length > 0) {
          this.drawText(
            line,
            x + 5,
            boxTop + 4 + index * 11.2,
            this.bodyFontFor(),
            8.5,
            this.colors.body
          );
        }
      }

      return;
    }

    if (value.length > 0) {
      const fontSize = fitSize(
        value,
        width - 8,
        this.fonts.helvetica,
        9.4,
        6.2
      );

      this.drawText(
        value,
        x + 3,
        boxTop + 9.5 - fontSize * 0.46,
        this.fonts.helvetica,
        fontSize,
        this.colors.body
      );
    }
  }

  private drawInlineField(
    def: FieldDef,
    x: number,
    top: number,
    width: number,
    options: { showLabel?: boolean; label?: string } = {}
  ) {
    const value = valueOf(this.values, def.name);
    const height = 16;
    const font = this.bodyFontFor();
    const fontSize = fitSize(value, width - 5, font, 9, 6.2);

    if (value.length > 0) {
      this.drawText(
        value,
        x + 2,
        top + 7.5 - fontSize * 0.46,
        font,
        fontSize,
        this.colors.body
      );
    }

    this.page.drawLine({
      start: { x, y: pdfY(top + height) },
      end: { x: x + width, y: pdfY(top + height) },
      thickness: 0.7,
      color: this.colors.muted,
    });

    if (this.showFieldLabels && options.showLabel !== false) {
      const label = options.label ?? def.inlineLabel ?? def.label;

      if (label !== undefined && label.length > 0) {
        this.drawText(
          label,
          x + 1,
          top + height + 1.5,
          this.bodyFontFor(),
          6,
          this.colors.muted
        );
      }
    }
  }

  private drawTextareaChunk(
    def: FieldDef,
    x: number,
    width: number,
    chunkLines: string[],
    labelHeight: number,
    first: boolean,
    lineHeight: number
  ) {
    const empty = chunkLines.every((line) => line.length === 0);
    let boxHeight = 34;
    const contentHeight = chunkLines.length * lineHeight + (empty ? 30 : 12);

    if (contentHeight > boxHeight) {
      boxHeight = contentHeight;
    }

    if (first && this.showFieldLabels) {
      this.drawText(
        def.label.toUpperCase(),
        x,
        this.y,
        this.fonts.helveticaBold,
        6.6,
        this.colors.muted
      );
    }

    const boxTop = this.y + labelHeight;
    const display = def.display ?? "box";

    if (display === "box") {
      this.page.drawRectangle({
        x,
        y: pdfY(boxTop + boxHeight),
        width,
        height: boxHeight,
        color: this.colors.white,
        borderColor: this.colors.field,
        borderWidth: 0.6,
      });
    }

    for (const [index, line] of chunkLines.entries()) {
      const lineTop = boxTop + 4 + index * lineHeight;
      const textX = display === "box" ? x + 5 : x;

      if (line.length > 0) {
        this.drawText(
          line,
          textX,
          lineTop,
          this.bodyFontFor(),
          8.9,
          this.colors.body
        );
      }

      if (display === "underline") {
        const ruleTop = lineTop + 10.5;

        this.page.drawLine({
          start: { x: textX, y: pdfY(ruleTop) },
          end: { x: x + width, y: pdfY(ruleTop) },
          thickness: 0.6,
          color: this.colors.border,
        });
      }
    }

    return boxHeight;
  }

  private drawTextareaFlow(def: FieldDef, x: number, width: number) {
    const value = valueOf(this.values, def.name);
    const lineHeight = 11.3;

    const maxLinesPerChunk = Math.floor(
      (PAGE_HEIGHT - MARGIN_BOTTOM - MARGIN_TOP - 30) / lineHeight
    );

    const lines =
      value.length === 0
        ? [""]
        : wrapText(value, this.fonts.times, 8.9, width - 14);

    const fullPageHeight = PAGE_HEIGHT - MARGIN_TOP - MARGIN_BOTTOM - 20;
    let remaining = lines;
    let first = true;

    while (remaining.length > 0 || first) {
      const labelHeight = first ? 9 : 4;

      const availableHeight =
        PAGE_HEIGHT - MARGIN_BOTTOM - (this.y + labelHeight) - 4;

      if (availableHeight < 44) {
        this.page = this.newPage();
        continue;
      }

      let take = Math.min(
        remaining.length,
        Math.max(1, Math.floor((availableHeight - 12) / lineHeight))
      );

      if (
        take < remaining.length &&
        take < 4 &&
        availableHeight < fullPageHeight
      ) {
        this.page = this.newPage();
        continue;
      }

      take = Math.min(take, maxLinesPerChunk);

      const boxHeight = this.drawTextareaChunk(
        def,
        x,
        width,
        remaining.slice(0, take),
        labelHeight,
        first,
        lineHeight
      );

      this.y += labelHeight + boxHeight + (first ? 4 : 0);
      first = false;
      remaining = remaining.slice(take);

      if (remaining.length > 0) {
        this.page = this.newPage();
      }
    }

    this.y += 5;
  }

  private measureTableRows(table: TableDef, widths: number[]) {
    const heights: number[] = [];

    for (const row of table.rows) {
      if (row.group === true) {
        heights.push(18);

        continue;
      }

      let maxHeight = 15.5;

      for (const [index, column] of table.columns.entries()) {
        const width = widths[index] ?? 40;

        const lines = wrapText(
          this.tableCellText(table, row.id, column),
          this.tableFont(table, column, row.id),
          TABLE_FONT_SIZE,
          width - 7
        );

        let cellHeight = lines.length * TABLE_LINE_HEIGHT + 4.5;

        if (column.kind === "textarea") {
          cellHeight = Math.max(cellHeight, 22);
        }

        maxHeight = Math.max(maxHeight, cellHeight);
      }

      heights.push(maxHeight);
    }

    return heights;
  }

  private drawStaticTableCell(
    table: TableDef,
    row: TableDef["rows"][number],
    columnIndex: number,
    column: TableColumnDef,
    x: number,
    width: number,
    rowHeight: number
  ) {
    const text =
      row.cells?.[column.key] ?? (columnIndex === 0 ? (row.label ?? "") : "");

    const font = this.tableFont(table, column, row.id);
    const lines = wrapText(text, font, TABLE_FONT_SIZE, width - 7);
    const totalTextHeight = lines.length * TABLE_LINE_HEIGHT;

    const startTop =
      totalTextHeight <= TABLE_LINE_HEIGHT
        ? this.y + (rowHeight - TABLE_FONT_SIZE) / 2 - 1
        : this.y + 4;

    for (const [lineIndex, line] of lines.entries()) {
      let textX = x + 3.5;

      if (column.align === "center") {
        textX = x + (width - font.widthOfTextAtSize(line, TABLE_FONT_SIZE)) / 2;
      } else if (column.align === "right") {
        textX = x + width - font.widthOfTextAtSize(line, TABLE_FONT_SIZE) - 3.5;
      }

      this.drawText(
        line,
        textX,
        startTop + lineIndex * TABLE_LINE_HEIGHT,
        font,
        TABLE_FONT_SIZE,
        this.colors.body
      );
    }
  }

  private drawFieldTableCell(
    table: TableDef,
    rowId: string,
    column: TableColumnDef,
    x: number,
    width: number,
    rowHeight: number
  ) {
    const name = cellName(table.name, rowId, column.key);
    const value = valueOf(this.values, name);

    if (value.length === 0) {
      return;
    }

    const lines = wrapText(
      value,
      this.fonts.helvetica,
      TABLE_FONT_SIZE,
      width - 7
    );

    const startTop =
      lines.length <= 1
        ? this.y + rowHeight / 2 - TABLE_FONT_SIZE * 0.46
        : this.y + 3;

    for (const [index, line] of lines.entries()) {
      if (line.length === 0) {
        continue;
      }

      let textX = x + 4;

      if (column.align === "center") {
        textX =
          x +
          (width -
            this.fonts.helvetica.widthOfTextAtSize(line, TABLE_FONT_SIZE)) /
            2;
      } else if (column.align === "right") {
        textX =
          x +
          width -
          this.fonts.helvetica.widthOfTextAtSize(line, TABLE_FONT_SIZE) -
          4;
      }

      this.drawText(
        line,
        textX,
        startTop + index * TABLE_LINE_HEIGHT,
        this.fonts.helvetica,
        TABLE_FONT_SIZE,
        this.colors.body
      );
    }
  }

  private drawTableRow(
    table: TableDef,
    row: TableDef["rows"][number],
    widths: number[],
    rowHeight: number
  ) {
    if (row.group === true) {
      const label = row.cells?.["factor"] ?? row.label ?? "";

      this.page.drawRectangle({
        x: CONTENT_LEFT,
        y: pdfY(this.y + rowHeight),
        width: CONTENT_WIDTH,
        height: rowHeight,
        color: this.colors.white,
        borderColor: this.colors.border,
        borderWidth: 0.8,
      });

      this.drawText(
        label,
        CONTENT_LEFT + 4,
        this.y + rowHeight / 2 - 3.2,
        this.bodyFontFor(true),
        8.2,
        this.colors.body
      );

      return;
    }

    let x = CONTENT_LEFT;

    for (const [columnIndex, column] of table.columns.entries()) {
      const width = widths[columnIndex] ?? 40;

      if (column.kind === "static") {
        this.drawStaticTableCell(
          table,
          row,
          columnIndex,
          column,
          x,
          width,
          rowHeight
        );
      } else {
        this.drawFieldTableCell(table, row.id, column, x, width, rowHeight);
      }

      if (table.variant === "dashed") {
        this.drawDashedCell(x, this.y, width, rowHeight);
      } else {
        this.page.drawRectangle({
          x,
          y: pdfY(this.y + rowHeight),
          width,
          height: rowHeight,
          borderColor: this.colors.border,
          borderWidth: 0.55,
        });
      }

      x += width;
    }
  }

  private drawTableSummary(
    widths: number[],
    summary: NonNullable<TableDef["summary"]>
  ) {
    const summaryHeight = 20.5;

    if (this.y + summaryHeight > PAGE_HEIGHT - MARGIN_BOTTOM) {
      this.page = this.newPage();
    }

    this.page.drawRectangle({
      x: CONTENT_LEFT,
      y: pdfY(this.y + summaryHeight),
      width: CONTENT_WIDTH,
      height: summaryHeight,
      color: this.colors.light,
      borderColor: this.colors.border,
      borderWidth: 0.55,
    });

    const valueWidth = widths.at(-1) ?? 60;
    const labelX = CONTENT_RIGHT - valueWidth - 7;
    const { label } = summary;

    this.page.drawText(label, {
      x: labelX - this.fonts.helveticaBold.widthOfTextAtSize(label, 7.4),
      y: pdfY(this.y + 13.8),
      size: 7.4,
      font: this.fonts.helveticaBold,
      color: this.colors.body,
    });

    this.page.drawLine({
      start: { x: CONTENT_RIGHT - valueWidth, y: pdfY(this.y) },
      end: {
        x: CONTENT_RIGHT - valueWidth,
        y: pdfY(this.y + summaryHeight),
      },
      thickness: 0.55,
      color: this.colors.border,
    });

    const summaryValue = summary.compute(this.values);

    const valueX =
      CONTENT_RIGHT -
      valueWidth / 2 -
      this.fonts.helveticaBold.widthOfTextAtSize(summaryValue, 8.2) / 2;

    this.page.drawText(summaryValue, {
      x: valueX,
      y: pdfY(this.y + 14),
      size: 8.2,
      font: this.fonts.helveticaBold,
      color: this.colors.body,
    });

    this.y += summaryHeight;
  }

  private drawTable(tableName: string) {
    const table = this.tableMap.get(tableName);

    if (table === undefined) {
      return;
    }

    const widths = columnWidths(table);
    const rowHeights = this.measureTableRows(table, widths);
    const headerHeight = 18.5;
    let totalHeight = headerHeight;

    for (const rowHeight of rowHeights) {
      totalHeight += rowHeight;
    }

    const summaryHeight = table.summary === undefined ? 0 : 20.5;
    totalHeight += summaryHeight;

    const pageBottom = PAGE_HEIGHT - MARGIN_BOTTOM;

    const fitsCurrentPage =
      this.y + headerHeight + (rowHeights[0] ?? 15.5) <= pageBottom;

    const fitsWholePage =
      totalHeight <= PAGE_HEIGHT - MARGIN_TOP - MARGIN_BOTTOM;

    if (!fitsCurrentPage) {
      this.page = this.newPage();
    } else if (fitsWholePage && this.y + totalHeight > pageBottom) {
      this.page = this.newPage();
    }

    this.drawTableHeader(table, widths, headerHeight);

    for (const [rowIndex, row] of table.rows.entries()) {
      const rowHeight = rowHeights[rowIndex] ?? 15.5;

      if (this.y + rowHeight > pageBottom) {
        this.page = this.newPage();
        this.drawTableHeader(table, widths, headerHeight);
      }

      this.drawTableRow(table, row, widths, rowHeight);
      this.y += rowHeight;
    }

    if (table.summary !== undefined) {
      this.drawTableSummary(widths, table.summary);
    }

    if (table.note !== undefined) {
      this.drawParagraph({
        kind: "paragraph",
        size: "xs",
        text: table.note,
        tone: "muted",
      });
    }

    this.y += 6;
  }

  private tableCellText(
    table: TableDef,
    rowId: string,
    column: TableColumnDef
  ) {
    const row = table.rows.find((item) => item.id === rowId);

    if (column.kind === "static") {
      return (
        row?.cells?.[column.key] ??
        (table.columns[0]?.key === column.key ? (row?.label ?? "") : "")
      );
    }

    const value = valueOf(this.values, cellName(table.name, rowId, column.key));

    return value.length > 0 ? value : (column.placeholder ?? "");
  }

  private tableFont(table: TableDef, column: TableColumnDef, rowId: string) {
    if (column.kind === "static" && column.key === "factor") {
      const row = table.rows.find((item) => item.id === rowId);
      const label = row?.cells?.["factor"] ?? "";

      return label === "Work Performance" || label === "Personality Traits"
        ? this.fonts.helveticaBold
        : this.fonts.helvetica;
    }

    return this.fonts.helvetica;
  }

  private drawDashedCell(
    x: number,
    top: number,
    width: number,
    height: number
  ) {
    const bottom = top + height;

    this.page.drawLine({
      start: { x, y: pdfY(top) },
      end: { x: x + width, y: pdfY(top) },
      thickness: 0.7,
      color: this.colors.border,
      dashArray: [3, 2],
    });
    this.page.drawLine({
      start: { x, y: pdfY(bottom) },
      end: { x: x + width, y: pdfY(bottom) },
      thickness: 0.7,
      color: this.colors.border,
      dashArray: [3, 2],
    });
    this.page.drawLine({
      start: { x, y: pdfY(top) },
      end: { x, y: pdfY(bottom) },
      thickness: 0.7,
      color: this.colors.border,
      dashArray: [3, 2],
    });
    this.page.drawLine({
      start: { x: x + width, y: pdfY(top) },
      end: { x: x + width, y: pdfY(bottom) },
      thickness: 0.7,
      color: this.colors.border,
      dashArray: [3, 2],
    });
  }

  private drawTableHeader(
    table: TableDef,
    widths: number[],
    headerHeight: number
  ) {
    let x = CONTENT_LEFT;

    for (const width of widths) {
      if (table.variant === "dashed") {
        this.drawDashedCell(x, this.y, width, headerHeight);
      } else {
        this.page.drawRectangle({
          x,
          y: pdfY(this.y + headerHeight),
          width,
          height: headerHeight,
          color: this.colors.white,
          borderColor: this.colors.border,
          borderWidth: 0.9,
        });
      }

      x += width;
    }

    x = CONTENT_LEFT;

    for (const [index, column] of table.columns.entries()) {
      const width = widths[index] ?? 40;
      const { label } = column;
      const font = this.bodyFontFor(true);
      const size = 7.4;
      const labelWidth = font.widthOfTextAtSize(label, size);
      let labelX = x + 4;

      if (column.align === "center") {
        labelX = x + (width - labelWidth) / 2;
      } else if (column.align === "right") {
        labelX = x + width - labelWidth - 4;
      }

      this.drawText(
        label,
        labelX,
        this.y + headerHeight / 2 - 3.8,
        font,
        size,
        this.colors.body
      );

      x += width;
    }

    this.y += headerHeight;
  }

  private signatureColumnHeight(
    column: SignatureColumnDef,
    columnWidth: number
  ) {
    let height = 18 + 2;

    const captionLines = wrapText(
      column.caption,
      this.bodyFontFor(true),
      6.8,
      columnWidth
    );

    height += captionLines.length * 8.6;

    if (column.titleField !== undefined) {
      height += 23;
    } else if (column.role !== undefined) {
      const roleLines = wrapText(
        column.role,
        this.bodyFontFor(false, true),
        7.3,
        columnWidth
      );

      height += roleLines.length * 9 + 2;
    }

    if (column.dateField !== undefined) {
      height += 23;
    }

    return height;
  }

  private drawSignatureDetail(
    column: SignatureColumnDef,
    x: number,
    cursor: number,
    columnWidth: number
  ) {
    if (column.titleField !== undefined) {
      const titleDef = this.fieldMap.get(column.titleField);

      if (titleDef !== undefined) {
        this.drawInlineField(titleDef, x, cursor + 2, columnWidth, {
          label: titleDef.label,
        });

        return cursor + 23;
      }

      return cursor;
    }

    if (column.role === undefined) {
      return cursor;
    }

    const roleFont = this.bodyFontFor(false, true);
    const roleLines = wrapText(column.role, roleFont, 7.3, columnWidth);

    let roleTop = cursor;

    for (const line of roleLines) {
      this.drawText(line, x, roleTop, roleFont, 7.3, this.colors.muted);
      roleTop += 9;
    }

    return roleTop + 2;
  }

  private drawSignatureColumn(
    column: SignatureColumnDef,
    x: number,
    top: number,
    columnWidth: number
  ) {
    let cursor = top;
    const nameDef = this.fieldMap.get(column.nameField);

    if (nameDef !== undefined) {
      this.drawInlineField(nameDef, x, cursor, columnWidth, {
        showLabel: false,
      });
    }

    cursor += 18;

    const captionFont = this.bodyFontFor(true);

    const captionLines = wrapText(
      column.caption,
      captionFont,
      6.8,
      columnWidth
    );

    for (const line of captionLines) {
      this.drawText(line, x, cursor, captionFont, 6.8, this.colors.muted);
      cursor += 8.6;
    }

    cursor = this.drawSignatureDetail(column, x, cursor + 2, columnWidth);

    if (column.dateField !== undefined) {
      const dateDef = this.fieldMap.get(column.dateField);

      if (dateDef !== undefined) {
        this.drawInlineField(dateDef, x, cursor + 2, columnWidth, {
          label: dateDef.label,
        });
        cursor += 23;
      }
    }

    return cursor;
  }

  private drawSignature(
    columns: SignatureColumnDef[],
    align?: "center" | "left" | "right",
    widthRatio?: number
  ) {
    if (columns.length === 0) {
      return;
    }

    const gap = 16;
    let left = CONTENT_LEFT;
    let totalWidth = CONTENT_WIDTH;

    if (
      columns.length === 1 &&
      (align !== undefined || widthRatio !== undefined)
    ) {
      totalWidth = CONTENT_WIDTH * (widthRatio ?? 0.55);

      if (align === "right") {
        left = CONTENT_RIGHT - totalWidth;
      } else if (align === "center") {
        left = CONTENT_LEFT + (CONTENT_WIDTH - totalWidth) / 2;
      }
    }

    const columnWidth =
      (totalWidth - gap * (columns.length - 1)) / columns.length;

    const requiredHeight = Math.max(
      ...columns.map((column) =>
        this.signatureColumnHeight(column, columnWidth)
      )
    );

    this.ensure(requiredHeight + 10);

    let maxBottom = this.y;
    const top = this.y;

    for (const [index, column] of columns.entries()) {
      const x = left + index * (columnWidth + gap);
      const bottom = this.drawSignatureColumn(column, x, top, columnWidth);
      maxBottom = Math.max(maxBottom, bottom);
    }

    this.y = maxBottom + 10;
  }

  private drawChecklist(names: string[], columns: 1 | 2) {
    const items = names.flatMap((name) => {
      const item = this.fieldMap.get(name);

      return item === undefined ? [] : [item];
    });

    const gap = 18;
    const columnCount = Math.max(1, columns);
    const columnWidth = (CONTENT_WIDTH - gap * (columnCount - 1)) / columnCount;

    for (let index = 0; index < items.length; index += columnCount) {
      const row = items.slice(index, index + columnCount);

      const rowLines = row.map((item) =>
        wrapText(item.label, this.fonts.helvetica, 8.6, columnWidth - 18)
      );

      const rowHeight = Math.max(
        19,
        ...rowLines.map((lines) => lines.length * 10.2 + 8)
      );

      if (this.y + rowHeight > PAGE_HEIGHT - MARGIN_BOTTOM) {
        this.page = this.newPage();
      }

      for (const [columnIndex, item] of row.entries()) {
        const x = CONTENT_LEFT + columnIndex * (columnWidth + gap);

        this.page.drawRectangle({
          x,
          y: pdfY(this.y + 12),
          width: 11,
          height: 11,
          color: this.colors.white,
          borderColor: this.colors.body,
          borderWidth: 0.8,
        });

        if (isChecked(this.values, item.name)) {
          this.page.drawLine({
            start: { x: x + 2, y: pdfY(this.y + 7.2) },
            end: { x: x + 4.5, y: pdfY(this.y + 9.8) },
            thickness: 1.2,
            color: this.colors.body,
          });
          this.page.drawLine({
            start: { x: x + 4.5, y: pdfY(this.y + 9.8) },
            end: { x: x + 9, y: pdfY(this.y + 3.2) },
            thickness: 1.2,
            color: this.colors.body,
          });
        }

        const lines = rowLines[columnIndex] ?? [];

        for (const [lineIndex, line] of lines.entries()) {
          this.drawText(
            line,
            x + 18,
            this.y + 1 + lineIndex * 10.2,
            this.fonts.helvetica,
            8.6,
            this.colors.body
          );
        }
      }

      this.y += rowHeight;
    }

    this.y += 4;
  }
}

export const generateFormPdf = async (
  form: OjtFormDef,
  values: FormValues,
  options: PdfGenerationOptions = {}
) => {
  const pdfLib = await import("pdf-lib");
  const doc = await pdfLib.PDFDocument.create();

  const fonts: Fonts = {
    times: await doc.embedFont(pdfLib.StandardFonts.TimesRoman),
    timesBold: await doc.embedFont(pdfLib.StandardFonts.TimesRomanBold),
    timesBoldItalic: await doc.embedFont(
      pdfLib.StandardFonts.TimesRomanBoldItalic
    ),
    timesItalic: await doc.embedFont(pdfLib.StandardFonts.TimesRomanItalic),
    helvetica: await doc.embedFont(pdfLib.StandardFonts.Helvetica),
    helveticaBold: await doc.embedFont(pdfLib.StandardFonts.HelveticaBold),
    helveticaBoldOblique: await doc.embedFont(
      pdfLib.StandardFonts.HelveticaBoldOblique
    ),
    helveticaOblique: await doc.embedFont(
      pdfLib.StandardFonts.HelveticaOblique
    ),
  };

  const logo = await doc.embedPng(decodeLogo());

  const photoImages = await Promise.all(
    form.fields
      .filter((fieldDef) => fieldDef.kind === "photo")
      .map(async (fieldDef) => {
        try {
          const image = await embedPhoto(doc, values[fieldDef.name] ?? "");

          return { field: fieldDef.name, image };
        } catch {
          return { field: fieldDef.name, image: undefined };
        }
      })
  );

  const photos = new Map<string, PDFImage>();

  for (const item of photoImages) {
    if (item.image !== undefined) {
      photos.set(item.field, item.image);
    }
  }

  const renderer = new FormPdfRenderer(
    pdfLib,
    form,
    values,
    doc,
    fonts,
    options.showFieldLabels !== false,
    logo,
    photos
  );

  renderer.render();

  for (const page of doc.getPages()) {
    const size = page.getSize();

    if (size.width !== LETTER_WIDTH_PT || size.height !== LETTER_HEIGHT_PT) {
      throw new Error("Every OJT form page must use US Letter size.");
    }
  }

  return await renderer.result();
};
