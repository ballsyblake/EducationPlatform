/**
 * FQ's C Diploma attendance register, filled from a Learning Centre export.
 *
 * The sibling of `fof-register.ts`, and a different template again. A diploma
 * register is six sheets that feed each other: `Data From FALC` is the export
 * pasted in whole, `Attendance` reads the names and dates of birth out of it
 * by formula, `Assessment` reads the names off `Attendance`, and `Course Info`
 * is the five facts the whole workbook titles itself from. So filling one is
 * two jobs — the roster, and the course — and the formulas do the rest.
 *
 * That is also why this is the register `/admin/registers` reads back after a
 * course: the same workbook, the same `Data From FALC` sheet the feedback list
 * takes its email addresses from. Building it here and reading it there are
 * the two ends of one file.
 *
 * Pure and client-safe. The workbook is written in `c-register-xlsx.ts`.
 */

import { suggestCourse } from "./course-from-export";
import type { ParticipantRow } from "./participant-csv";

/**
 * How many coaches the template's Attendance sheet is wired for.
 *
 * Rows 6-30, each with a formula into `Data From FALC` rows 2-26, and a
 * matching column on the Assessment sheet. Row 26 of that sheet is where a
 * twenty-sixth coach would go and nothing would read it, so an export longer
 * than this is cut and the form says so rather than the register quietly
 * losing somebody. The block below row 30 is `Catch Ups and Deferrals`, which
 * is for a coach from another cohort and is not a roster overflow.
 */
export const C_REGISTER_ROWS = 25;

/** The four days of a C Diploma, as the Course Info sheet holds them. */
export type CourseDay = {
  /** `yyyy-mm-dd`, or null where FQ have not booked it yet. */
  date: string | null;
  /** `HH:MM`, 24 hour. The template ships 08:30 to 16:30 on all four. */
  start: string;
  end: string;
};

export const DEFAULT_DAYS: CourseDay[] = [
  { date: null, start: "08:30", end: "16:30" },
  { date: null, start: "08:30", end: "16:30" },
  { date: null, start: "08:30", end: "16:30" },
  { date: null, start: "08:30", end: "16:30" },
];

export type CourseDetails = {
  /** Course Info C4 — "50/50 C-Diploma - Metro" on the Logan register. */
  courseName: string;
  /** Course Info C5 — the club, which is what the workbook titles itself with. */
  location: string;
  /** Course Info C6 — the street address, and the welcome pack's venue line. */
  address: string;
  days: CourseDay[];
};

export type CRegisterSuggestion = {
  courseName: string;
  location: string;
  /** The file name stripped back, shown so a wrong guess is visible. */
  stem: string;
  /** "C Diploma", off the export's own Courses column where it has one. */
  qualification: string | null;
};

/**
 * What the export's file name says about the course.
 *
 * `fq-c-diploma-regional-sunshine-coast` → qualification "C Diploma", stream
 * "Regional", venue "Sunshine Coast".
 *
 * The Course Name suggested is the *stream* alone, because the Attendance
 * sheet's title is `'Course Info'!B3 & C3 & " - " & C4 & " @ " & C5` — it has
 * already said "AFC / Football Australia C Diploma" before it reaches this
 * field, and a Course Name that repeats the qualification gives a register
 * headed "C Diploma - C Diploma - Regional". The Logan 2026 register does
 * exactly that and nobody enjoyed reading it.
 *
 * Both are suggestions in editable boxes: the file name gives a region, and
 * the Location field wants the club.
 */
export function suggestCRegister({
  fileName,
  courseColumn,
}: {
  fileName: string;
  courseColumn?: string | null;
}): CRegisterSuggestion {
  const course = suggestCourse({ fileName, courseColumn });
  const qualification = course.qualification ?? "C Diploma";
  const courseName = course.stream ?? qualification;
  return {
    courseName,
    location: course.location ?? "",
    stem: course.stem,
    qualification: course.qualification,
  };
}

/**
 * The `Data From FALC` sheet, as a grid.
 *
 * In the Learning Centre's own column order, because the Attendance sheet
 * reads columns C, D and I of this sheet *by position* — first name, last
 * name, date of birth. An export that one day ships its columns in another
 * order would otherwise put a phone number where the register expects a
 * surname, which is the kind of fault nobody spots until a document has gone
 * out. So the eleven known columns are written where the template expects
 * them and the prerequisite questions follow, in the order the file had them.
 *
 * Everything the export carries is kept, the dietary-requirements answer
 * included: this sheet is the paste FQ do by hand today, and catering reads
 * that column off it.
 */
export function falcSheet(rows: ParticipantRow[]): string[][] {
  const extraHeadings: string[] = [];
  for (const row of rows) {
    for (const heading of Object.keys(row.extras)) {
      if (!extraHeadings.includes(heading)) extraHeadings.push(heading);
    }
  }

  const header = [
    "Status",
    "Username",
    "First Name",
    "Last Name",
    "External System Id",
    "Courses",
    "Email",
    "Phone Number",
    "Date of Birth",
    "Department",
    "Suborganisation",
    ...extraHeadings,
  ];

  const body = rows.map((row) => [
    row.status ?? "",
    row.username ?? "",
    row.firstName ?? "",
    row.lastName ?? "",
    row.externalId ?? "",
    row.courses ?? "",
    row.email ?? "",
    row.phone ?? "",
    row.dob ?? "",
    row.department ?? "",
    row.suborganisation ?? "",
    ...extraHeadings.map((heading) => row.extras[heading] ?? ""),
  ]);

  return [header, ...body];
}

/** The column the dates of birth are in, which is the one written as a date. */
export const FALC_DOB_COLUMN = 8;

/**
 * The name the register comes down under.
 *
 * FQ's own convention, which the four 2026 registers follow: the
 * qualification, the venue, then `- Attendance Register` and the year.
 */
export function cRegisterFileName({
  courseName,
  location,
  year,
}: {
  courseName: string;
  location: string;
  year: number;
}) {
  const parts = [courseName.trim(), location.trim()].filter(Boolean).join(" ");
  return `${parts || "C Diploma"} - Attendance Register ${year}.xlsx`.replace(
    /[\\/:*?"<>|]/g,
    "-",
  );
}

/**
 * The year the register belongs to.
 *
 * The first booked day, or this one. A register is named for the year the
 * course runs in, and a cohort booked in December for February is a February
 * register.
 */
export function registerYear(days: CourseDay[], today = new Date()) {
  const booked = days.find((day) => day.date);
  return booked?.date ? Number(booked.date.slice(0, 4)) : today.getUTCFullYear();
}
