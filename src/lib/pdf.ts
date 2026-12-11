/**
 * A PDF, written by hand.
 *
 * FQ's welcome pack goes to a coach as a PDF, and nothing in this deployment
 * can turn a Word file into one: LibreOffice is four hundred megabytes in an
 * image that currently installs `ca-certificates` and nothing else, and a
 * headless browser is the same bargain. The document itself is four pages of
 * text over a fixed cover, which is well inside what the format can be written
 * out as directly — the same trade this repository already took for `zip.ts`
 * and `xlsx.ts`.
 *
 * What it does: A4 pages, the three Helvetica base-14 faces, wrapped and
 * optionally justified text, horizontal rules, a full-bleed JPEG, and link
 * annotations. What it does not: embedded fonts, anything non-Latin, tables,
 * or a second image format. Add to it when a document needs more; don't reach
 * for it as a general renderer.
 *
 * Pure — no `server-only`, no filesystem. The caller reads the cover image and
 * hands the bytes in, so the layout can be unit-tested and so this file never
 * decides where a template lives.
 */


// Advance widths in 1/1000 em for WinAnsi codes 32-255, off the Adobe core
// metrics. Measuring a line is the one thing a text layout cannot do without,
// and these four arrays are the whole reason Helvetica can be used unembedded:
// every reader ships the faces, but none of them will tell us how wide a word
// is.
const REGULAR = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722,
  667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944,
  667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222,
  500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334,
  584, 350, 556, 350, 222, 556, 333, 1000, 556, 556, 333, 1000, 667, 333, 1000, 350, 611, 350,
  350, 222, 222, 333, 333, 350, 556, 1000, 333, 1000, 500, 333, 944, 350, 500, 667, 278, 333,
  556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333,
  556, 537, 278, 333, 333, 365, 556, 834, 834, 834, 611, 667, 667, 667, 667, 667, 667, 1000,
  722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722,
  722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278,
  278, 278, 278, 556, 556, 556, 556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500,
];
const BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667,
  611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
  667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556,
  278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
  350, 556, 350, 278, 556, 500, 1000, 556, 556, 333, 1000, 667, 333, 1000, 350, 611, 350, 350,
  278, 278, 500, 500, 350, 556, 1000, 333, 1000, 556, 333, 944, 350, 500, 667, 278, 333, 556,
  556, 556, 556, 280, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 611,
  556, 278, 333, 333, 365, 556, 834, 834, 834, 611, 722, 722, 722, 722, 722, 722, 1000, 722,
  667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722,
  722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 556, 556, 556, 556, 556, 278, 278,
  278, 278, 611, 611, 611, 611, 611, 611, 611, 584, 611, 611, 611, 611, 611, 556, 611, 556,
];

// The oblique faces share the roman's metrics exactly — Adobe slanted the
// outlines and left the advances alone — so there is no third and fourth table
// to carry.
const WIDTHS = { regular: REGULAR, bold: BOLD, italic: REGULAR, boldItalic: BOLD };

export type PdfFont = keyof typeof WIDTHS;

const BASE_FONT: Record<PdfFont, string> = {
  regular: "Helvetica",
  bold: "Helvetica-Bold",
  italic: "Helvetica-Oblique",
  boldItalic: "Helvetica-BoldOblique",
};

/** A4 in points, which is what the welcome pack's own section is. */
export const A4 = { width: 595.28, height: 841.89 };

/**
 * The WinAnsi code for a character, or null where the encoding has none.
 *
 * Latin-1 is WinAnsi for everything from 0xA0 up, so only the 0x80-0x9F window
 * — the smart quotes, the dashes, the ellipsis — needs naming. FQ's text is
 * full of them: the pack says ‘C’ Diploma with curly quotes in every heading,
 * and a document that renders those as `?` is one somebody notices.
 */
const HIGH: Record<string, number> = {
  "€": 128, "‚": 130, "ƒ": 131, "„": 132, "…": 133, "†": 134,
  "‡": 135, "ˆ": 136, "‰": 137, "Š": 138, "‹": 139, "Œ": 140,
  "Ž": 142, "‘": 145, "’": 146, "“": 147, "”": 148, "•": 149,
  "–": 150, "—": 151, "˜": 152, "™": 153, "š": 154, "›": 155,
  "œ": 156, "ž": 158, "Ÿ": 159,
};

function codeOf(char: string) {
  const point = char.charCodeAt(0);
  if (point === 0xa0) return 32; // A non-breaking space is still a space here.
  if (point < 256 && (point < 128 || point >= 160)) return point;
  const mapped = HIGH[char];
  return mapped ?? null;
}

/** The text as WinAnsi bytes, with anything unrepresentable as a question mark. */
function encode(text: string) {
  const out: number[] = [];
  for (const char of text) out.push(codeOf(char) ?? 63);
  return out;
}

