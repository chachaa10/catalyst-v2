import { Buffer } from "node:buffer";

import { Effect } from "effect";

const maxPixels = 4_000_000;

export const jpegRendition = (value: string) =>
  Effect.tryPromise({
    try: async () => {
      const { decode, encode } = await import("jpeg-js");
      const decoded = decode(Buffer.from(value, "base64"), {
        maxMemoryUsageInMB: 64,
        maxResolutionInMP: 4,
        tolerantDecoding: false,
        useTArray: true,
      });

      return encode(
        {
          data: Buffer.from(decoded.data),
          height: decoded.height,
          width: decoded.width,
        },
        80
      )
        .data.toString("base64");
    },
    catch: (error) => error,
  }).pipe(Effect.orElseSucceed(() => ""));

const isPng = (bytes: Buffer) =>
  bytes.length >= 33 &&
  bytes[0] === 137 &&
  bytes[1] === 80 &&
  bytes[2] === 78 &&
  bytes[3] === 71 &&
  bytes[4] === 13 &&
  bytes[5] === 10 &&
  bytes[6] === 26 &&
  bytes[7] === 10;

const pngRendition = (bytes: Buffer) =>
  Effect.tryPromise({
    try: async () => {
      if (!isPng(bytes)) {
        return "";
      }

      const width = bytes.readUInt32BE(16);
      const height = bytes.readUInt32BE(20);

      if (width < 1 || height < 1 || width * height > maxPixels) {
        return "";
      }

      const [{ PNG }, { encode }] = await Promise.all([
        import("pngjs"),
        import("jpeg-js"),
      ]);
      const image = PNG.sync.read(bytes);

      return encode(
        {
          data: Buffer.from(image.data),
          height: image.height,
          width: image.width,
        },
        80
      )
        .data.toString("base64");
    },
    catch: (error) => error,
  }).pipe(Effect.orElseSucceed(() => ""));

export const evidenceRendition = (
  input: string,
  formats: string,
  maxKb: number
) =>
  Effect.gen(function* evidenceRenditionEffect() {
    const maxBytes = maxKb * 1024;

    if (
      input.length === 0 ||
      input.length > maxBytes * 2 ||
      maxKb < 1 ||
      maxKb > 2048
    ) {
      return "";
    }

    const bytes = Buffer.from(input, "base64");

    if (bytes.length < 1 || bytes.length > maxBytes) {
      return "";
    }

    if (bytes[0] === 255 && bytes[1] === 216 && formats.includes("JPEG")) {
      return yield* jpegRendition(input);
    }

    if (formats.includes("PNG") && isPng(bytes)) {
      return yield* pngRendition(bytes);
    }

    return "";
  });
