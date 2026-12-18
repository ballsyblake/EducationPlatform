/**
 * FQ's C Diploma pre-course welcome pack, as a PDF with the course in it.
 *
 * The pack is the same four pages for every cohort bar five facts: the four
 * day dates and the venue. FQ keep it as a Word file with `XXX` and
 * `XXXXXXXXXX` highlighted yellow where those go, fill them in per course,
 * export a PDF and mail it out. This is that, from the export the cohort was
 * built from.
 *
 * **The words are FQ's and are transcribed, not generated.** Everything below
 * is their copy from `C Diploma 2025 - Pre-Course Welcome Pack`, in their
 * order, down to "ALL ENQUIRES" being spelt that way. When FQ change the pack,
 * change it here; nothing reads their .docx at runtime, because a Word file
 * cannot be laid out by this deployment and a half-read one would be worse
 * than a transcription somebody can see.
 *
 * The cover is their page 1 as an image (`c-diploma-welcome-cover.jpg`) — a
 * full-bleed photograph, two logos and four lines of Gibson, none of which
 * changes per course and none of which is worth rebuilding in Helvetica.
 */

import {
  A4,
  renderPdf,
  textWidth,
  wrapText,
  type PdfDraw,
  type PdfDocument,
  type PdfFont,
  type PdfPage,
} from "./pdf";

/** One of the four course days. A date FQ have not settled stays `XXX`. */
export type WelcomePackDay = {
  /** `yyyy-mm-dd`, or null for a day still to be booked. */
  date: string | null;
  /** `HH:MM`, 24 hour. */
  start: string;
  end: string;
};

export type WelcomePackFill = {
  /** The venue line — FQ's `XXXXXXXXXX`. The club, then its address. */
  venue: string;
  days: WelcomePackDay[];
};

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** "Saturday 7 February 2027", which is how FQ write a date into this pack. */
export function longDate(iso: string | null) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [year, month, day] = iso.split("-").map(Number);
  // UTC throughout: a date typed into a form is a calendar date, and reading
  // it in the server's local zone is how one lands on the Friday.
  const when = new Date(Date.UTC(year, month - 1, day));
  if (Number.isNaN(when.getTime())) return null;
  return `${DAY_NAMES[when.getUTCDay()]} ${day} ${MONTHS[month - 1]} ${year}`;
}

/** "8:30 am", from the `HH:MM` a time input gives. */
export function clockTime(value: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return value.trim();
  const hour = Number(match[1]);
  const suffix = hour < 12 ? "am" : "pm";
  const shown = hour % 12 === 0 ? 12 : hour % 12;
  return `${shown}:${match[2]} ${suffix}`;
}

type Block =
  /** A heading with FQ's rule under it. */
  | { kind: "heading"; text: string }
  /** The underlined headings of the first page — WELCOME, Introduction:. */
  | { kind: "underlined"; text: string }
  | {
      kind: "paragraph";
      text: string;
      justify?: boolean;
      /**
       * Phrases inside the paragraph that FQ set in bold, verbatim.
       *
       * Three places in the pack lean on one — "NOT permitted", "club coaching
       * uniform", "ALL ENQUIRES" — and each is the emphasis that makes the
       * sentence mean what it says. Given as phrases rather than as runs so
       * the copy above stays one readable string.
       */
      emphasise?: string[];
    }
  | { kind: "bullet"; text: string }
  | { kind: "link"; text: string; url: string }
  | { kind: "space"; height: number }
  | { kind: "page" };

const RESOURCES_URL =
  "https://footballqueensland-my.sharepoint.com/:f:/g/personal/blakeb_footballqueensland_com_au/IgDG1KbQpX_GRoU5BSOhIlyMAfZioAHZhL2zncdC_GHpzDw?e=gysngq";
const PROFILE_URL = "https://forms.office.com/r/qrRgS2zhHF";
const COACHING_EMAIL = "coaching@footballqueensland.com.au";

