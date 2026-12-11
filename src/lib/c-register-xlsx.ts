import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { readZip, writeZip, type ZipFile } from "./zip";
import { FALC_DOB_COLUMN, type CourseDetails } from "./c-register";

/**
 * FQ's 2027 C Diploma register, with a course and a roster written into it.
 *
 * The template is patched rather than rebuilt, for the reasons set out at
 * length in `fof-register-xlsx.ts`: the workbook is six sheets of formulas,
 * conditional formatting, dropdowns, print areas and a rubric, and a library
 * that round-trips it drops the extension-list validations. Two sheets are
 * written — `Course Info` and `Data From FALC` — and every other part comes
 * through byte for byte, formulas included. The Attendance and Assessment
 * sheets fill themselves from those two.
 *
 * **Recalculation is forced.** The template's formula cells carry the values
 * they had when FQ last saved — `<v>0</v>` where a name should be, and an age
 * of 126 from a `DATEDIF` against an empty cell. Writing a roster under them
 * changes nothing a spreadsheet shows until something makes it recalculate, so
 * `fullCalcOnLoad` goes on the workbook. Without it the register opens looking
 * like the empty template it was.
 */

const TEMPLATE = path.join(
  process.cwd(),
  "public",
  "templates",
  "c-diploma-attendance-register-2027.xlsx",
);

/** `Course Info`, first in the workbook. */
const COURSE_SHEET = "xl/worksheets/sheet1.xml";
/** `Data From FALC`, last. Named in `workbook.xml` as `rId6`. */
const FALC_SHEET = "xl/worksheets/sheet6.xml";
const WORKBOOK = "xl/workbook.xml";
const STRINGS = "xl/sharedStrings.xml";
/**
 * The sheets whose formulas read the two that are written.
 *
 * `Attendance` pulls the names and dates of birth out of `Data From FALC`,
 * and `Assessment` pulls the names off `Attendance`, so both carry stale
 * answers until something recalculates them.
 */
const DERIVED_SHEETS = ["xl/worksheets/sheet2.xml", "xl/worksheets/sheet3.xml"];

/**
 * Style ids the template's own Course Info cells carry.
 *
 * Taken off the shipped `TBD` cells, so a filled register is formatted the way
 * FQ's hand-filled ones are. `87` is their `d/mm/yy` date format and `88`
 * their `h:mm AM/PM`, which is what makes a serial read as a date and a
 * fraction of a day read as half past eight.
 */
const DATE_STYLE = 87;
const TIME_STYLE = 88;
/** The date format that already exists on the FALC sheet's own cells. */
const FALC_DATE_STYLE = 40;

export class CRegisterTemplateError extends Error {}

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** A `yyyy-mm-dd` as Excel's day count. See the note in `fof-register-xlsx.ts`. */
function excelSerial(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return null;
  const days = Date.UTC(year, month - 1, day) / 86_400_000;
  return Math.round(days - Date.UTC(1899, 11, 30) / 86_400_000);
}

/** `HH:MM` as the fraction of a day Excel stores a time as. */
function excelTime(value: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  return (Number(match[1]) * 60 + Number(match[2])) / 1440;
}

/**
 * The workbook's string table, added to as cells are written.
 *
 * **Shared strings, not inline ones.** An inline string is the simpler thing
 * to write and is what `fof-register-xlsx.ts` uses, but this register's whole
 * point is that other sheets read these cells by formula — and LibreOffice
 * evaluates a reference to an inline-string cell as `0`. Filled that way, the
 * Attendance sheet came back with a column of zeroes where the coaches'
 * names should be for anyone not opening it in Excel. So every string written
 * here goes into `sharedStrings.xml` and the cell carries its index.
 */
class StringTable {
  private readonly added: string[] = [];
  private readonly index = new Map<string, number>();

  constructor(private readonly xml: string, private readonly existing: number) {}

  /** The index of a string, adding it to the table if it is new. */
  id(value: string) {
    const known = this.index.get(value);
    if (known !== undefined) return known;
    const at = this.existing + this.added.length;
    this.added.push(value);
    this.index.set(value, at);
    return at;
  }

