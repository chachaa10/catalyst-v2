import { PDFDocument, StandardFonts } from "pdf-lib";

export const reportPdf = async (rows: string[][]) => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const supported = new Set(font.getCharacterSet());
  const [header = [], ...data] = rows;
  const width = 800 / header.length;

  const lines = (cell: string) => {
    const parts = [""];

    for (const char of cell) {
      const next = supported.has(char.codePointAt(0) ?? 0) ? char : "?";
      const last = parts.at(-1) ?? "";

      if (font.widthOfTextAtSize(last + next, 9) > width - 6) {
        parts.push(next);
      } else {
        parts[parts.length - 1] = last + next;
      }
    }

    return parts;
  };

  const draw = (
    page: ReturnType<typeof doc.addPage>,
    cells: string[][],
    y: number
  ) => {
    for (const [i, parts] of cells.entries()) {
      page.drawText(parts.join("\n"), {
        x: 20 + i * width,
        y,
        font,
        size: 9,
        lineHeight: 11,
      });
    }
  };

  const newPage = () => {
    const page = doc.addPage([842, 595]);
    draw(page, header.map(lines), 567);

    return page;
  };

  let page = newPage();
  let y = 530;

  for (const row of data) {
    const cells = row.map(lines);
    const height = Math.max(...cells.map((cell) => cell.length)) * 11 + 8;

    if (y - height < 20) {
      page = newPage();
      y = 530;
    }

    draw(page, cells, y);
    y -= height;
  }

  return await doc.save();
};