/**
 * The pack, as blocks, with the course filled in.
 *
 * The four day lines and the venue are the only things here that depend on the
 * cohort. A day FQ have not booked keeps their own `XXX`, so a pack sent early
 * reads as a pack with a date still to come rather than as a pack with a
 * missing line.
 */
function blocksFor(fill: WelcomePackFill): Block[] {
  const dayLine = (at: number) => {
    const day = fill.days[at];
    const when = day ? longDate(day.date) : null;
    const times = day ? `${clockTime(day.start)} - ${clockTime(day.end)}` : "8:30 am - 4:30 pm";
    return `Day ${at + 1} \u2013 ${when ?? "XXX"} \u2013 ${times}`;
  };

  return [
    { kind: "underlined", text: "WELCOME" },
    { kind: "space", height: 12 },
    {
      kind: "paragraph",
      justify: true,
      text: "Welcome to the Football Australia \u2018C\u2019 Diploma. You have elected to undertake a comprehensive program of education on your journey to become a better coach. This pack is designed to help you on that journey and to ensure the process is easy to follow.",
    },
    { kind: "space", height: 12 },
    {
      kind: "paragraph",
      justify: true,
      text: "In receiving this pack your place is confirmed on the course. Full details regarding the course are contained within this pack. Please read this pack to prepare to ensure your course experience is maximized.",
    },
    { kind: "space", height: 12 },
    { kind: "underlined", text: "Introduction:" },
    { kind: "space", height: 12 },
    {
      kind: "paragraph",
      justify: true,
      text: "Coaches at all levels play a crucial role in ensuring that football is an enjoyable experience for everyone, as well as laying the foundation for the development of better players. As such, our Coach Education courses have been designed to support you in whatever role you have within football. The Football Australia 'C' Diploma is the first step on the Football Australia football coaching pathway that is designed to help you become a better coach.",
    },
    { kind: "space", height: 12 },
    {
      kind: "paragraph",
      justify: true,
      text: "The focus of the required coaching competency on the \u2018C\u2019 Diploma is on the technical aspects of the game, which includes teaching the techniques of passing, receiving, striking the ball and running with the ball, along with defending techniques to regain possession. The required technical knowledge will be supported with an understanding of The Principles of Play and the fundamentals of coaching. Participants will be introduced to the concept of teaching behaviour in several types of practice methods as part of the education program, but also to provide insight into the \u2018B\u2019 Diploma. The \u2018C\u2019 Diploma is a minimum of 48 hours in duration and is a combination of on-line modules and four days of face-to-face contact over a period of several weeks. As part of the course the online modules are required to be completed to attain your coaching qualifications. Please ensure that you have access and have started to complete as they need to be completed prior to you attaining the qualification.",
    },
    { kind: "space", height: 12 },
    { kind: "underlined", text: "Overview:" },
    { kind: "space", height: 12 },
    {
      kind: "paragraph",
      justify: true,
      text: "The on-course face-to-face component is made up of 4 days contact time with supplementary modules of the course to be delivered in an online format on the new Football Australia Learning Centre (FALC). The delivery is a combination of theory and practical elements where you will be working within a group dynamic whilst fulfilling individual and group tasks.",
    },
    { kind: "space", height: 12 },
    {
      kind: "paragraph",
      justify: true,
      text: "100% attendance at all elements of the course is mandatory. Absence due to coaching commitments will not be accepted. Consideration will be given to extenuation circumstances.",
    },
    { kind: "space", height: 12 },
    {
      kind: "paragraph",
      justify: true,
      text: `Candidates are expected to take a full role in both the Practical and Theory elements however if for any reason you have special learning requirements or are unable to take part in practical elements, then you need to notify the course coordinator at ${COACHING_EMAIL}.`,
    },

    // FQ's own page break. The course's own details start a page in their file
    // and a coach checking the date should not have to find it under a
    // paragraph about dress code.
    { kind: "page" },

    { kind: "heading", text: "Course Dates & Times" },
    { kind: "space", height: 10 },
    { kind: "paragraph", text: dayLine(0) },
    { kind: "paragraph", text: dayLine(1) },
    { kind: "paragraph", text: dayLine(2) },
    { kind: "paragraph", text: dayLine(3) },
    { kind: "space", height: 18 },
    { kind: "heading", text: "Venue" },
    { kind: "space", height: 10 },
    { kind: "paragraph", text: fill.venue.trim() || "XXXXXXXXXX" },
    { kind: "space", height: 18 },
    { kind: "heading", text: "Meeting Point" },
    { kind: "space", height: 10 },
    { kind: "paragraph", text: "Clubhouse inside the premises." },
    { kind: "space", height: 12 },
    { kind: "heading", text: "Car Parking" },
    { kind: "space", height: 10 },
    { kind: "paragraph", text: "Free parking is available if required on site." },
    { kind: "space", height: 12 },
    { kind: "heading", text: "Meals" },
    { kind: "space", height: 10 },
    {
      kind: "paragraph",
      justify: true,
      text: "Lunch is provided and covered by Football Qld as part of your course. If you have any dietary requirements, please let us know as soon as possible so we can accommodate accordingly. Tea & Coffee will also be provided as part of the course.",
    },
    { kind: "space", height: 12 },
    { kind: "heading", text: "What to Wear:" },
    { kind: "space", height: 10 },
    {
      kind: "paragraph",
      justify: true,
      emphasise: ["club coaching uniform"],
      text: "Throughout the course professional standards of uniform must be adhered to. Please wear your club coaching uniform or other suitable football coaching unform.",
    },
    { kind: "space", height: 12 },
    {
      kind: "paragraph",
      emphasise: ["NOT"],
      text: "Please note that the below are NOT permitted to be worn during the course:",
    },
    { kind: "space", height: 8 },
    { kind: "bullet", text: "Jeans" },
    { kind: "bullet", text: "Jeans Shorts" },
    { kind: "bullet", text: "Cargo Shorts" },
    { kind: "bullet", text: "Vests/Singlets" },
    { kind: "bullet", text: "Flip Flops or Slides" },
    { kind: "space", height: 16 },
    { kind: "heading", text: "What to Bring:" },
    { kind: "space", height: 10 },
    { kind: "bullet", text: "Football Boots \u2013 to be worn during practical sessions." },
    { kind: "bullet", text: "Trainers/Runners \u2013 to be worn during classrooms sessions." },
    { kind: "bullet", text: "Pen and note-pad" },
    { kind: "bullet", text: "Water Bottle - refill Is available." },
    { kind: "bullet", text: "Hat" },
    { kind: "bullet", text: "Wet weather jacket" },
    { kind: "bullet", text: "Sunscreen" },
    { kind: "bullet", text: "Pens/Writing equipment" },
    { kind: "bullet", text: "Laptop/Tablet" },
    { kind: "space", height: 8 },
    {
      kind: "bullet",
      text: "This is an active participation course and involvement in the on-course practical sessions is required, if a medical condition or injury prevents you from participating in these sessions, please advise your educator on arrival with details.",
    },
    { kind: "space", height: 16 },
    { kind: "heading", text: "Course Resources" },
    { kind: "space", height: 10 },
    { kind: "paragraph", text: "To access supporting resources please access the following link:" },
    { kind: "space", height: 10 },
    { kind: "link", text: "C Diploma Student-Coaches Resources", url: RESOURCES_URL },
    { kind: "space", height: 16 },
    { kind: "heading", text: "Coach Profile" },
    { kind: "space", height: 10 },
    {
      kind: "paragraph",
      justify: true,
      text: "Please fill out this Coach Profile form so we can get a better understanding of your current coaching environment.",
    },
    { kind: "space", height: 10 },
    { kind: "link", text: "Coach Profile \u2013 Fill out form", url: PROFILE_URL },
    { kind: "space", height: 16 },
    { kind: "heading", text: "Networking List" },
    { kind: "space", height: 10 },
    {
      kind: "paragraph",
      justify: true,
      text: "Advanced Coaching Courses are a great networking opportunity. Football Australia cannot give out personal details of course participants, therefore we encourage coaches to exchange email addresses during the course and create course WhatsApp groups.",
    },
    { kind: "space", height: 20 },
    {
      kind: "paragraph",
      emphasise: ["ALL ENQUIRES"],
      text: "ALL ENQUIRES are to be directed to Course Administration via email at:",
    },
    { kind: "link", text: COACHING_EMAIL, url: `mailto:${COACHING_EMAIL}` },
  ];
}