  /**
   * The part, with the new strings appended.
   *
   * `count` is the number of string *cells* in the workbook and `uniqueCount`
   * the number of entries here. Both are advisory — every reader recounts —
   * but a file whose counts are plainly wrong is one that gets repaired on
   * open, so the unique count at least is kept honest.
   */
  part() {
    if (!this.added.length) return this.xml;
    const entries = this.added
      .map((value) => `<si><t xml:space="preserve">${escapeXml(value)}</t></si>`)
      .join("");
    return this.xml
      .replace(
        /uniqueCount="(\d+)"/,
        () => `uniqueCount="${this.existing + this.added.length}"`,
      )
      .replace(/<\/sst>/, `${entries}</sst>`);
  }
}

function stringCell(table: StringTable, ref: string, style: number | null, value: string) {
  const s = style === null ? "" : ` s="${style}"`;
  if (!value) return `<c r="${ref}"${s}/>`;
  return `<c r="${ref}"${s} t="s"><v>${table.id(value)}</v></c>`;
}

function numberCell(ref: string, style: number, value: number) {
  return `<c r="${ref}" s="${style}"><v>${value}</v></c>`;
}

/**
 * Put one cell's XML in place of the one already there.
 *
 * The Course Info sheet is a dozen cells laid out by hand, so each is replaced
 * where it stands rather than the rows being rewritten: that keeps the merges,
 * the validation lists down the right-hand side and the cells this does not
 * name exactly as FQ built them. A reference the template does not carry is an
 * error, not a silent no-op — it means the template has moved under us.
 */
function replaceCell(xml: string, ref: string, replacement: string) {
  const pattern = new RegExp(`<c r="${ref}"(?:[^>]*/>|[^>]*>[\\s\\S]*?</c>)`);
  if (!pattern.test(xml)) {
    throw new CRegisterTemplateError(
      `That register template has no ${ref} on its Course Info sheet, so it is not the 2027 form this fills in.`,
    );
  }
  return xml.replace(pattern, replacement);
}

function courseInfo(xml: string, course: CourseDetails, table: StringTable) {
  let out = xml;
  out = replaceCell(out, "C4", stringCell(table, "C4", 86, course.courseName));
  // C5 and C6 are each merged across to D, so the style is the merge's own.
  out = replaceCell(out, "C5", stringCell(table, "C5", 164, course.location));
  out = replaceCell(out, "C6", stringCell(table, "C6", 164, course.address));

  course.days.slice(0, 4).forEach((day, at) => {
    const row = 9 + at;
    const serial = day.date ? excelSerial(day.date) : null;
    // A day with no date keeps FQ's own "TBD" rather than coming back empty:
    // `TEXT(D9,"dddd")` beside it prints the cell's text when it is not a
    // date, which is how their template reads before a course is booked.
    out = replaceCell(
      out,
      `D${row}`,
      serial === null
        ? stringCell(table, `D${row}`, DATE_STYLE, "TBD")
        : numberCell(`D${row}`, DATE_STYLE, serial),
    );
    const start = excelTime(day.start);
    const end = excelTime(day.end);
    if (start !== null) out = replaceCell(out, `E${row}`, numberCell(`E${row}`, TIME_STYLE, start));
    if (end !== null) out = replaceCell(out, `F${row}`, numberCell(`F${row}`, TIME_STYLE, end));
  });

  return out;
}

/** The column letter for a zero-based index: 0 → A, 26 → AA. */
function columnName(index: number) {
  let name = "";
  let at = index;
  for (;;) {
    name = String.fromCharCode(65 + (at % 26)) + name;
    at = Math.floor(at / 26) - 1;
    if (at < 0) return name;
  }
}

/**
 * The export written over the `Data From FALC` sheet.
 *
 * The sheet ships empty but for a styled column F, so its `sheetData` is
 * replaced outright rather than spliced into. The dates of birth go in as
 * serials because the Attendance sheet ages each coach with `DATEDIF` against
 * them, and a date of birth as text is an age of `#VALUE!` on every row.
 */
