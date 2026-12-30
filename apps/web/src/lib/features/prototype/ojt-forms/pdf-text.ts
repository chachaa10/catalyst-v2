const splitLongWord = (
  word: string,
  measure: (value: string) => number,
  width: number
) => {
  const pieces: string[] = [];
  let chunk = "";

  for (const character of word) {
    if (chunk.length > 0 && measure(chunk + character) > width) {
      pieces.push(chunk);
      chunk = character;
    } else {
      chunk += character;
    }
  }

  if (chunk.length > 0) {
    pieces.push(chunk);
  }

  return pieces;
};

const wordPieces = (
  word: string,
  measure: (value: string) => number,
  width: number
) => (measure(word) <= width ? [word] : splitLongWord(word, measure, width));

const appendWord = (
  lines: string[],
  current: string,
  word: string,
  measure: (value: string) => number,
  width: number
) => {
  if (current.length > 0 && measure(`${current} ${word}`) <= width) {
    return `${current} ${word}`;
  }

  if (current.length > 0) {
    lines.push(current);
  }

  const pieces = wordPieces(word, measure, width);
  lines.push(...pieces.slice(0, -1));

  return pieces.at(-1) ?? "";
};

export const wrapTextWith = (
  text: string,
  measure: (value: string) => number,
  width: number
) => {
  const lines: string[] = [];

  for (const rawParagraph of text.split("\n")) {
    const paragraph = rawParagraph.trim();

    if (paragraph.length === 0) {
      lines.push("");
      continue;
    }

    let current = "";

    for (const word of paragraph.split(/\s+/u)) {
      if (word.length > 0) {
        current = appendWord(lines, current, word, measure, width);
      }
    }

    if (current.length > 0) {
      lines.push(current);
    }
  }

  return lines.length > 0 ? lines : [""];
};