/** FQ's page: A4 at one inch all round, 12pt body, single spaced. */
const MARGIN = 72;
const COLUMN = A4.width - MARGIN * 2;
const SIZE = 12;
const LEADING = 13.8;
const BULLET_INDENT = 36;
const FOOT = A4.height - MARGIN;

/** A word and the face it is set in, so a phrase can be bold mid-sentence. */
type Word = { text: string; font: PdfFont };

/**
 * A paragraph's words, with the emphasised phrases marked bold.
 *
 * Phrase-at-a-time rather than word-at-a-time: "club coaching uniform" is
 * three words and bolding each wherever it appears would also bold the
 * "uniform" at the end of the sentence.
 */
function emphasised(text: string, base: PdfFont, phrases: string[] | undefined): Word[] {
  const words: Word[] = [];
  let rest = text;
  while (rest) {
    const hit = (phrases ?? [])
      .map((phrase) => ({ phrase, at: rest.indexOf(phrase) }))
      .filter((found) => found.at >= 0)
      .sort((a, b) => a.at - b.at)[0];
    if (!hit) break;
    for (const word of rest.slice(0, hit.at).split(/\s+/).filter(Boolean)) {
      words.push({ text: word, font: base });
    }
    for (const word of hit.phrase.split(/\s+/).filter(Boolean)) {
      words.push({ text: word, font: "bold" });
    }
    rest = rest.slice(hit.at + hit.phrase.length);
  }
  for (const word of rest.split(/\s+/).filter(Boolean)) words.push({ text: word, font: base });
  return words;
}

