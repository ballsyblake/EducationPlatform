/**
 * FQ's Foundation of Football attendance register, filled from a Learning
 * Centre export.
 *
 * A grassroots course's register is a roster somebody retypes: eleven coaches'
 * usernames, names, emails, dates of birth and FA registration, all of which
 * the Learning Centre already exported as a CSV an hour earlier. This turns
 * one into the other.
 *
 * **It is not the diploma register.** FQ's Foundation template is a single flat
 * sheet — one row per coach, fifteen columns, data from row 3 — not the
 * Attendance + Assessment pair that `register-file.ts` reads. Nothing here
 * reads a register; this one only writes one, and the two paths share no shape
 * beyond the word "register".
 *
 * Pure and client-safe, so the form can fill its own fields the moment a file
 * is chosen. The workbook itself is built in `fof-register-xlsx.ts`.
 */

import { stemOf } from "./course-from-export";
import type { ParticipantRow } from "./participant-csv";

/**
 * FQ's nine regions, as the template's own `Info Box` list has them.
 *
 * Spelled exactly as that list spells them — "Central Q", not "Central
 * Queensland" — because the Region column's dropdown validates against it and
 * a near miss is a cell Excel flags on the register FQ then circulates.
 */
export const FOF_REGIONS = [
  "Far North & Gulf",
  "Whitsundays",
  "Northern",
  "Central Q",
  "Wide Bay",
  "Sunshine Coast",
  "Darling Downs",
  "Metro",
  "South Coast",
] as const;

export type FofRegion = (typeof FOF_REGIONS)[number];

/**
 * Places FQ run courses, and the region each sits in.
 *
 * The export cannot answer this. `Suborganisation` is the member federation's
 * own grouping — "FQ - SEQ" on nine of the eleven Robina rows and "Football
 * Queensland" on the other two — and neither is one of the nine. So the venue
 * in the file name is all there is, and this is a lookup over the venues seen
 * so far rather than a rule. It is a *suggestion* in an editable box; a venue
 * nobody has listed leaves the field blank rather than guessing at the
 * nearest coast.
 *
 * Matched longest key first, so "sunshine coast" wins over "coast" if a bare
 * one is ever added.
 */
const REGION_BY_PLACE: Record<string, FofRegion> = {
  // South Coast — the Gold Coast and the border.
  "gold coast": "South Coast",
  robina: "South Coast",
  nerang: "South Coast",
  burleigh: "South Coast",
  coomera: "South Coast",
  mudgeeraba: "South Coast",
  "palm beach": "South Coast",
  "surfers paradise": "South Coast",
  tweed: "South Coast",
  "broadbeach": "South Coast",
  // Metro — Brisbane, Logan, Ipswich, Moreton Bay, Redlands.
  brisbane: "Metro",
  logan: "Metro",
  ipswich: "Metro",
  moreton: "Metro",
  redlands: "Metro",
  wynnum: "Metro",
  caboolture: "Metro",
  springfield: "Metro",
  "meakin park": "Metro",
  peninsula: "Metro",
  "capalaba": "Metro",
  "grange": "Metro",
  // Sunshine Coast.
  "sunshine coast": "Sunshine Coast",
  caloundra: "Sunshine Coast",
  noosa: "Sunshine Coast",
  maroochydore: "Sunshine Coast",
  nambour: "Sunshine Coast",
  gympie: "Sunshine Coast",
  // Darling Downs.
  toowoomba: "Darling Downs",
  "darling downs": "Darling Downs",
  warwick: "Darling Downs",
  dalby: "Darling Downs",
  roma: "Darling Downs",
  "st george": "Darling Downs",
  // Wide Bay.
  bundaberg: "Wide Bay",
  "hervey bay": "Wide Bay",
  maryborough: "Wide Bay",
  "wide bay": "Wide Bay",
  // Central Q.
  rockhampton: "Central Q",
  gladstone: "Central Q",
  yeppoon: "Central Q",
  emerald: "Central Q",
  "central q": "Central Q",
  // Whitsundays.
  mackay: "Whitsundays",
  whitsunday: "Whitsundays",
  proserpine: "Whitsundays",
  "airlie beach": "Whitsundays",
  // Northern.
  townsville: "Northern",
  ayr: "Northern",
  charters: "Northern",
  // Far North & Gulf.
  cairns: "Far North & Gulf",
  "far north": "Far North & Gulf",
  atherton: "Far North & Gulf",
  mareeba: "Far North & Gulf",
  innisfail: "Far North & Gulf",
  "mount isa": "Far North & Gulf",
  "port douglas": "Far North & Gulf",
};

/** The region a venue sits in, or null where nothing here knows. */
export function regionFor(location: string | null): FofRegion | null {
  if (!location) return null;
  const haystack = location.toLowerCase();
  const keys = Object.keys(REGION_BY_PLACE).sort((a, b) => b.length - a.length);
  for (const key of keys) {
    if (haystack.includes(key)) return REGION_BY_PLACE[key];
  }
  return null;
}

/**
 * The qualifications that come on this template, longest first.
 *
 * `course-from-export.ts` knows the diplomas; these are the grassroots courses
 * whose register this is, and they are only here to be cut off the front of the
 * file name so that what is left is the venue.
 */
