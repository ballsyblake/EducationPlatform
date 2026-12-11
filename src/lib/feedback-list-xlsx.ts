import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { readZip, writeZip, type ZipFile } from "./zip";

/**
 * FQ's `Feedback List`, filled in from the bundle it travels with.
 *
 * Blake's ask of 2026-12-11, with his own copy of the file attached. It is not
 * a report: it is the input to the Power Automate flow that mails each coach
 * their document, which reads a table of `First Name`, `Last Name`, `Email`,
 * `Outcome`, `Get Feedback?` and `File Name` and sends one email a row. Until
 * now that list was typed out by hand beside the zip, which is thirty rows of
 * copying names and addresses out of a register nobody wants to re-read.
 *
 * **The shipped workbook is patched, not rebuilt**, the same as the Foundation
 * register in `fof-register-xlsx.ts` and for a sharper reason: the flow reads
 * `Table1`, a real Excel table. A sheet of the same six columns without the
 * table part is a lookalike that the flow cannot see at all. So Blake's file
 * is in `public/templates` with its rows stripped out, and this writes rows
 * into it and widens the table to match.
 *
 * What was stripped, and why that file is safe to keep in the repository: the
 * thirty coaches' names and email addresses, the shared strings they lived in,
 * the OneDrive path in the workbook properties, and the calculation chain. The
 * header row, the table, its style and the column widths are his.
 *
 * **`File Name` is written, not calculated.** His copy derives it from the two
 * name columns with `… - C Diploma Assessment - On Course Pass` on the end,
 * which is right for the bundle he built it from and wrong for every other:
 * the same export produces action plans, and the B Diploma's two documents are
 * named differently again. The export knows what it called each file, so it
 * says so, and the calculated column is gone from the template.
 */

/** Blake's workbook, rows removed. Read off disk, like the Foundation one. */
const TEMPLATE = path.join(process.cwd(), "public", "templates", "feedback-list.xlsx");

const SHEET = "xl/worksheets/sheet1.xml";
const TABLE = "xl/tables/table1.xml";

/** Row 1 is the header, which the template keeps. */
const FIRST_ROW = 2;

export class FeedbackListError extends Error {}

export type FeedbackListRow = {
  firstName: string;
  lastName: string;
  /** Null where the register's `Data From FALC` sheet does not name them. */
  email: string | null;
  /** The register's own Outcome column, or the classification where it is blank. */
  outcome: string;
  /** The document this coach is being sent, without its `.docx`. */
  fileName: string;
};

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * One cell, as an inline string.
 *
 * Inline rather than shared for the reason the Foundation register gives:
 * writing into `sharedStrings.xml` means keeping its `count` and `uniqueCount`
 * honest against a part nothing else here touches.
 *
 * A blank cell is written as an empty `<c>` rather than left out, because the
 * flow reads the table row by row and a missing cell shifts nothing but does
 * read as the column not being there at all.
 */
function cell(column: string, row: number, value: string | null) {
  const ref = `${column}${row}`;
  if (!value) return `<c r="${ref}"/>`;
  return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(
    value,
  )}</t></is></c>`;
}

export async function buildFeedbackList(rows: FeedbackListRow[]): Promise<Buffer> {
  if (!rows.length) {
    throw new FeedbackListError("There is nobody in this bundle to put on a feedback list.");
  }

  let template: Buffer;
  try {
    template = await readFile(TEMPLATE);
  } catch {
    throw new FeedbackListError(
      "The feedback list template is missing from this deployment (public/templates).",
    );
  }

  const archive = readZip(template);
  const sheet = archive.read(SHEET)?.toString("utf8");
  const table = archive.read(TABLE)?.toString("utf8");
  if (!sheet || !table) throw new FeedbackListError("That template is not the feedback list.");

  const written = rows
    .map((row, at) => {
      const r = FIRST_ROW + at;
      const cells = [
        cell("A", r, row.firstName),
        cell("B", r, row.lastName),
        cell("C", r, row.email),
        cell("D", r, row.outcome),
        // Every coach in the bundle has a document, so every row is one to
        // send. The column is here because the flow reads it, and because
        // somebody pulling a coach out of a mailing does it by typing `No`
        // rather than by deleting a row and renumbering what is left.
        cell("E", r, "Yes"),
        cell("F", r, row.fileName),
      ].join("");
      return `<row r="${r}" spans="1:6">${cells}</row>`;
    })
    .join("");

  const last = FIRST_ROW + rows.length - 1;
  const filled = sheet
    .replace("</sheetData>", `${written}</sheetData>`)
    .replace('<dimension ref="A1:F1"/>', `<dimension ref="A1:F${last}"/>`);
  // The table has to grow with the rows or the flow reads an empty table: its
  // own `ref` and its filter's, which the template keeps at the header row.
  const grown = table.replace(/ref="A1:F1"/g, `ref="A1:F${last}"`);
  if (filled === sheet || grown === table) {
    throw new FeedbackListError("That template is not the feedback list this expects.");
  }

  const files: ZipFile[] = archive.names.map((name) => ({
    name,
    data:
      name === SHEET
        ? Buffer.from(filled, "utf8")
        : name === TABLE
          ? Buffer.from(grown, "utf8")
          : (archive.read(name) as Buffer),
  }));

  return writeZip(files);
}
