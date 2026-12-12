const palettePattern =
  /\b(?:bg|text|border|ring|fill|stroke|from|to|via|divide|outline|decoration|shadow|accent|caret|placeholder|inset-ring)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}(?:\/\d{1,3})?\b/gu;

const monochromePattern =
  /\b(?:bg|text|border|ring|fill|stroke)-(?:white|black)(?:\/\d{1,3})?\b/gu;

const arbitraryColorPattern =
  /\[[^\]]*(?:#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|oklch|oklab)\()[^\]]*\]/gu;

const hexPattern =
  /(?<![\w/-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})(?![0-9a-fA-F-])/gu;

const functionalPattern = /\b(?:rgb|rgba|hsl|hsla|oklch|oklab)\([^)]*\)/gu;

const patterns = [
  palettePattern,
  monochromePattern,
  arbitraryColorPattern,
  hexPattern,
  functionalPattern,
];

const excludedSegments = [
  "/components/ui/",
  "/features/design-system/",
  "/routes/design-system/",
  "/test/",
  "/email-templates",
  "/highlighter",
  "/use-highlighted-code",
];

const isExcluded = (filename) =>
  excludedSegments.some((segment) => filename.includes(segment));

const createNoHardcodedColors = (context) => {
  if (isExcluded(context.physicalFilename.replaceAll("\\", "/"))) {
    return {};
  }

  return {
    Program(node) {
      const text = context.sourceCode.getText();

      for (const pattern of patterns) {
        for (const match of text.matchAll(pattern)) {
          const loc = context.sourceCode.getLocForIndex
            ? context.sourceCode.getLocForIndex(match.index)
            : undefined;

          context.report({
            loc,
            message: `Hardcoded color \`${match[0]}\`. Use a global token from src/app.css (for example bg-state-success-soft, text-state-danger-ink, bg-destructive, bg-primary, bg-scrim).`,
            node,
          });
        }
      }
    },
  };
};

const noHardcodedColors = {
  create: createNoHardcodedColors,
  meta: {
    schema: [],
    type: "problem",
  },
};

export default {
  meta: { name: "catalyst-colors" },
  rules: { "no-hardcoded-colors": noHardcodedColors },
};