function falcData(xml: string, grid: string[][], table: StringTable) {
  const rows = grid
    .map((cells, at) => {
      const r = at + 1;
      const written = cells
        .map((value, column) => {
          const ref = `${columnName(column)}${r}`;
          if (at > 0 && column === FALC_DOB_COLUMN && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
            const serial = excelSerial(value);
            if (serial !== null) return numberCell(ref, FALC_DATE_STYLE, serial);
          }
          return stringCell(table, ref, null, value);
        })
        .join("");
      return `<row r="${r}" spans="1:${cells.length}">${written}</row>`;
    })
    .join("");

  const width = Math.max(...grid.map((row) => row.length));
  return xml
    .replace(/<dimension ref="[^"]*"\/>/, `<dimension ref="A1:${columnName(width - 1)}${grid.length}"/>`)
    .replace(/<sheetData>[\s\S]*?<\/sheetData>/, `<sheetData>${rows}</sheetData>`);
}


/**
 * A sheet with the cached answers taken off its formulas.
 *
 * `fullCalcOnLoad` on the workbook is not enough on its own. The template's
 * formula cells carry the values FQ's last save left in them — `<v>0</v>`
 * where a coach's name goes — and a reader that honours the cache shows those
 * zeroes: LibreOffice recalculated only the volatile `DATEDIF`/`TODAY` cells
 * and left a whole register of names reading 0. A formula with no cached
 * answer has nothing to show, so every reader has to work it out.
 *
 * The type attribute goes with it. It describes the cached value, and a cell
 * still claiming `t="str"` with no value is a cell a strict reader objects to.
 */
function dropCachedValues(xml: string) {
  return xml.replace(/<c ([^>]*?)>(<f[^>]*(?:\/>|>[\s\S]*?<\/f>))<v>[\s\S]*?<\/v><\/c>/g, (
    _match,
    attributes: string,
    formula: string,
  ) => `<c ${attributes.replace(/\s*t="[^"]*"/, "")}>${formula}</c>`);
}

export type CRegisterFill = { course: CourseDetails; falc: string[][] };

export async function buildCRegister({ course, falc }: CRegisterFill): Promise<Buffer> {
  if (falc.length < 2) {
    throw new CRegisterTemplateError("There is nobody on the export to put on a register.");
  }

  let template: Buffer;
  try {
    template = await readFile(TEMPLATE);
  } catch {
    throw new CRegisterTemplateError(
      "The C Diploma register template is missing from this deployment (public/templates).",
    );
  }

  const archive = readZip(template);
  const read = (name: string) => {
    const part = archive.read(name);
    if (!part) throw new CRegisterTemplateError(`That template has no ${name}.`);
    return part.toString("utf8");
  };

  const strings = read(STRINGS);
  const unique = Number(/uniqueCount="(\d+)"/.exec(strings)?.[1] ?? 0);
  const table = new StringTable(strings, unique);

  const rewritten: Record<string, string> = {
    [COURSE_SHEET]: courseInfo(read(COURSE_SHEET), course, table),
    [FALC_SHEET]: falcData(read(FALC_SHEET), falc, table),
    [WORKBOOK]: read(WORKBOOK).replace(
      /<calcPr([^>]*?)\/>/,
      (match, attributes: string) =>
        attributes.includes("fullCalcOnLoad")
          ? match
          : `<calcPr${attributes} fullCalcOnLoad="1"/>`,
    ),
  };

  for (const sheet of DERIVED_SHEETS) rewritten[sheet] = dropCachedValues(read(sheet));

  // Last, because writing the two sheets is what fills the table.
  rewritten[STRINGS] = table.part();

  const files: ZipFile[] = archive.names.map((name) => ({
    name,
    data: name in rewritten
      ? Buffer.from(rewritten[name], "utf8")
      : (archive.read(name) as Buffer),
  }));

  return writeZip(files);
}
