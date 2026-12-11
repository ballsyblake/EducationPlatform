import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { readZip, writeZip, type ZipFile } from "./zip";
import type { FofRegisterRow } from "./fof-register";

/**
 * FQ's Foundation attendance register, with a roster written into it.
 *
 * **The template is patched, not rebuilt.** The file FQ work in carries five
 * dropdowns, the conditional formatting that colours Gender / FALC / attendance
 * / rating, the 1-5 descriptors on its `Info Box` tab, the print settings and
 * three hidden column-mapping sheets. A register generated from scratch would
 * have none of that, and FQ would be handed a lookalike that behaves
 * differently the moment a CET clicks a cell. So the shipped workbook is
 * unzipped, the roster's rows are written over the sheet's XML, and it is
 * zipped back up: every part this does not name survives byte for byte.
 *
 * Why by hand rather than through a spreadsheet library: the five real
 * dropdowns are x14 *extension* validations (`<x14:dataValidation>` under
 * `extLst`), and every library that round-trips a workbook drops the extension
 * list. Losing them is losing the Region, Gender, FALC, attendance and rating
 * lists — which is most of what makes this a register rather than a table.
 *
 * The shipped template's own quirks are left exactly as FQ shipped them: the
 * `C3` validation is a `#REF!`, and the Gender list is attached to `K3`,
 * `J4:J9` and `K10:…` so rows 4-9 of the Gender column have no dropdown and
 * column J has one instead. Both are wrong in FQ's file; neither is this code's
 * to silently correct, because the register FQ keep is the one they recognise.
 */

/**
 * Where the shipped template lives.
 *
 * Under `public/` and read off disk at request time, which is the pattern the
 * logo and the signature font already use here and the one the container's
 * build is known to preserve. It holds no personal data — the one example row
 * is an "Example" with a zeroed FA number — so being fetchable costs nothing.
 */
const TEMPLATE = path.join(
  process.cwd(),
  "public",
  "templates",
  "fof-attendance-register-2026.xlsx",
);

/** The roster sheet. First in the workbook, and the only part written to. */
const SHEET = "xl/worksheets/sheet1.xml";

/** The row the roster starts on. Rows 1-2 are the banner and the headings. */
const FIRST_ROW = 3;

/**
 * The style ids row 3 of the template carries, by column.
 *
 * Taken off the shipped example row rather than invented, so a generated
 * register is formatted the way FQ's own hand-filled ones are: `A` and `J` are
 * date formats, and the rest are the bordered body cell. Written as numbers
 * because a cell with no `s` loses the border and reads as a hole in the table.
 */
const STYLES: Record<string, number> = {
  A: 33, // Course date — date format.
  B: 17,
  C: 17,
  D: 34,
  E: 34,
  F: 34,
  G: 34,
  H: 34,
  I: 34,
  J: 35, // Date of birth — date format.
  K: 17,
  L: 17,
  M: 17,
  N: 17,
  O: 17,
};

export class FofTemplateError extends Error {}

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * A `yyyy-mm-dd` as Excel's own day count.
 *
 * Day 1 is 1900-01-01 and the serial carries Lotus's phantom 29 February 1900,
 * which is why the epoch here is 1899-12-30 rather than the 31st. Computed in
 * UTC so a register built on a server in one timezone and opened in another
 * does not move a date of birth by a day.
 */
function excelSerial(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return null;
  const days = Date.UTC(year, month - 1, day) / 86_400_000;
  const epoch = Date.UTC(1899, 11, 30) / 86_400_000;
  return Math.round(days - epoch);
}

/** A cell, or nothing where there is no value — a blank still needs its style. */
function cell(column: string, row: number, value: string | number | null) {
  const style = ` s="${STYLES[column]}"`;
  const ref = `${column}${row}`;
  if (value === null || value === "") return `<c r="${ref}"${style}/>`;
  if (typeof value === "number") return `<c r="${ref}"${style}><v>${value}</v></c>`;
  // Inline, not shared: writing into `sharedStrings.xml` means keeping its
  // `count` and `uniqueCount` honest against a part this never otherwise
  // touches, and an inline string is what the format has for exactly this.
  return `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${escapeXml(
    value,
  )}</t></is></c>`;
}

export type FofRegisterFill = {
  rows: FofRegisterRow[];
  /** The `Location` column — the venue, the same on every row. */
  location: string;
  /** The `Region` column. Blank where nobody said. */
  region: string;
  /** `yyyy-mm-dd`, or null where the course has no date yet. */
  courseDate: string | null;
};

/**
 * The template with the roster written into it.
 *
 * Rows 3 onwards are replaced: the shipped example row goes, the roster takes
 * its place, and the pre-styled empty rows below it are left alone so a CET can
 * keep typing into a register that still looks like the one they were sent.
 */
export async function buildFofRegister(fill: FofRegisterFill): Promise<Buffer> {
  if (!fill.rows.length) throw new FofTemplateError("There is nobody on the export to put on a register.");

  let template: Buffer;
  try {
    template = await readFile(TEMPLATE);
  } catch {
    throw new FofTemplateError(
      "The Foundation register template is missing from this deployment (public/templates).",
    );
  }

  const archive = readZip(template);
  const original = archive.read(SHEET);
  if (!original) throw new FofTemplateError("That template has no first worksheet.");

  const xml = original.toString("utf8");
  const courseSerial = fill.courseDate ? excelSerial(fill.courseDate) : null;

  const written = fill.rows
    .map((row, at) => {
      const r = FIRST_ROW + at;
      const cells = [
        cell("A", r, courseSerial),
        cell("B", r, fill.location),
        cell("C", r, fill.region),
        cell("D", r, row.username),
        cell("E", r, row.firstName),
        cell("F", r, row.lastName),
        cell("G", r, row.course),
        cell("H", r, row.email),
        cell("I", r, row.phone),
        cell("J", r, row.dob ? excelSerial(row.dob) : null),
        // Gender, Attended Course, Rating and CET Notes: the course's to fill
        // in, not the export's to answer.
        cell("K", r, null),
        cell("L", r, row.registeredOnFalc),
        cell("M", r, null),
        cell("N", r, null),
        cell("O", r, null),
      ].join("");
      return `<row r="${r}" spans="1:15" x14ac:dyDescent="0.25">${cells}</row>`;
    })
    .join("");

  const last = FIRST_ROW + fill.rows.length - 1;
  // Drop exactly the rows being replaced and splice the new ones in at the
  // first of them, so everything below stays where the template had it.
  const lead = xml.slice(0, xml.indexOf("<sheetData>") + "<sheetData>".length);
  const body = xml.slice(lead.length);
  let spliced = false;
  const rebuilt = body.replace(/<row r="(\d+)"[\s\S]*?<\/row>/g, (match, number: string) => {
    const r = Number(number);
    if (r < FIRST_ROW || r > last) return match;
    if (spliced) return "";
    spliced = true;
    return written;
  });
  if (!spliced) throw new FofTemplateError("That template's roster does not start where expected.");

  const files: ZipFile[] = archive.names.map((name) => ({
    name,
    data: name === SHEET ? Buffer.from(lead + rebuilt, "utf8") : (archive.read(name) as Buffer),
  }));

  return writeZip(files);
}
