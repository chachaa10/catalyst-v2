import type { Locator } from "@playwright/test";

/** Measure the actual sRGB text and surface, including transparent layers. */
export const textContrast = (locator: Locator): Promise<number> =>
  locator.evaluate((element) => {
    const canvas = document.createElement("canvas");
    canvas.width = 2;
    canvas.height = 1;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("A canvas is needed to measure color contrast.");
    }

    const backgrounds: string[] = [];
    for (let node: Element | null = element; node; node = node.parentElement) {
      backgrounds.push(getComputedStyle(node).backgroundColor);
    }
    context.fillStyle = "white";
    context.fillRect(0, 0, 2, 1);
    for (const color of backgrounds.toReversed()) {
      context.fillStyle = color;
      context.fillRect(0, 0, 2, 1);
    }
    context.fillStyle = getComputedStyle(element).color;
    context.fillRect(1, 0, 1, 1);

    const linear = Array.from(context.getImageData(0, 0, 2, 1).data, (part) => {
      const ratio = part / 255;
      return ratio <= 0.04045
        ? ratio / 12.92
        : ((ratio + 0.055) / 1.055) ** 2.4;
    });
    const luminance = (offset: number) =>
      0.2126 * (linear[offset] ?? 0) +
      0.7152 * (linear[offset + 1] ?? 0) +
      0.0722 * (linear[offset + 2] ?? 0);
    const first = luminance(0);
    const second = luminance(4);
    return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
  });
