/**
 * Rebuilds reading order from word positions. Tesseract groups words into blocks by white
 * space, so the wide gaps between MCQ options make it read options, numbers and answers out
 * of sequence. Here words are put back into rows, and only real page columns are read separately.
 */
export interface OcrWord {
  text: string;
  confidence: number;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}

interface Segment {
  words: OcrWord[];
  x0: number;
  x1: number;
  /** Vertical centre and height of typical words, ignoring underscores and specks. */
  cy: number;
  h: number;
}

const MIN_CONFIDENCE = 30;
const RULES_ONLY = /^[|~¦‖\\]+$/;
const NUMBERED = /^[([]?[0-9০-৯]{1,3}[.)।\]]/;
const FIRST_OPTION = /^[([]?[acকগ][.)\]]/i;
const SECOND_OPTION = /^[([]?[bdখঘ][.)\]]/i;

const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1] ?? 0;

function toSegment(words: OcrWord[]): Segment {
  const sorted = [...words].sort((a, b) => a.bbox.x0 - b.bbox.x0);
  const tallest = Math.max(...sorted.map((w) => w.bbox.y1 - w.bbox.y0));
  const typical = sorted.filter((w) => w.bbox.y1 - w.bbox.y0 >= tallest * 0.5);
  return {
    words: sorted,
    x0: sorted[0]!.bbox.x0,
    x1: Math.max(...sorted.map((w) => w.bbox.x1)),
    cy: median(typical.map((w) => (w.bbox.y0 + w.bbox.y1) / 2)),
    h: median(typical.map((w) => w.bbox.y1 - w.bbox.y0)),
  };
}

function splitAt(segments: Segment[], x: number): [Segment[], Segment[]] {
  const left: Segment[] = [];
  const right: Segment[] = [];
  for (const { words } of segments) {
    const before = words.filter((w) => (w.bbox.x0 + w.bbox.x1) / 2 < x);
    const after = words.filter((w) => (w.bbox.x0 + w.bbox.x1) / 2 >= x);
    if (before.length) left.push(toSegment(before));
    if (after.length) right.push(toSegment(after));
  }
  return [left, right];
}

/** Joins pieces that sit side by side on one printed line, comparing neighbours so slanted lines still match. */
function toRows(segments: Segment[]): Segment[] {
  const rows: Segment[][] = [];
  for (const segment of [...segments].sort((a, b) => a.cy - b.cy)) {
    let best: Segment[] | undefined;
    let bestOffset = 0.65;
    for (const row of rows) {
      if (row.some((s) => Math.min(s.x1, segment.x1) - Math.max(s.x0, segment.x0) > segment.h * 0.3)) continue;
      const gap = (s: Segment) => Math.max(s.x0 - segment.x1, segment.x0 - s.x1);
      const nearest = row.reduce((a, b) => (gap(b) < gap(a) ? b : a));
      const offset = Math.abs(nearest.cy - segment.cy) / Math.max(1, Math.min(nearest.h, segment.h));
      if (offset < bestOffset) [best, bestOffset] = [row, offset];
    }
    if (best) best.push(segment);
    else rows.push([segment]);
  }
  return rows.map((row) => toSegment(row.flatMap((s) => s.words))).sort((a, b) => a.cy - b.cy);
}

/** Finds the vertical strip in [from, to] that the fewest rows cross, or null if too many do. */
function findGutter(rows: Segment[], from: number, to: number, lineHeight: number, maxCrossing: number): number | null {
  const step = Math.max(2, lineHeight / 4);
  let run: number[] = [];
  let widest: number[] = [];
  for (let x = from; x <= to; x += step) {
    const crossing = rows.filter((row) =>
      row.words.some((w, i) => {
        const next = row.words[i + 1];
        if (w.bbox.x0 <= x && w.bbox.x1 >= x) return true;
        return next && w.bbox.x1 < x && next.bbox.x0 > x && next.bbox.x0 - w.bbox.x1 < lineHeight * 0.7;
      }),
    ).length;
    if (crossing <= Math.max(1, rows.length * maxCrossing)) run.push(x);
    else run = [];
    if (run.length > widest.length) widest = [...run];
  }
  return widest.length ? widest[widest.length >> 1]! : null;
}

/** Removes the cut-off strip of a facing page: a narrow column running off the edge of the photo. */
function dropFacingPage(segments: Segment[], width: number, lineHeight: number): Segment[] {
  let kept = segments;
  for (const side of ["left", "right"] as const) {
    const [from, to] = side === "left" ? [width * 0.02, width * 0.25] : [width * 0.75, width * 0.98];
    const x = findGutter(toRows(kept), from, to, lineHeight, 0.06);
    if (x === null) continue;
    const [left, right] = splitAt(kept, x);
    const [strip, page] = side === "left" ? [left, right] : [right, left];
    if (strip.length < 2 || page.length < 3) continue;
    const cut = strip.filter((s) => (side === "left" ? s.x0 < width * 0.015 : s.x1 > width * 0.985)).length;
    // A tight crop can put question numbers or answers at the edge; those must stay.
    const useful = strip.filter((s) => /^[([]?[0-9০-৯]{1,3}[.)।\]]?$|^ans|উত্তর/i.test(s.words.map((w) => w.text).join(" "))).length;
    if (cut >= strip.length * 0.4 && useful < strip.length * 0.3) kept = page;
  }
  return kept;
}

