import jpeg from "jpeg-js";
import { PNG } from "pngjs";
import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { evidenceRendition, jpegRendition } from "./image-preview";

const jpegBase64 = () =>
  jpeg
    .encode(
      {
        data: Buffer.alloc(4 * 4 * 4, 255),
        height: 4,
        width: 4,
      },
      80
    )
    .data.toString("base64");

const pngBase64 = () => {
  const png = new PNG({ height: 4, width: 4 });

  png.data.fill(255);

  return PNG.sync.write(png).toString("base64");
};

const isJpeg = (value: string) => {
  const bytes = Buffer.from(value, "base64");

  return bytes[0] === 255 && bytes[1] === 216;
};

describe("image preview", () => {
  it("renders a JPEG input as a JPEG preview", async () => {
    const rendered = await Effect.runPromise(jpegRendition(jpegBase64()));

    expect(isJpeg(rendered)).toBe(true);
  });

  it("returns an empty preview for invalid input", async () => {
    const rendered = await Effect.runPromise(jpegRendition("not-an-image"));

    expect(rendered).toBe("");
  });

  it("renders a PNG evidence input as a JPEG preview", async () => {
    const rendered = await Effect.runPromise(
      evidenceRendition(pngBase64(), "PNG", 64)
    );

    expect(isJpeg(rendered)).toBe(true);
  });

  it("returns an empty preview when the format does not match", async () => {
    const rendered = await Effect.runPromise(
      evidenceRendition(pngBase64(), "JPEG", 64)
    );

    expect(rendered).toBe("");
  });
});