/** How wide a string sets, in points. */
export function textWidth(text: string, font: PdfFont, size: number) {
  const table = WIDTHS[font];
  let total = 0;
  for (const code of encode(text)) total += table[code - 32] ?? 0;
  return (total * size) / 1000;
}

/**
 * A paragraph broken into lines that fit.
 *
 * Whitespace-splitting, longest-fits-first. A single word wider than the
 * column is left to overhang rather than hyphenated, because the words that do
 * that here are email addresses and a broken one is worse than a wide line.
 */
export function wrapText(text: string, font: PdfFont, size: number, width: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && textWidth(candidate, font, size) > width) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

/** A string as a PDF literal — the three characters that end one, escaped. */
function literal(text: string) {
  const bytes = encode(text).map((code) => {
    if (code === 0x28 || code === 0x29 || code === 0x5c) return `\\${String.fromCharCode(code)}`;
    if (code < 32 || code > 126) return `\\${code.toString(8).padStart(3, "0")}`;
    return String.fromCharCode(code);
  });
  return `(${bytes.join("")})`;
}

export type PdfDraw =
  | {
      kind: "text";
      text: string;
      font: PdfFont;
      size: number;
      /** From the left edge of the page, in points. */
      x: number;
      /** From the *top* of the page: the caller thinks downwards, PDF does not. */
      y: number;
      colour?: [number, number, number];
      /**
       * Extra space shared between the words so the line reaches this width.
       * Left off on the last line of a paragraph, which is why justification
       * is a property of a line here and not of a block.
       */
      justifyTo?: number;
      underline?: boolean;
    }
  | { kind: "rule"; x: number; y: number; width: number; thickness?: number }
  | { kind: "image"; x: number; y: number; width: number; height: number }
  | { kind: "link"; x: number; y: number; width: number; height: number; url: string };

export type PdfPage = {
  draws: PdfDraw[];
  /** Draw the document's one image over the whole page, under everything else. */
  coverImage?: boolean;
};

export type PdfDocument = {
  pages: PdfPage[];
  title: string;
  /**
   * A baseline JPEG, its pixel dimensions, or nothing. One image, because one
   * is what the welcome pack has and a general image table is a feature with
   * no caller.
   */
  image?: { data: Buffer; width: number; height: number };
};

function contentStream(page: PdfPage, image: PdfDocument["image"]) {
  const ops: string[] = [];

  if (page.coverImage && image) {
    // Full bleed. The cover is a rendering of FQ's own page at A4, so it is
    // stretched to the page rather than fitted inside a margin.
    ops.push(`q ${A4.width} 0 0 ${A4.height} 0 0 cm /Im0 Do Q`);
  }

  for (const draw of page.draws) {
    if (draw.kind === "rule") {
      const y = A4.height - draw.y;
      ops.push(
        `q ${draw.thickness ?? 0.75} w 0 0 0 RG ${draw.x} ${y} m ${draw.x + draw.width} ${y} l S Q`,
      );
      continue;
    }
    if (draw.kind === "image" && image) {
      const y = A4.height - draw.y - draw.height;
      ops.push(`q ${draw.width} 0 0 ${draw.height} ${draw.x} ${y} cm /Im0 Do Q`);
      continue;
    }
    if (draw.kind !== "text") continue;

    const y = A4.height - draw.y;
    const colour = draw.colour ?? [0, 0, 0];
    // Word spacing, not a per-word placement: one `Tw` justifies the line and
    // leaves the text one string, which keeps it selectable and copyable as a
    // sentence rather than as a column of words.
    let spacing = 0;
    if (draw.justifyTo) {
      const gaps = draw.text.split(" ").length - 1;
      const slack = draw.justifyTo - textWidth(draw.text, draw.font, draw.size);
      if (gaps > 0 && slack > 0) spacing = slack / gaps;
    }
    ops.push(
      `BT ${colour.join(" ")} rg /F-${draw.font} ${draw.size} Tf ${spacing.toFixed(
        3,
      )} Tw 1 0 0 1 ${draw.x.toFixed(2)} ${y.toFixed(2)} Tm ${literal(draw.text)} Tj ET`,
    );
    if (draw.underline) {
      const width = textWidth(draw.text, draw.font, draw.size) + spacing * (draw.text.split(" ").length - 1);
      const under = y - draw.size * 0.12;
      ops.push(
        `q ${(draw.size * 0.05).toFixed(2)} w ${colour.join(" ")} RG ${draw.x} ${under} m ${
          draw.x + width
        } ${under} l S Q`,
      );
    }
  }

  return ops.join("\n");
}

/**
 * The document as a file.
 *
 * A flat, uncompressed PDF 1.4: one object per page, one per content stream,
 * the four fonts and the image, then a cross-reference table. Uncompressed
 * because these are forty kilobytes of text and a `FlateDecode` stream would
 * save a few of them at the cost of being unreadable when something is wrong.
 */