/** Splits a two-column page. Options laid out in two columns under full-width questions don't count. */
function splitColumns(segments: Segment[], lineHeight: number): Segment[][] {
  const rows = toRows(segments);
  if (rows.length < 6) return [segments];
  const x0 = Math.min(...rows.map((r) => r.x0));
  const x1 = Math.max(...rows.map((r) => r.x1));
  const x = findGutter(rows, x0 + (x1 - x0) * 0.35, x0 + (x1 - x0) * 0.65, lineHeight, 0.12);
  if (x === null) return [segments];
  const [left, right] = splitAt(segments, x);
  const starts = toRows(right).map((r) => r.words[0]!.text);
  if (toRows(left).length < 4 || starts.length < 4) return [segments];
  const count = (pattern: RegExp) => starts.filter((s) => pattern.test(s)).length;
  // The right half of a 2×2 option grid holds only (b)/(d); a real column has its own numbers or (a)/(c).
  if (count(SECOND_OPTION) > count(FIRST_OPTION) + count(NUMBERED)) return [segments];

  // Full-width lines (page headings) divide the page into bands that are each read left, then right.
  const spanning = rows.filter((r) => r.words.some((w) => w.bbox.x0 < x - lineHeight && w.bbox.x1 > x + lineHeight));
  const bands: Segment[][] = [];
  let top = -Infinity;
  for (const heading of [...spanning, null]) {
    const bottom = heading ? heading.cy - heading.h / 2 : Infinity;
    const inBand = (s: Segment) => s.cy > top && s.cy < bottom;
    bands.push(left.filter(inBand), right.filter(inBand));
    if (heading) {
      bands.push([heading]);
      top = heading.cy + heading.h / 2;
    }
  }
  return bands.filter((b) => b.length > 0);
}

/**
 * Drops table rules, lines that are noise as a whole, and stray specks at either end.
 * A doubtful word inside a good line stays: a misread word can be corrected, a missing one goes unnoticed.
 */
function cleanLine(line: OcrWord[]): OcrWord[] {
  const words = line.filter((w) => w.text.trim() && !RULES_ONLY.test(w.text));
  const letters = words.reduce((sum, w) => sum + w.text.length, 0);
  const confidence = words.reduce((sum, w) => sum + w.confidence * w.text.length, 0) / Math.max(1, letters);
  if (confidence < MIN_CONFIDENCE) return [];
  const isSpeck = (w: OcrWord | undefined) => w && w.confidence < 50 && /^[^\p{L}\p{N}?_]$/u.test(w.text);
  while (isSpeck(words[0])) words.shift();
  while (isSpeck(words[words.length - 1])) words.pop();
  return words;
}

/** Fixes option labels misread as look-alikes, (¢) or (০) for (c), but only where the a-b-c-d sequence proves it. */
export function repairOptionLabels(text: string): string {
  let last = "";
  return text
    .replace(/(^|\s)([([]?)([a-d]|[¢€©০0]0?|৫)([.)\]])(?=\s|\p{L}|$)/gmu, (match, lead: string, open: string, label: string, close: string) => {
      let letter = label;
      if (last === "b" && /^[¢€©০0]/.test(label)) letter = "c";
      else if (last === "c" && /^[০0৫]/.test(label)) letter = "d";
      if (!/^[a-d]$/.test(letter)) return match;
      last = letter;
      return `${lead}${open}${letter}${close}`;
    })
    .replace(/\b(Ans(?:wer)?[ \t]*[:.-][ \t]*)[¢€©](?=\s|$)/gim, "$1c");
}

/** Turns the coordinates of a sideways page upright; Tesseract reads such text but reports it in photo coordinates. */
function toUpright(lines: OcrWord[][], width: number, height: number): { lines: OcrWord[][]; width: number } {
  let across = 0;
  let down = 0;
  for (const line of lines) {
    const [first, last] = [line[0], line[line.length - 1]];
    if (!first || !last || first === last) continue;
    across += Math.abs(last.bbox.x0 - first.bbox.x0);
    down += last.bbox.y0 - first.bbox.y0;
  }
  if (Math.abs(down) <= across) return { lines, width };
  const turn = ({ x0, y0, x1, y1 }: OcrWord["bbox"]) =>
    down > 0
      ? { x0: y0, x1: y1, y0: width - x1, y1: width - x0 }
      : { x0: height - y1, x1: height - y0, y0: x0, y1: x1 };
  return { lines: lines.map((line) => line.map((w) => ({ ...w, bbox: turn(w.bbox) }))), width: height };
}

export function readingOrder(rawLines: OcrWord[][], photoWidth: number, photoHeight: number): string {
  const { lines, width } = toUpright(rawLines, photoWidth, photoHeight);
  let segments = lines.map(cleanLine).filter((line) => line.length > 0).map(toSegment);
  if (!segments.length) return "";
  const lineHeight = median(segments.map((s) => s.h));
  segments = dropFacingPage(segments, width, lineHeight);

  const text = splitColumns(segments, lineHeight)
    .map((column) => {
      let previous: Segment | undefined;
      return toRows(column)
        .map((row) => {
          const gap = previous !== undefined && row.cy - previous.cy > lineHeight * 3;
          previous = row;
          return (gap ? "\n" : "") + row.words.map((w) => w.text).join(" ");
        })
        .join("\n");
    })
    .join("\n");
  return repairOptionLabels(text);
}
