import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vite-plus/test";

import { ojtForms, sampleValues } from "./catalog.ts";
import { generateFormPdf } from "./pdf-generate.ts";

const LETTER_WIDTH_PT = 612;
const LETTER_HEIGHT_PT = 792;

describe("OJT PDF output", () => {
  it("uses read-only US Letter pages for every form", async () => {
    const generated = await Promise.all(
      ojtForms.map(async (form) => ({
        form,
        result: await generateFormPdf(form, sampleValues.get(form.id) ?? {}),
      }))
    );

    const loaded = await Promise.all(
      generated.map(async ({ result }) => ({
        document: await PDFDocument.load(result.bytes, {
          updateMetadata: false,
        }),
        pageCount: result.pageCount,
      }))
    );

    for (const { document, pageCount } of loaded) {
      const pages = document.getPages();

      expect(pages).toHaveLength(pageCount);
      expect(document.getForm().getFields()).toHaveLength(0);

      for (const page of pages) {
        expect(page.getSize()).toStrictEqual({
          height: LETTER_HEIGHT_PT,
          width: LETTER_WIDTH_PT,
        });
        expect(page.getMediaBox()).toStrictEqual({
          height: LETTER_HEIGHT_PT,
          width: LETTER_WIDTH_PT,
          x: 0,
          y: 0,
        });
        expect(page.getCropBox()).toStrictEqual({
          height: LETTER_HEIGHT_PT,
          width: LETTER_WIDTH_PT,
          x: 0,
          y: 0,
        });
      }
    }
  });
});