/** The same wrap as `wrapText`, over words that may not share a face. */
function wrapWords(words: Word[], width: number): Word[][] {
  const space = textWidth(" ", "regular", SIZE);
  const lines: Word[][] = [];
  let line: Word[] = [];
  let used = 0;
  for (const word of words) {
    const w = textWidth(word.text, word.font, SIZE);
    if (line.length && used + space + w > width) {
      lines.push(line);
      line = [word];
      used = w;
    } else {
      used += (line.length ? space : 0) + w;
      line.push(word);
    }
  }
  if (line.length) lines.push(line);
  return lines.length ? lines : [[]];
}

/** One line of words, left aligned or stretched to `justifyTo`. */
function drawWords(page: PdfPage, words: Word[], x: number, y: number, justifyTo: number | null) {
  const space = textWidth(" ", "regular", SIZE);
  const content = words.reduce((total, word) => total + textWidth(word.text, word.font, SIZE), 0);
  const gaps = words.length - 1;
  const gap =
    justifyTo && gaps > 0 ? Math.max(space, (justifyTo - content) / gaps) : space;

  let at = x;
  for (const word of words) {
    page.draws.push({ kind: "text", text: word.text, font: word.font, size: SIZE, x: at, y });
    at += textWidth(word.text, word.font, SIZE) + gap;
  }
}

/**
 * The blocks flowed onto pages.
 *
 * One pass, no widow or orphan control: FQ's own file has none either, and the
 * one break that matters — the course's details starting a page — is in the
 * blocks as a `page` rather than left to the flow to find.
 */
