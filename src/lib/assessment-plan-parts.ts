import "server-only";

import {
  AlignmentType,
  BorderStyle,
  HeightRule,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";
import { AREA_CODES } from "@/lib/delivery-rubric";
import { APPENDIX_LEVELS, FA_RUBRIC_APPENDIX } from "@/lib/fa-rubric-appendix";
import { FULL_WIDTH, para, text } from "@/lib/fq-docx";
import type { SelfReflection } from "@/lib/self-reflection-file";
import { SIGNATURE_FONT, SIGNATURE_SIZE } from "@/lib/signature-font";
import type {
  DeliveryLevel,
  ParsedRegister,
  RegisterCoach,
  RegisterDelivery,
} from "@/lib/register-file";

/**
 * The parts FQ's two assessment forms have in common.
 *
 * The C Diploma form (`assessment-plan-docx.ts`) and the B Diploma's two
 * (`b-diploma-docx.ts`) are genuinely different documents — different titles,
 * different tick tables, different rubrics, and the B carries a development
 * plan page the C has no equivalent of. What they are not different about is
 * the furniture: the same candidate block in the same four column widths, the
 * same delivery write-ups side by side, the same palette lifted from FQ's own
 * fills, the same hairline rule and cell padding, the same sign-off.
 *
 * That shared half lives here so the two layouts can diverge where FQ's
 * paperwork diverges and nowhere else. It is the same reasoning as the brand
 * furniture in `fq-docx.ts`, one level down: that file is Football Queensland's
 * letterhead, this one is their assessment form's bones.
 */

/* -------------------------------- Palette -------------------------------- */

// Lifted from the templates' own fills, by hex, rather than approximated from
// the app's palette. These are the colours a CET sees on the form they already
// use; a near miss reads as a different document.
export const SHADE = "F2F2F2"; // Label cells and the total-score cell.
export const NYC_FILL = "FFC0B8"; // Not Yet Competent, and the delivery headings.
export const COMPETENT_FILL = "FFEFAD";
export const HIGHLY_FILL = "BFEFAE";

/**
 * The three levels as a fill and as a text colour.
 *
 * The fills are FQ's own, off the grading band they already print. The text
 * colours are Excel's — `9C0006`, `9C5700`, `006100`, the fonts that come with
 * its Bad, Neutral and Good cell styles — because that is literally where they
 * come from: FQ paste a write-up out of the register's shaded cell and Word
 * keeps the colour it was typed in. Matthew Mckay's feedback letter carries
 * `006100` on every run for exactly that reason.
 */
export const LEVEL_FILL: Record<DeliveryLevel, string> = {
  NYC: NYC_FILL,
  C: COMPETENT_FILL,
  HC: HIGHLY_FILL,
};

export const LEVEL_TEXT: Record<DeliveryLevel, string> = {
  NYC: "9C0006",
  C: "9C5700",
  HC: "006100",
};

/** The templates' rule: one hairline, mid grey, on every edge. */
const RULE = { style: BorderStyle.SINGLE, size: 4, color: "929292" } as const;
const NONE = { style: BorderStyle.NONE, size: 0, color: "auto" } as const;

/**
 * Body text is 11pt here, not the 9pt the outcome sheet uses.
 *
 * The templates are set at 11, and size is most of why the first version read
 * as a different document however closely the structure matched: the same page
 * at 9pt looks like a dense internal report rather than something handed to a
 * coach. The delivery cells and the rubric descriptors drop to 9.5, which is
 * what the templates drop them to.
 */
export const BODY = 11;
export const SMALL = 9.5;

/**
 * The text column, in twips.
 *
 * A4 landscape is 16840 wide and the templates' margins are 1134 a side, which
 * leaves this. Every table on the page is built to it, because the templates
 * fix their columns and a table left to fit itself gets re-laid out by Word
 * around whatever happens to be in it — which, on a form whose cells are
 * deliberately empty, is nothing at all.
 */
export const TEXT_WIDTH = 16840 - 1134 * 2;

/* ------------------------------ Cell helpers ------------------------------ */

export type CellOpts = {
  fill?: string;
  span?: number;
  rowSpan?: number;
  /** Twips. The templates fix every table's columns, so this does too. */
  width?: number;
  align?: (typeof AlignmentType)[keyof typeof AlignmentType];
  middle?: boolean;
  borders?: boolean;
  /** A rule in some other colour — the development plan's boxes are maroon. */
  color?: string;
  /** Override the templates' cell margins. The rubric page sets its own. */
  pad?: { top?: number; bottom?: number; left?: number; right?: number };
};

/**
 * The templates' own cell margins: 57 twips top and bottom, the default sides.
 *
 * Named because the sides used to be arithmetic elsewhere. Don't bring that
 * back: a table nested inside one of these cells is laid out in the cell's
 * content area and ends up inset by exactly this much, which is why the
 * deliveries are a sibling table rather than a nested one.
 */
export const CELL_PAD = { top: 57, bottom: 57, left: 108, right: 108 } as const;

export function tc(children: Paragraph[], o: CellOpts = {}) {
  const rule = o.color ? { ...RULE, color: o.color } : RULE;
  return new TableCell({
    children,
    columnSpan: o.span,
    rowSpan: o.rowSpan,
    shading: o.fill ? { fill: o.fill } : undefined,
    width: o.width ? { size: o.width, type: WidthType.DXA } : undefined,
    verticalAlign: o.middle ? VerticalAlign.CENTER : undefined,
    borders:
      o.borders === false
        ? { top: NONE, bottom: NONE, left: NONE, right: NONE }
        : { top: rule, bottom: rule, left: rule, right: rule },
    margins: { ...CELL_PAD, ...o.pad },
  });
}

/** A label cell and its value, which is how the candidate block is built. */
export function labelled(label: string, value: string | null, widths: [number, number]) {
  return [
    tc([para(label, { bold: true, size: BODY })], { fill: SHADE, width: widths[0] }),
    tc([para(value || "", { size: BODY })], { width: widths[1] }),
  ];
}

/** A bulleted line, as the templates list strengths, gaps and sub-headings. */
export function bullet(content: TextRun[] | string, size = BODY) {
  return new Paragraph({
    children: typeof content === "string" ? [text(content, { size })] : content,
    bullet: { level: 0 },
    spacing: { before: 0, after: 4 },
  });
}

/**
 * The diploma as the templates write it: `‘C’ Diploma`, curly quotes and all.
 *
 * Off the register's own `B Diploma` / `C Diploma`, because the whole document
 * is headed with it and FQ's wording quotes the letter.
 */
export function quotedDiploma(qualification: string | null) {
  const letter = qualification?.trim().match(/^([abc])\b/i)?.[1]?.toUpperCase();
  return letter ? `‘${letter}’ Diploma` : (qualification?.trim() || "course");
}

/** Which of FQ's two forms a register's coaches get. */
export function isBDiploma(register: ParsedRegister) {
  return /^b\b/i.test(register.qualification?.trim() ?? "");
}

/* ------------------------------ Page blocks ------------------------------- */

/**
 * The templates' four-cell candidate block, in their own column widths.
 *
 * The right-hand pair is not the template's any more. `Accreditation Level` is
 * the widest label on the block and `‘C’ Diploma` the shortest value, so the
 * template's even-ish split spent its width on a label that never grows and
 * starved the cell beside it: `Gold Coast Knights & Gold Coast United` wrapped
 * to two lines and took the whole block with it. Blake narrowed the label to
 * what it needs and gave the rest to the location (2026-12-10). The left pair
 * is untouched — `Course Date (MM/YY)` and a name both need theirs.
 */
export function candidateBlock(coach: RegisterCoach, register: ParsedRegister) {
  const widths: [number, number] = [3666, 4129];
  const right: [number, number] = [2414, 4363];
  return new Table({
    width: FULL_WIDTH,
    columnWidths: [3666, 4129, 2414, 4363],
    rows: [
      new TableRow({
        children: [
          ...labelled("Candidate Name", coach.name, widths),
          ...labelled("Accreditation Level", quotedDiploma(register.qualification), right),
        ],
      }),
      new TableRow({
        children: [
          ...labelled("Course Date (MM/YY)", register.courseDates, widths),
          ...labelled("Course Location", register.location, right),
        ],
      }),
    ],
  });
}

/**
 * The blank line above `Comment:` and above `Action plan:`.
 *
 * An empty paragraph rather than more spacing on the heading, which is what
 * Blake put there by hand on 2026-12-10: at this size the half-point gap the
 * rest of the cell is set at ran the facts, the write-up and the action steps
 * together as one block of text, and the headings stopped reading as headings.
 * A whole 11pt line — body size, not the cell's 9.5 — is the gap he set, and
 * it is the gap between the three things a CET wants to find separately.
 *
 * The C forms only. Both of those put the write-ups on a page of their own
 * with a forced break under them, so two more lines a delivery cost nothing;
 * the B's pair run the write-ups, the letter and the sign-off down one page,
 * and the same two lines took Leo Sirianni's CET row onto a second page by
 * itself. `estimateDeliveryLines` counts them for the same reason.
 */
function gap(spaced: boolean) {
  return spaced ? [para("", { size: BODY, before: 5 })] : [];
}

/** One delivery's cell: the little form the register's own cell holds. */
export function deliveryCell(
  delivery: RegisterDelivery,
  width: number,
  color?: string,
  rating = true,
  spaced = false,
  assessor = true,
) {
  const line = (label: string, value: string | null) =>
    value
      ? [
          para([
            text(`${label}: `, { bold: true, size: SMALL, color }),
            text(value, { size: SMALL, color }),
          ]),
        ]
      : [];

  const blocks: Paragraph[] = [
    // `Assessor` is dropped from the on-course pass, Blake 2026-12-11: that
    // form goes to a coach who passed, and which CET watched which session is
    // the register's record rather than something the coach is being told.
    // The other three forms still carry it — see `assessor` on
    // `deliveryTable`.
    ...(assessor ? line("Assessor", delivery.assessor) : []),
    ...line("When", delivery.block),
    ...line("Component", delivery.component),
    ...line("Topic", delivery.topic),
  ];

  if (delivery.comment) {
    blocks.push(...gap(spaced));
    blocks.push(para("Comment:", { bold: true, size: SMALL, color, before: 5 }));
    // The write-ups are paragraphed by the assessor and reflow badly as one
    // run, so the line breaks they typed are kept.
    for (const line of delivery.comment.split(/\r?\n/).filter(Boolean)) {
      blocks.push(para(line, { size: SMALL, color }));
    }
  }

  if (delivery.actions.length) {
    blocks.push(...gap(spaced));
    blocks.push(para("Action plan:", { bold: true, size: SMALL, color, before: 5 }));
    delivery.actions.forEach((step, i) => {
      blocks.push(para(`${i + 1}. ${step}`, { size: SMALL, color }));
    });
  }

  if (rating && delivery.rating !== null) {
    blocks.push(
      para(
        [
          text("Session rating (1-5): ", { bold: true, size: SMALL, color }),
          text(String(delivery.rating), { size: SMALL, color }),
        ],
        { before: 5 },
      ),
    );
  }

  return tc(blocks.length ? blocks : [para("—", { size: SMALL, color })], { width });
}

/**
 * The practical write-ups, one column each, as both templates set them out.
 *
 * Side by side rather than stacked because that is how a CET reads them: the
 * point of the block is the arc across the deliveries, and a coach whose first
 * session was prompted throughout and whose third was not has a story that a
 * vertical list hides.
 *
 * Its own table, never nested in the box above it. A table nested in a cell is
 * laid out in that cell's content area, so it sits inset by the padding on the
 * left, and Word will not let a cell end on a table, so it appends its own
 * paragraph underneath — a band of white along the bottom. Both can be worked
 * around and both come back on a document whose write-ups are long enough to
 * split across a page, where the padding is re-applied to the continuation.
 */
export function deliveryTable(
  coach: RegisterCoach,
  width: number,
  o: {
    /** One fill for every heading, as the C form prints them. */
    headerFill?: string;
    /**
     * Colour each column by the level the CET gave that session, which the
     * register carries as the shading on the write-up cell.
     *
     * `"fill"` shades the heading and `"text"` colours the write-up, which is
     * how FQ's own two B Diploma documents do it respectively. A delivery
     * whose cell was left unshaded comes out plain either way, rather than
     * being guessed at from the 1-5 session rating.
     */
    byLevel?: "fill" | "text";
    /**
     * Print the free-text `Session Rating: n` off the register under each
     * write-up. The C form does; neither B document does, on FQ's own copies
     * or on Blake's — the B is assessed NYC / C / HC and the 1-5 number is a
     * different instrument, so putting it on a page that also ticks a level
     * invites the conversion between them that nobody has published.
     */
    rating?: boolean;
    /**
     * A blank line above `Comment:` and above `Action plan:`, which is how
     * Blake set the C forms' write-ups on 2026-12-10. See `gap`: the B's two
     * documents are laid out too tightly to afford it.
     */
    spaced?: boolean;
    /**
     * Name the CET who watched the session above their write-up. Every form
     * does but the on-course pass, which Blake took it off on 2026-12-11.
     */
    assessor?: boolean;
  } = {},
): (Paragraph | Table)[] {
  if (!coach.deliveries.length) {
    return [
      para("No practical delivery write-ups for this coach on the register's Assessment sheet.", {
        size: BODY,
      }),
    ];
  }

  const each = Math.floor(width / coach.deliveries.length);
  return [
    new Table({
      width: FULL_WIDTH,
      columnWidths: coach.deliveries.map(() => each),
      rows: [
        new TableRow({
          tableHeader: true,
          children: coach.deliveries.map((d) =>
            tc(
              [
                para(`Practical Delivery ${d.deliveryNo}`, {
                  bold: true,
                  size: BODY,
                  align: AlignmentType.CENTER,
                }),
              ],
              {
                width: each,
                fill:
                  o.byLevel === "fill" && d.level ? LEVEL_FILL[d.level] : o.headerFill,
              },
            ),
          ),
        }),
        new TableRow({
          children: coach.deliveries.map((d) =>
            deliveryCell(
              d,
              each,
              o.byLevel === "text" && d.level ? LEVEL_TEXT[d.level] : undefined,
              o.rating ?? true,
              o.spaced ?? false,
              o.assessor ?? true,
            ),
          ),
        }),
      ],
    }),
  ];
}

/**
 * Roughly how many lines of 9.5pt text one coach's write-ups will take.
 *
 * Deliberately a guess, and only ever used to decide whether a page break
 * after them is safe to force — never to change what is printed. There is no
 * layout engine here: `docx` writes the file and Word decides where the text
 * lands, so the alternative to an estimate is forcing the break blind, which
 * on a coach with three long write-ups puts one orphaned line and a page of
 * white where page two should be.
 *
 * The tallest column decides, because they sit side by side. A line is about
 * fifty characters at this size in a column a third of the text width, and
 * each label and action step costs at least one line of its own.
 *
 * Shared by both C Diploma forms: the on-course pass form it was measured
 * against, and the 2027 action plan, which puts the same write-ups in the same
 * place on the same page. Both set the write-ups `spaced`, so the two blank
 * lines a delivery are counted here; no B document uses this.
 */
const CHARS_PER_LINE = 50;

/**
 * Lines of write-up that fit under the candidate block on page one.
 *
 * Measured against the Wynnum C register rather than derived from the page
 * geometry: at 31 and 32 estimated lines a coach's write-ups sit on page one
 * with room under them, and at 40 — Michael Mason, three deliveries — they
 * run a line over. The line is drawn between, leaning low, because the cost
 * of guessing too high is the orphan this exists to avoid and the cost of
 * guessing too low is a page break one line earlier than it had to be.
 */
export const PAGE_ONE_LINES = 34;

export function estimateDeliveryLines(coach: RegisterCoach, o: { assessor?: boolean } = {}) {
  const wrapped = (value: string | null) =>
    value ? Math.max(1, Math.ceil(value.length / CHARS_PER_LINE)) : 0;
  const cell = (delivery: RegisterDelivery) => {
    let lines = 0;
    for (const value of [
      ...(o.assessor === false ? [] : [delivery.assessor]),
      delivery.block,
      delivery.component,
      delivery.topic,
    ]) {
      lines += wrapped(value);
    }
    if (delivery.comment) {
      lines += 2; // The blank line above it, and the label.
      for (const paragraph of delivery.comment.split(/\r?\n/).filter(Boolean)) {
        lines += wrapped(paragraph);
      }
    }
    if (delivery.actions.length) {
      lines += 2; // The blank line above it, and the label.
      lines += delivery.actions.reduce((sum, step) => sum + wrapped(step), 0);
    }
    return lines;
  };
  // One heading row above the lot, and the columns sit side by side, so the
  // tallest of them is the height.
  return 1 + Math.max(0, ...coach.deliveries.map(cell));
}

/**
 * The CET signature rows, off the register's own staff block.
 *
 * Narrowed to the CETs who actually assessed *this* coach. FQ's templates have
 * two signature lines because a coach is watched by two assessors; a B Diploma
 * course has five CETs on it, and five lines on a document three of them never
 * saw is a form that invites the wrong signature.
 *
 * Matched on first name, because the Assessment sheet names an assessor by
 * first name alone ("Priscilla", "Martin") and the staff block has them in
 * full. Ambiguous where a course has two Martins — then both lines print, which
 * is the right failure: the assessors know which of them it was and the
 * document does not have to guess.
 */
export function signOff(
  coach: RegisterCoach,
  register: ParsedRegister,
  o: {
    columns?: number[];
    /** Rows to run above the signatures, inside the same table. */
    before?: TableRow[];
    /**
     * A signature column per CET, which is how the C form and the B action
     * plan are signed. The B feedback letter has no signature at all and names
     * two CETs a row, because nobody countersigns a letter.
     */
    signature?: boolean;
  } = {},
) {
  const COLS = o.columns ?? [2505, 5292, 2693, 4081];
  const signature = o.signature !== false;

  // CET1..CET5 only. The staff block also carries CX Support and whoever else
  // was on the course, and they do not sign an assessment.
  const cets = register.staff.filter((s) => /^cet/i.test(s.role));
  const assessors = new Set(
    coach.deliveries.map((d) => d.assessor?.trim().split(/\s+/)[0]?.toLowerCase()).filter(Boolean),
  );
  const theirs = cets.filter((s) => assessors.has(s.name.split(/\s+/)[0].toLowerCase()));
  // Where nobody on the staff block matches — a coach with no write-ups, or an
  // assessor the sheet names differently — a form to be signed gets the
  // template's two blank lines, not every CET on the course. Five signature
  // lines on a document none of them can be shown to have assessed is the
  // wrong-signature form described above, and on the C action plan it was five
  // rows that pushed two of them onto a page of their own. The B feedback
  // letter, which nobody signs, still names the course's CETs.
  const blank = [
    { role: "CET 1", name: "" },
    { role: "CET 2", name: "" },
  ];
  const signing = theirs.length
    ? theirs
    : !signature && cets.length
      ? cets
      : blank;

  // "CET 1", "CET 2" — renumbered for the document rather than carried over as
  // CET3/CET4, which are positions on the course.
  const label = (i: number, width: number) =>
    tc([para(`CET ${i + 1}`, { size: BODY })], { fill: SHADE, width });
  const name = (value: string, width: number) =>
    tc([para(value, { size: BODY })], { width });
  // The signature column only. FQ type the CET's name where a pen would go,
  // so that one run is set in the embedded handwriting face at its own size —
  // see `signature-font.ts` for why the font travels inside the file. The
  // left-hand name cell stays in the body font: it is the record of who
  // assessed the coach, not the signature.
  const signed = (value: string, width: number) =>
    tc([para(value, { size: SIGNATURE_SIZE, font: SIGNATURE_FONT })], { width });

  const rows: TableRow[] = [];
  if (signature) {
    for (const [i, staff] of signing.entries()) {
      rows.push(
        new TableRow({
          children: [
            label(i, COLS[0]),
            name(staff.name, COLS[1]),
            tc([para("Signature", { size: BODY })], { fill: SHADE, width: COLS[2] }),
            // The CET's name again, which is how FQ sign these: they type it
            // rather than draw on it, and a column left empty for a signature
            // they are not going to draw is a column somebody has to fill in
            // by hand before the document can go out. In the handwriting
            // face, so a typed signature looks like one.
            signed(staff.name, COLS[3]),
          ],
        }),
      );
    }
  } else {
    for (let i = 0; i < signing.length; i += 2) {
      const second = signing[i + 1];
      rows.push(
        new TableRow({
          children: [
            label(i, COLS[0]),
            name(signing[i].name, COLS[1]),
            ...(second
              ? [label(i + 1, COLS[2]), name(second.name, COLS[3])]
              : [
                  tc([para("", { size: BODY })], { width: COLS[2] }),
                  tc([para("", { size: BODY })], { width: COLS[3] }),
                ]),
          ],
        }),
      );
    }
  }

  return new Table({
    width: FULL_WIDTH,
    columnWidths: COLS,
    rows: [...(o.before ?? []), ...rows],
  });
}

/* ---------------------------- FA's rubric page ---------------------------- */

/** The appendix's four level headings, which are a traffic light. */
const APPENDIX_FILLS = ["A6A6A6", "EE0000", "FFC000", "00B050"];

/**
 * The rubric page's own geometry, so the grid fills the page it is given.
 *
 * FA print this as a page, not as a table that happens to be on one: the grid
 * runs from under the heading to the foot of the paper and the rows share the
 * height out between them. Left to itself Word sizes every row to its text,
 * which packs three areas of short prose into the top half of a landscape
 * page and leaves a third of it white underneath — which is what Blake sent
 * back on 2026-12-03.
 *
 * So the rows are given a minimum height rather than left to the content. A4
 * landscape is 11906 twips tall, both C forms are at 1134 a side, and what the
 * heading paragraph and the level row take off that is measured off the
 * rendered page rather than guessed.
 *
 * `ATLEAST`, not `EXACT`: a row whose descriptors genuinely run longer than
 * its share grows instead of having its text clipped, which is the one failure
 * mode worse than a short page.
 */
const APPENDIX_PAGE = {
  /** A4 landscape, less the C forms' 1134 margins. */
  body: 11906 - 1134 * 2,
  /** The heading paragraph: one 11pt line and the space under it. */
  heading: 620,
  /** The level row: one 11pt line and this page's cell padding. */
  headerRow: 410,
  /**
   * Held back from the division.
   *
   * A minimum is a minimum: Word and LibreOffice each round one up by a
   * little, and three rows adding up to the last twip of the page put the
   * third on a page of its own.
   *
   * Four hundred was not enough. The rows took the whole page in LibreOffice
   * and ran past it in Word — the heading and the level row are both taller
   * there than the figures above say — so the rubric's last area went onto a
   * third page and a four-page form came out five. Blake found it on Aaron
   * Dekker's on-course pass on 2026-12-10 and dragged the rows back by hand;
   * 1612 is what his copy holds back, and it leaves the first rubric page's
   * three areas at almost exactly the height of their own text. The rubric is
   * two pages and the stretch only takes up slack that is genuinely spare.
   */
  slack: 1612,
} as const;

/** The rubric page's padding, which is roomier than the forms' own cells. */
const APPENDIX_PAD = { top: 142, bottom: 142, left: 142, right: 142 } as const;

/**
 * Roughly how tall a run of text is in a column of this width.
 *
 * The same kind of guess as `estimateDeliveryLines`, and for the same reason:
 * the layout has to know before Word does. A 9.5pt line in these columns
 * carries about one character per 104 twips of text width, and a line of it
 * is 219 twips tall; the headings column is 11pt and 253.
 *
 * It is only ever used to decide how much *spare* height a page has. An
 * estimate that reads short gives a row a minimum it was going to exceed
 * anyway, which `ATLEAST` absorbs; one that reads long leaves a little white
 * at the foot of the page. Neither changes a word of what is printed.
 */
function estimateCellHeight(lines: string[], width: number, lineHeight: number) {
  const inner = Math.max(width - APPENDIX_PAD.left - APPENDIX_PAD.right, 500);
  const perLine = Math.max(Math.floor(inner / 104), 8);
  const wrapped = lines.reduce(
    (total, line) => total + Math.max(Math.ceil(line.length / perLine), 1),
    0,
  );
  return wrapped * lineHeight + APPENDIX_PAD.top + APPENDIX_PAD.bottom;
}

/** What one area's row takes at its natural height: its tallest cell. */
function appendixNaturalHeight(area: (typeof FA_RUBRIC_APPENDIX)[number], cols: number[]) {
  const heading = estimateCellHeight(area.heading, cols[0], 253);
  return Math.max(
    heading,
    ...area.levels.map((descriptor, i) =>
      estimateCellHeight(descriptor.split("\n"), cols[i + 1], 219),
    ),
  );
}

/**
 * The minimum height for each area row on one page of the rubric.
 *
 * The spare height is shared out evenly on top of what each row needs, rather
 * than every row being given the same total. Even totals is the obvious
 * version and it is wrong: `Coaching`'s descriptors are three times the length
 * of `Objective`'s, so a row told to be a third of the page when its text
 * already fills half of it pushes the page's last area onto a page of its own
 * — which is exactly what the first cut of this did, and it turned the
 * on-course pass form into five pages.
 *
 * Returns nothing where the page is already full, leaving Word to size the
 * rows as it did before.
 */
function appendixRowHeights(areas: (typeof FA_RUBRIC_APPENDIX)[number][], cols: number[]) {
  const usable =
    APPENDIX_PAGE.body -
    APPENDIX_PAGE.heading -
    APPENDIX_PAGE.headerRow -
    APPENDIX_PAGE.slack;
  const natural = areas.map((area) => appendixNaturalHeight(area, cols));
  const spare = usable - natural.reduce((sum, height) => sum + height, 0);
  if (spare <= 0) return null;
  const share = Math.floor(spare / areas.length);
  return natural.map((height) => height + share);
}

/**
 * FA's descriptor grid, which is the reference the six scores are given
 * against, on a page of its own.
 *
 * Shared by both C Diploma documents and by neither B document, which carry
 * FQ's own three-level rubric instead (`b-diploma-rubric.ts`). It takes its
 * column widths rather than owning them because the two C forms are set at
 * different margins — FQ's 9 November assessment form at 720 a side and the
 * on-course pass form at 1134 — so the five columns are not the same five
 * columns on each.
 *
 * `perPage` breaks it into pages of that many areas, each with the level
 * headings repeated above it. Left out, the six run as one table and Word
 * puts the break wherever the page happens to run out, which is how the
 * sixth area ends up alone under a repeated header. Three and three is what
 * the on-course pass form asks for; see the note on `cOnCourseBlocks`.
 */
export function faRubricAppendix(
  cols: number[],
  o: { perPage?: number } = {},
): (Paragraph | Table)[] {
  const header = () =>
    new TableRow({
      tableHeader: true,
      children: [
        tc(
          [para("Assessment Area", { bold: true, size: BODY, align: AlignmentType.CENTER })],
          { width: cols[0], middle: true, pad: APPENDIX_PAD },
        ),
        ...APPENDIX_LEVELS.map((level, i) =>
          tc(
            [
              para(level, {
                bold: true,
                size: BODY,
                color: "FFFFFF",
                align: AlignmentType.CENTER,
              }),
            ],
            {
              fill: APPENDIX_FILLS[i],
              width: cols[i + 1],
              middle: true,
              pad: APPENDIX_PAD,
            },
          ),
        ),
      ],
    });

  const areaRow = (area: (typeof FA_RUBRIC_APPENDIX)[number], height: number | null) =>
    new TableRow({
      cantSplit: true,
      height: height ? { value: height, rule: HeightRule.ATLEAST } : undefined,
      children: [
        tc(
          [
            para(area.heading[0], {
              bold: true,
              size: BODY,
              align: AlignmentType.CENTER,
            }),
            ...area.heading.slice(1).map((sub) => bullet(sub)),
          ],
          { width: cols[0], middle: true, pad: APPENDIX_PAD },
        ),
        ...area.levels.map((descriptor, i) =>
          tc(
            descriptor
              .split("\n")
              .map((line) => para(line, { size: SMALL, align: AlignmentType.CENTER })),
            { width: cols[i + 1], middle: true, pad: APPENDIX_PAD },
          ),
        ),
      ],
    });

  const per = o.perPage && o.perPage > 0 ? o.perPage : FA_RUBRIC_APPENDIX.length;
  const pages: (typeof FA_RUBRIC_APPENDIX)[] = [];
  for (let i = 0; i < FA_RUBRIC_APPENDIX.length; i += per) {
    pages.push(FA_RUBRIC_APPENDIX.slice(i, i + per));
  }

  // The break belongs *to* the heading rather than sitting in a paragraph of
  // its own above it. A lone break paragraph still needs a line's height on
  // the page it leaves, and a form whose letter and signatures fill page two
  // to the last row does not have one: the empty paragraph is pushed to page
  // three, takes the break with it, and the rubric starts on page four with a
  // blank page in front of it. `pageBreakBefore` costs nothing where it
  // starts.
  return pages.flatMap((areas) => {
    const heights = appendixRowHeights(areas, cols);
    return [
      para("Football Australia Coach Education Assessment Rubric", {
        size: BODY,
        bold: true,
        align: AlignmentType.CENTER,
        // Eleven points of air under the heading rather than three. FA's page
        // sets the rubric off from its title; against a grid that now reaches
        // the foot of the page, the old gap read as the heading being stuck to
        // the table.
        after: 11,
        pageBreakBefore: true,
      }),
      new Table({
        width: FULL_WIDTH,
        columnWidths: cols,
        rows: [
          header(),
          ...areas.map((area, i) => areaRow(area, heights?.[i] ?? null)),
        ],
      }),
    ];
  });
}

/* --------------------------- Self-reflection ------------------------------ */

/**
 * The self-reflection table's grid, transcribed off FQ's own form.
 *
 * `area | /3 | the coach's writing`, at FQ's 3118 / 1277 / 10206, normalised
 * to `TEXT_WIDTH`: their table is set 29 twips wider than the text column and
 * indented -147 to pull it back, which is a hand-nudged table rather than a
 * measurement to copy.
 */
export const SELF_REFLECTION_COLS = [3118, 1277, TEXT_WIDTH - 3118 - 1277];

/**
 * The six areas as the self-reflection form heads them.
 *
 * A third transcription, and deliberately not shared with either C form's own
 * `AREA_HEADINGS`: this form writes `PRESENTING / Engage – Explain - Exit`
 * where the on-course pass form writes `Engage / Explain / Exit`, and the
 * sixth area is `MOTIVATIONAL CLIMATE` with no mention of `Environment`. Each
 * form is laid out to match the file FQ circulate, so each form's headings are
 * that file's.
 */
const SELF_REFLECTION_HEADINGS: Record<string, [string, string?]> = {
  OBJECTIVE: ["OBJECTIVE"],
  CONTENT: ["CONTENTS – 5Rs"],
  ORGANISATION: ["ORGANISATION"],
  PRESENTING: ["PRESENTING", "Engage – Explain - Exit"],
  COACHING: ["COACHING", "Enter – Educate / Enhance - Ensure"],
  ENVIRONMENT: ["MOTIVATIONAL CLIMATE"],
};

/** The form's own instruction to the coach, under the heading. */
const SELF_REFLECTION_GUIDANCE =
  "For guidance in completing your self-reflection, please refer to the Assessment Rubric Criteria at the end of this document.";

/**
 * The coach's own self-reflection, as FQ's form lays it out.
 *
 * Printed only where a coach has actually filled one in — `readSelfReflection`
 * in `self-reflection-file.ts` reads it back out of the Word file they send —
 * and never as a blank table. That distinction is the whole reason this is a
 * block rather than part of either C layout: from 2026-11-12 to 2026-11-22 the
 * C action plan *was* FQ's self-reflection handout, six empty cells and
 * nothing off the register, and Blake's ruling on it was that an action plan
 * sets out the coach's results from the course. A reflection the coach wrote
 * is the opposite case — it is content, not a form to fill in — and Blake
 * asked for it on 2026-11-29 by sending one back filled and asking for the
 * action plan content and the course feedback to be added to it.
 *
 * **The scores in this table are the coach's, not the CETs'.** The column is
 * headed by the form it came from and sits well above the assessors' own
 * scoring, which is as it should be: Shirley Orellana marked herself 11 of 18
 * and the Logan register's CETs gave her 9, and a document that quietly merged
 * the two would be putting words in somebody's mouth. Nothing here is read
 * into the `/3` cells below or into any total.
 */
export function selfReflectionTable(
  reflection: SelfReflection,
  cols: number[] = SELF_REFLECTION_COLS,
) {
  const width = cols.reduce((sum, w) => sum + w, 0);
  const heading = new TableRow({
    // Kept whole. It is two short paragraphs in a shaded cell, and split by a
    // page break it put the words `COACH SELF-REFLECTION` alone at the foot of
    // the CETs' feedback page with the instruction under it overleaf.
    cantSplit: true,
    children: [
      tc([para("", { size: BODY })], { width: cols[0] }),
      tc(
        [
          para("COACH SELF-REFLECTION", { bold: true, size: BODY }),
          para(SELF_REFLECTION_GUIDANCE, { size: BODY }),
        ],
        { fill: SHADE, span: 2, width: cols[1] + cols[2] },
      ),
    ],
  });

  // In FA's own order, not the order the cells came back in, and only the
  // areas the coach wrote something for. A form with two areas left blank is a
  // coach who left two areas blank, and inventing rows for them would be the
  // blank table this block exists to avoid.
  const rows = AREA_CODES.filter((code) => reflection[code]).map((code) => {
    const area = reflection[code]!;
    const [main, sub] = SELF_REFLECTION_HEADINGS[code] ?? [code];
    return new TableRow({
      children: [
        tc(
          [
            para(main, { bold: true, size: BODY, align: AlignmentType.CENTER }),
            ...(sub
              ? [para(sub, { bold: true, size: SMALL, align: AlignmentType.CENTER })]
              : []),
          ],
          { width: cols[0], middle: true },
        ),
        tc(
          [
            // `/3` where they left it, which is the form's own placeholder for
            // the scale, and `2 / 3` where they scored themselves. Half points
            // print as written: FQ score in halves and FA's grid has no box
            // between 1 and 2.
            para(area.score === undefined ? "/3" : `${area.score} / 3`, {
              size: BODY,
              align: AlignmentType.CENTER,
            }),
          ],
          { width: cols[1], middle: true },
        ),
        tc(
          (area.lines.length ? area.lines : [""]).map((line) => para(line, { size: BODY })),
          { width: cols[2], middle: true },
        ),
      ],
    });
  });

  return new Table({ width: FULL_WIDTH, columnWidths: cols, rows: [heading, ...rows] });
}