export function renderPdf(document: PdfDocument): Buffer {
  const objects: (string | Buffer)[] = [];
  const add = (body: string | Buffer) => {
    objects.push(body);
    return objects.length; // Object numbers start at 1.
  };

  const fontIds: Record<string, number> = {};
  for (const font of Object.keys(BASE_FONT) as PdfFont[]) {
    fontIds[font] = add(
      `<< /Type /Font /Subtype /Type1 /BaseFont /${BASE_FONT[font]} /Encoding /WinAnsiEncoding >>`,
    );
  }

  let imageId: number | null = null;
  if (document.image) {
    const header = Buffer.from(
      `<< /Type /XObject /Subtype /Image /Width ${document.image.width} /Height ${document.image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${document.image.data.length} >>\nstream\n`,
      "latin1",
    );
    imageId = add(Buffer.concat([header, document.image.data, Buffer.from("\nendstream", "latin1")]));
  }

  // Each page costs two objects — its content stream and the page itself — and
  // the page tree comes straight after them. Worked out ahead of time because
  // a page has to name its parent, and checked below.
  const pagesId = objects.length + document.pages.length * 2 + 1;
  const pageIds: number[] = [];
  for (const page of document.pages) {
    const stream = contentStream(page, document.image);
    const contentId = add(`<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`);

    const links = page.draws
      .filter((draw): draw is Extract<PdfDraw, { kind: "link" }> => draw.kind === "link")
      .map(
        (link) =>
          `<< /Type /Annot /Subtype /Link /Border [0 0 0] /Rect [${link.x.toFixed(2)} ${(
            A4.height -
            link.y -
            link.height
          ).toFixed(2)} ${(link.x + link.width).toFixed(2)} ${(A4.height - link.y).toFixed(
            2,
          )}] /A << /S /URI /URI ${literal(link.url)} >> >>`,
      );

    const resources = [
      `/Font << ${(Object.keys(BASE_FONT) as PdfFont[])
        .map((font) => `/F-${font} ${fontIds[font]} 0 R`)
        .join(" ")} >>`,
      imageId ? `/XObject << /Im0 ${imageId} 0 R >>` : "",
    ]
      .filter(Boolean)
      .join(" ");

    pageIds.push(
      add(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${A4.width} ${A4.height}] /Resources << ${resources} >> /Contents ${contentId} 0 R${
          links.length ? ` /Annots [${links.join(" ")}]` : ""
        } >>`,
      ),
    );
  }

  const actualPagesId = add(
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`,
  );
  // The page objects were written with the id this was going to get, so if the
  // arithmetic above ever drifts the file breaks loudly rather than quietly.
  if (actualPagesId !== pagesId) throw new Error("PDF page tree numbering is out of step.");

  const infoId = add(`<< /Title ${literal(document.title)} /Producer (Coach Education) >>`);
  const catalogId = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);

  const chunks: Buffer[] = [Buffer.from("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n", "latin1")];
  let offset = chunks[0].length;
  const offsets: number[] = [];
  objects.forEach((body, at) => {
    const head = Buffer.from(`${at + 1} 0 obj\n`, "latin1");
    const tail = Buffer.from("\nendobj\n", "latin1");
    const chunk = Buffer.concat([
      head,
      typeof body === "string" ? Buffer.from(body, "latin1") : body,
      tail,
    ]);
    offsets.push(offset);
    offset += chunk.length;
    chunks.push(chunk);
  });

  const xref = [`xref\n0 ${objects.length + 1}\n`, "0000000000 65535 f \n"];
  for (const at of offsets) xref.push(`${at.toString().padStart(10, "0")} 00000 n \n`);
  chunks.push(Buffer.from(xref.join(""), "latin1"));
  chunks.push(
    Buffer.from(
      `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R /Info ${infoId} 0 R >>\nstartxref\n${offset}\n%%EOF\n`,
      "latin1",
    ),
  );

  return Buffer.concat(chunks);
}

/**
 * A baseline JPEG's pixel dimensions, off its own frame header.
 *
 * A PDF image XObject has to declare its size, and the only honest source for
 * it is the file. Walks the segment chain rather than scanning for the marker,
 * because `FFC0` turns up inside entropy-coded data often enough to matter.
 */
export function jpegSize(data: Buffer) {
  if (data.readUInt16BE(0) !== 0xffd8) return null;
  let at = 2;
  while (at + 4 < data.length) {
    if (data[at] !== 0xff) return null;
    const marker = data[at + 1];
    // SOF0, SOF1, SOF2: baseline, extended sequential, progressive. The other
    // SOFn markers are arithmetic-coded or lossless and are not what a
    // renderer produces.
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      return { height: data.readUInt16BE(at + 5), width: data.readUInt16BE(at + 7) };
    }
    at += 2 + data.readUInt16BE(at + 2);
  }
  return null;
}