function layout(blocks: Block[]): PdfPage[] {
  const pages: PdfPage[] = [{ draws: [], coverImage: true }];
  let page: PdfPage = { draws: [] };
  pages.push(page);
  let y = MARGIN + SIZE;

  const breakPage = () => {
    page = { draws: [] };
    pages.push(page);
    y = MARGIN + SIZE;
  };
  const room = (height: number) => {
    if (y + height > FOOT) breakPage();
  };

  /**
   * Move a whole paragraph down rather than let it straddle a break.
   *
   * Only where it would fit on a page of its own, so a long one still splits
   * instead of leaving a blank page in front of it. Without this, the last
   * paragraph before FQ's own page break lost two lines to the top of the
   * next page and the course's dates started under half a sentence about
   * special learning requirements.
   */
  const keepTogether = (lines: number) => {
    const height = lines * LEADING;
    if (y + height > FOOT && height <= FOOT - (MARGIN + SIZE)) breakPage();
  };

  const line = (
    text: string,
    options: { x?: number; font?: PdfFont; justifyTo?: number; underline?: boolean; colour?: [number, number, number] } = {},
  ) => {
    room(LEADING);
    const draw: PdfDraw = {
      kind: "text",
      text,
      font: options.font ?? "regular",
      size: SIZE,
      x: options.x ?? MARGIN,
      y,
      justifyTo: options.justifyTo,
      underline: options.underline,
      colour: options.colour,
    };
    page.draws.push(draw);
    y += LEADING;
    return draw;
  };

  for (const block of blocks) {
    if (block.kind === "page") {
      breakPage();
      continue;
    }
    if (block.kind === "space") {
      // A gap at the top of a fresh page is a gap nobody asked for.
      if (y > MARGIN + SIZE) y += block.height;
      continue;
    }
    if (block.kind === "heading") {
      room(LEADING + 6);
      line(block.text, { font: "bold" });
      page.draws.push({ kind: "rule", x: MARGIN, y: y - LEADING + 4, width: COLUMN });
      continue;
    }
    if (block.kind === "underlined") {
      line(block.text, { font: "bold", underline: true });
      continue;
    }
    if (block.kind === "link") {
      // FQ's links are blue and underlined, which is the one piece of styling
      // in the pack that tells a coach a line is clickable.
      const drawn = line(block.text, { underline: true, colour: [0.06, 0.33, 0.72] });
      const width = textWidth(block.text, "regular", SIZE);
      page.draws.push({
        kind: "link",
        x: MARGIN,
        y: drawn.y - SIZE,
        width,
        height: SIZE + 3,
        url: block.url,
      });
      continue;
    }
    if (block.kind === "bullet") {
      const lines = wrapText(block.text, "regular", SIZE, COLUMN - BULLET_INDENT);
      keepTogether(lines.length);
      lines.forEach((text, at) => {
        const drawn = line(text, {
          x: MARGIN + BULLET_INDENT,
          justifyTo: lines.length > 1 && at < lines.length - 1 ? COLUMN - BULLET_INDENT : undefined,
        });
        if (at === 0) {
          page.draws.push({
            kind: "text",
            text: "\u2022",
            font: "regular",
            size: SIZE,
            x: MARGIN + BULLET_INDENT - 14,
            y: drawn.y,
          });
        }
      });
      continue;
    }

    const words = emphasised(block.text, "regular", block.emphasise);
    const lines = wrapWords(words, COLUMN);
    keepTogether(lines.length);
    lines.forEach((words, at) => {
      room(LEADING);
      drawWords(page, words, MARGIN, y, block.justify && at < lines.length - 1 ? COLUMN : null);
      y += LEADING;
    });
  }

  return pages;
}

/** The pack as a PDF. `cover` is the committed rendering of FQ's page 1. */
export function buildWelcomePack(
  fill: WelcomePackFill,
  cover: PdfDocument["image"],
): Buffer {
  return renderPdf({
    title: "AFC 'C' Diploma - Pre-Course Information",
    image: cover,
    pages: layout(blocksFor(fill)),
  });
}

/** What the pack comes down as. */
export function welcomePackFileName(courseName: string) {
  const suffix = courseName.trim() ? ` - ${courseName.trim()}` : "";
  return `C Diploma Pre-Course Welcome Pack${suffix}.pdf`.replace(/[\\/:*?"<>|]/g, "-");
}
