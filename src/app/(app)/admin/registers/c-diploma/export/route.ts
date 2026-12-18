import { requireAdmin } from "@/lib/auth";
import {
  C_REGISTER_ROWS,
  cRegisterFileName,
  falcSheet,
  registerYear,
  type CourseDay,
} from "@/lib/c-register";
import { buildCRegister, CRegisterTemplateError } from "@/lib/c-register-xlsx";
import { enrolledOnly } from "@/lib/fof-register";
import { parseParticipantCsv } from "@/lib/participant-csv";
import { welcomePackFileName } from "@/lib/welcome-pack";
import { welcomePackPdf, WelcomePackError } from "@/lib/welcome-pack-file";
import { writeZip, type ZipFile } from "@/lib/zip";

/**
 * A C Diploma cohort's two pre-course documents, as a zip.
 *
 * The register and the welcome pack come out of the same five facts — the
 * course name, the venue, its address and the four days — so they are built
 * together and come down together. Two downloads off one form would be two
 * chances to type the venue differently on the register and the pack a coach
 * is sent.
 *
 * `requireAdmin`, like its neighbours: the register carries every coach's date
 * of birth, email address and dietary answer.
 *
 * Nothing is written to the database. Creating a cohort from an export is
 * `/admin/courses/new-from-export` and stays a separate, deliberate step.
 */

const CONTENT_TYPE = "application/zip";

/** A participant CSV is a line per coach. See the note in the FoF route. */
const MAX_CSV_BYTES = 2 * 1024 * 1024;

const TIME = /^\d{1,2}:\d{2}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The four days as the form posted them, with anything unparseable dropped. */
function daysFrom(form: FormData): CourseDay[] {
  return [0, 1, 2, 3].map((at) => {
    const date = String(form.get(`day${at + 1}Date`) ?? "").trim();
    const start = String(form.get(`day${at + 1}Start`) ?? "").trim();
    const end = String(form.get(`day${at + 1}End`) ?? "").trim();
    return {
      // A date that is not a date is left unbooked rather than guessed at: the
      // register's Outcome column is judged against these days.
      date: DATE.test(date) ? date : null,
      start: TIME.test(start) ? start : "08:30",
      end: TIME.test(end) ? end : "16:30",
    };
  });
}

export async function POST(request: Request) {
  await requireAdmin();

  const form = await request.formData();
  const raw = String(form.get("csv") ?? "");
  if (!raw.trim()) {
    return new Response("No export came through with that. Choose the file again.", {
      status: 400,
    });
  }
  if (raw.length > MAX_CSV_BYTES) {
    return new Response("That file is far larger than a participant export. Check it.", {
      status: 413,
    });
  }

  const parsed = parseParticipantCsv(raw);
  if (parsed.error) return new Response(parsed.error, { status: 400 });

  const { kept } = enrolledOnly(parsed.rows);
  if (!kept.length) {
    return new Response("Nobody on that export is enrolled, so there is no register to build.", {
      status: 422,
    });
  }

  const course = {
    courseName: String(form.get("courseName") ?? "").trim(),
    location: String(form.get("location") ?? "").trim(),
    address: String(form.get("address") ?? "").trim(),
    days: daysFrom(form),
  };

  const files: ZipFile[] = [];
  try {
    // The roster is cut to what the template's Attendance sheet is wired for.
    // The form says so before this runs; cutting here too means a hand-posted
    // request cannot produce a register with coaches nothing reads.
    const workbook = await buildCRegister({
      course,
      falc: falcSheet(kept.slice(0, C_REGISTER_ROWS)),
    });
    const year = registerYear(course.days);
    files.push({
      name: cRegisterFileName({ courseName: course.courseName, location: course.location, year }),
      data: workbook,
    });

    const pack = await welcomePackPdf({
      // The pack's venue line is the register's address where there is one,
      // and the club on its own otherwise: a coach needs to know where to
      // drive to, which "Caloundra FC" alone does not answer.
      venue: course.address || course.location,
      days: course.days,
    });
    files.push({
      // Named for the venue, not the course: "C Diploma" is already the first
      // two words of the file name and a coach reading their inbox wants to
      // know which course it is, which the club answers and "Regional" does not.
      name: welcomePackFileName(course.location || course.courseName),
      data: pack,
    });
  } catch (error) {
    if (error instanceof CRegisterTemplateError || error instanceof WelcomePackError) {
      return new Response(error.message, { status: 500 });
    }
    throw error;
  }

  const stem = cRegisterFileName({
    courseName: course.courseName,
    location: course.location,
    year: registerYear(course.days),
  }).replace(/ - Attendance Register (\d+)\.xlsx$/, " - Pre-Course $1.zip");

  return new Response(new Uint8Array(writeZip(files)), {
    headers: {
      "Content-Type": CONTENT_TYPE,
      "Content-Disposition": `attachment; filename="pre-course.zip"; filename*=UTF-8''${encodeURIComponent(
        stem,
      )}`,
      "Cache-Control": "no-store",
    },
  });
}
