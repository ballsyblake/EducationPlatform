import { requireAdmin } from "@/lib/auth";
import {
  enrolledOnly,
  fofRegisterFileName,
  fofRegisterRows,
  FOF_REGIONS,
} from "@/lib/fof-register";
import { buildFofRegister, FofTemplateError } from "@/lib/fof-register-xlsx";
import { parseParticipantCsv } from "@/lib/participant-csv";

/**
 * FQ's Foundation attendance register, filled from the export in the form.
 *
 * The export arrives as the text the page already parsed rather than as the
 * file again — these are a few kilobytes, so there is none of the 52 MB
 * problem the diploma register path has, and sending the text means the preview
 * and the workbook are read by one parser from one string and cannot disagree.
 *
 * `requireAdmin`. The register carries every coach's address and date of
 * birth, which is the same reason `/admin/registers` is admin-only even by URL.
 *
 * Nothing is written. No coach, no cohort, no enrolment: that is
 * `/admin/courses/new-from-export`, and it stays a separate decision.
 */

const CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/**
 * The ceiling on an export.
 *
 * A participant CSV is one line per coach — the largest seen is 25 rows — so
 * anything near a megabyte is not one of these files.
 */
const MAX_CSV_BYTES = 2 * 1024 * 1024;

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

  const course = String(form.get("course") ?? "").trim() || "Foundation of Football";
  const location = String(form.get("location") ?? "").trim();

  // Checked against FQ's own list rather than taken on trust: the column has a
  // dropdown validating against it, and a region this does not recognise would
  // be a cell Excel flags on the register FQ circulate. A blank is fine — that
  // is a column somebody fills in — but a wrong one is not.
  const asked = String(form.get("region") ?? "").trim();
  const region = (FOF_REGIONS as readonly string[]).includes(asked) ? asked : "";

  // `yyyy-mm-dd` from a date input, or nothing. Anything else is dropped rather
  // than guessed at, because a course date on a register is what a coach's
  // attendance is judged against.
  const askedDate = String(form.get("courseDate") ?? "").trim();
  const courseDate = /^\d{4}-\d{2}-\d{2}$/.test(askedDate) ? askedDate : null;

  let workbook: Buffer;
  try {
    workbook = await buildFofRegister({
      rows: fofRegisterRows(kept, course),
      location,
      region,
      courseDate,
    });
  } catch (error) {
    if (error instanceof FofTemplateError) return new Response(error.message, { status: 500 });
    throw error;
  }

  const name = fofRegisterFileName({
    course,
    location,
    year: courseDate ? Number(courseDate.slice(0, 4)) : new Date().getUTCFullYear(),
  });

  return new Response(new Uint8Array(workbook), {
    headers: {
      "Content-Type": CONTENT_TYPE,
      "Content-Disposition": `attachment; filename="attendance-register.xlsx"; filename*=UTF-8''${encodeURIComponent(
        name,
      )}`,
      "Cache-Control": "no-store",
    },
  });
}
