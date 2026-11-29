/**
 * Reading a coach's own self-reflection back off FQ's filled-in Word form.
 *
 * FQ hand a C Diploma candidate the `Self-reflection / Action Plan` form, the
 * coach scores themselves out of three on the six areas and writes a paragraph
 * or three under each, and the filled file comes back by email. That writing
 * exists nowhere else — no register carries it, nobody re-types it, and the
 * app has no way to invent it — so the only way onto a generated document is
 * to read it out of the file the coach sent.
 *
 * Which is why this is a reader rather than a form. Blake sent Shirley
 * Orellana's filled form on 2026-11-29 and asked for the action plan content
 * and the course feedback to be added to it; the document that answers that is
 * the register's export with this table in it, and this is how the table gets
 * there. See `selfReflectionTable` in `assessment-plan-parts.ts` for the way
 * out again.
 *
 * **It reads one table and ignores the rest of the file.** The form also
 * carries the candidate block and FA's rubric appendix, both of which the
 * export already builds from the register and FA's own text. A coach's form
 * that has been re-saved by Word, Pages or Google Docs still has the table,
 * which is all this needs.
 *
 * Regex over the XML rather than a parse tree, the same bet `xlsx.ts` takes
 * and for the same reason: one known table of cells with no mixed content, and
 * a dependency for it would be a new line in `npm audit`. The one structure
 * that would break it — a table nested inside one of these cells — is not
 * something FQ's form has or a coach filling it in would make.
 */

import { AREA_CODES } from "@/lib/delivery-rubric";
import { readZip } from "@/lib/zip";

/** What the coach wrote and scored for one area. */
export type SelfReflectionArea = {
  /** Their own `/3`, where they filled it in. Half points are allowed. */
  score?: number;
  /** Their paragraphs, in order, split as the form's own cell splits them. */
  lines: string[];
};

/** A coach's self-reflection, keyed by `DeliveryArea.code`. */
export type SelfReflection = Partial<Record<string, SelfReflectionArea>>;

export class SelfReflectionError extends Error {}

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
};

function decode(xml: string) {
  return xml
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&(?:amp|lt|gt|quot|apos);/g, (m) => ENTITIES[m]);
}

/** One cell's paragraphs. A `<w:br/>` inside one starts a new line too. */
function paragraphs(cell: string) {
  const out: string[] = [];
  for (const p of cell.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)) {
    let line = "";
    for (const node of p[1].matchAll(
      /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:br\s*\/>|<w:br(?:\s[^>]*)?>/g,
    )) {
      line += node[1] === undefined ? "\n" : decode(node[1]);
    }
    for (const part of line.split("\n")) {
      const trimmed = part.replace(/\s+/g, " ").trim();
      if (trimmed) out.push(trimmed);
    }
  }
  return out;
}

function cells(row: string) {
  return [...row.matchAll(/<w:tc(?:\s[^>]*)?>([\s\S]*?)<\/w:tc>/g)].map((m) => m[1]);
}

function rows(table: string) {
  return [...table.matchAll(/<w:tr(?:\s[^>]*)?>([\s\S]*?)<\/w:tr>/g)].map((m) => m[1]);
}

/**
 * Which area a row is, off the heading in its first cell.
 *
 * Matched on the first word rather than the whole heading, because the form
 * heads the six areas at length and inconsistently — `CONTENTS – 5Rs`,
 * `PRESENTING / Engage – Explain - Exit` — and a coach who re-types a heading
 * while filling the form in changes the tail of it, never the first word.
 *
 * `MOTIVATIONAL` is the sixth area, which FA call `Environment`. FQ's own form
 * contradicts itself on that one — `MOTIVATIONAL CLIMATE` in this table and
 * `Environment` in the rubric on the next page — so both spellings land on
 * `ENVIRONMENT`, which is the code the rest of the app uses.
 */
function areaOf(heading: string) {
  const first = heading.trim().split(/[^A-Za-z]+/)[0]?.toUpperCase() ?? "";
  if (!first) return null;
  if (first === "MOTIVATIONAL") return "ENVIRONMENT";
  if (first === "CONTENTS") return "CONTENT";
  return AREA_CODES.find((code) => code === first) ?? null;
}

/**
 * A coach's own score, out of the cell the form writes `/3` in.
 *
 * `2 / 3`, `2/3`, `1.5` and a bare `2` are all things the filled forms carry;
 * `/3` on its own is the form's untouched placeholder and is not a zero. Hence
 * the anchor at the front: a pattern that only anchored at the end read the
 * `3` of an empty `/3` as a coach who scored full marks in an area they never
 * filled in. A number outside 0-3 is somebody having typed in the wrong
 * column, and is dropped rather than printed as a score FA's scale has no room
 * for.
 */
function scoreOf(cell: string) {
  const text = paragraphs(cell).join(" ");
  const match = /^(\d+(?:\.\d+)?)(?:\s*\/\s*3)?$/.exec(text.trim());
  if (!match) return undefined;
  const score = Number(match[1]);
  return score >= 0 && score <= 3 ? score : undefined;
}

/**
 * The self-reflection out of one filled form.
 *
 * Throws where the file is not one: a coach sending back the wrong attachment
 * is the likely failure, and a document built with six empty cells in it
 * would be worse than being told.
 */
export function readSelfReflection(buf: Buffer, filename = "the file"): SelfReflection {
  const zip = readZip(buf);
  const entry = zip.read("word/document.xml");
  if (!entry) {
    throw new SelfReflectionError(`${filename} is not a Word document.`);
  }
  const xml = entry.toString("utf8");

  const table = [...xml.matchAll(/<w:tbl>([\s\S]*?)<\/w:tbl>/g)]
    .map((m) => m[1])
    .find((body) => /COACH\s*SELF[\s-]*REFLECTION/i.test(body.replace(/<[^>]+>/g, "")));
  if (!table) {
    throw new SelfReflectionError(
      `${filename} has no COACH SELF-REFLECTION table. Is it FQ's self-reflection form?`,
    );
  }

  const areas: SelfReflection = {};
  for (const row of rows(table)) {
    const cs = cells(row);
    // `area | /3 | the writing`. The heading row spans the last two columns
    // and so has fewer cells; a row with no area heading is that one.
    if (cs.length < 3) continue;
    const code = areaOf(paragraphs(cs[0]).join(" "));
    if (!code) continue;
    const lines = paragraphs(cs[2]);
    const score = scoreOf(cs[1]);
    // Nothing written and nothing scored is the blank form, not a reflection.
    if (!lines.length && score === undefined) continue;
    areas[code] = { score, lines };
  }

  if (!Object.keys(areas).length) {
    throw new SelfReflectionError(`${filename} has a self-reflection table, but nothing in it.`);
  }
  return areas;
}