const COURSES = [
  "foundation of football",
  "foundation of goalkeeping",
  "miniroos certificate",
  "miniroos",
  "futsal",
];

const ACRONYMS = new Set(["fc", "sc", "afc", "fq", "npl", "seq", "qld", "usc", "cfc"]);
const MINOR = new Set(["of", "the", "and", "at", "on", "de"]);

function titleCase(words: string[]) {
  return words
    .map((word, at) => {
      const lower = word.toLowerCase();
      if (ACRONYMS.has(lower)) return lower.toUpperCase();
      if (at > 0 && MINOR.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

export type FofSuggestion = {
  /** The `Location` column — the venue, out of the file name. */
  location: string | null;
  /** The `Region` column, looked up from that venue. */
  region: FofRegion | null;
  /** The `Courses` column — the export's own answer where it has one. */
  course: string;
  /** The file name stripped back, shown so a wrong guess is visible. */
  stem: string;
};

/**
 * What the export and its file name say about the course.
 *
 * The qualification comes from the `Courses` column, which is the Learning
 * Centre's own answer and beats a file somebody renamed. The venue can only
 * come from the name — `fq-foundation-of-football-gold-coast-robina-city-fc`
 * → "Gold Coast Robina City FC" — and the region from the venue.
 */
export function suggestFofRegister({
  fileName,
  courseColumn,
}: {
  fileName: string;
  courseColumn?: string | null;
}): FofSuggestion {
  const stem = stemOf(fileName);
  const words = stem.split("-").filter(Boolean);
  const lower = words.map((w) => w.toLowerCase());

  let courseFromName: string | null = null;
  let endsAt = -1;
  for (const candidate of COURSES) {
    const parts = candidate.split(" ");
    for (let i = 0; i + parts.length <= lower.length; i += 1) {
      if (parts.every((part, k) => lower[i + k] === part)) {
        courseFromName = titleCase(parts);
        endsAt = i + parts.length;
        break;
      }
    }
    if (courseFromName) break;
  }

  const rest = endsAt === -1 ? words : words.slice(endsAt);
  const location = rest.length ? titleCase(rest) : null;
  const course = courseColumn?.trim() || courseFromName || "Foundation of Football";

  return { location, region: regionFor(location), course, stem };
}

/** One row of the register's roster, in the template's column order. */
export type FofRegisterRow = {
  username: string | null;
  firstName: string | null;
  lastName: string | null;
  course: string;
  email: string | null;
  phone: string | null;
  /** `yyyy-mm-dd`, or null where the export wrote something else. */
  dob: string | null;
  /**
   * The `Registered on FALC` column.
   *
   * Everybody in a Learning Centre export is in the Learning Centre by
   * definition — the row exists because they enrolled there — so this is "Yes"
   * wherever the row carries an `fa.` username and left for FQ to settle where
   * it does not. "Still To Register" is the template's other option and is for
   * somebody who turned up on the day, which is a person this file has never
   * heard of.
   */
  registeredOnFalc: "Yes" | "";
};

/**
 * The roster, in the order the export had it.
 *
 * Only what the export can answer. Gender is not in the file and so is left
 * blank rather than inferred from a name; attendance, the 1-5 rating and the
 * CET's notes are what the course produces and are the CETs' to write on the
 * day. The register comes back ready to take them, not pre-answered.
 */
export function fofRegisterRows(rows: ParticipantRow[], course: string): FofRegisterRow[] {
  return rows.map((row) => ({
    username: row.username,
    firstName: row.firstName,
    lastName: row.lastName,
    // Per row, because one export can carry two courses and the column is the
    // Learning Centre's own answer for that enrolment.
    course: row.courses?.trim() || course,
    email: row.email,
    phone: row.phone,
    dob: row.dob,
    registeredOnFalc: row.username?.toLowerCase().startsWith("fa.") ? "Yes" : "",
  }));
}

/**
 * Enrolments worth putting on a register.
 *
 * A Learning Centre export carries withdrawn and part-way rows — "Initiated
 * Enrolment" on the Logan C Diploma file — and a register is the list of people
 * expected in the room. Anything that is not plainly an enrolment is dropped
 * and counted, so the form can say so rather than the register quietly being
 * two people short.
 */
export function enrolledOnly(rows: ParticipantRow[]) {
  const kept: ParticipantRow[] = [];
  const skipped: ParticipantRow[] = [];
  for (const row of rows) {
    const status = (row.status ?? "").toLowerCase();
    // "Initiated Enrolment" is somebody who started registering and stopped;
    // it does not contain "enrolled", which is the whole distinction.
    if (!status || status === "enrolled") kept.push(row);
    else skipped.push(row);
  }
  return { kept, skipped };
}

/**
 * The name the file comes down under.
 *
 * FQ's own convention for these, which the Robina register already follows:
 * the course, the venue, then the year. Sanitised because this becomes a
 * `Content-Disposition` and a slash in a venue would truncate it.
 */
export function fofRegisterFileName({
  course,
  location,
  year,
}: {
  course: string;
  location: string | null;
  year: number;
}) {
  const short = /foundation of football/i.test(course) ? "FoF" : course;
  const parts = [short, location].filter(Boolean).join(" ");
  return `${parts} - Attendance Register ${year}.xlsx`.replace(/[\\/:*?"<>|]/g, "-");
}
