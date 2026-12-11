import { assessmentPlanDocx, docxFilename, planFilename } from "@/lib/assessment-plan-docx";
import { isBDiploma } from "@/lib/assessment-plan-parts";
import { outcomeOf } from "@/lib/c-on-course-docx";
import { deriveAreaScores, scorable } from "@/lib/derived-scores";
import { DELIVERY_AREAS, thresholdsFor } from "@/lib/delivery-rubric";
import { requireAdmin } from "@/lib/auth";
import { parsedRegisterSchema } from "@/lib/register-schema";
import {
  awaitingJudgement,
  VERDICT_LABEL,
  type ParsedRegister,
  type RegisterCoach,
} from "@/lib/register-file";
import { buildFeedbackList, type FeedbackListRow } from "@/lib/feedback-list-xlsx";
import { writeZip, type ZipFile } from "@/lib/zip";

/**
 * A cohort's action plans and feedback letters, as a zip of Word files.
 *
 * One file per coach rather than one document with thirty-five pages, because
 * these go out individually: the action plan is what a coach is sent when they
 * are referred to post-course support, and the feedback letter is what they are
 * sent when they pass. A single bundle would have to be split by hand before
 * the first one could be emailed.
 *
 * `requireAdmin`, not `requireStaff`. A register is a whole cohort's
 * assessments and the comments column carries the coach education team's
 * working notes; an educator on one course has no business with the lot.
 *
 * The register arrives as the JSON the review page parsed, not as the workbook
 * again — see the note in `actions/registers.ts`. It is validated before use.
 */

const CONTENT_TYPE = "application/zip";

/**
 * The six-area scores each document ends up carrying, and where they came
 * from, so that somebody holding thirty letters can tell a score the register
 * stated from one worked out off the write-ups without opening the files.
 */
function scoresFor(coach: RegisterCoach, register: ParsedRegister, derive: boolean) {
  if (Object.keys(coach.scores ?? {}).length) return { from: "Register", scores: coach.scores };
  if (!derive || isBDiploma(register) || !scorable(coach)) return { from: "", scores: null };
  const thresholds = thresholdsFor({
    qualification: register.qualification,
    title: register.courseTitle,
  });
  const worked = deriveAreaScores(coach, register, outcomeOf(coach, register), thresholds);
  return worked
    ? { from: worked.anchor === "levels" ? "Write-ups" : "Outcome", scores: worked.scores }
    : { from: "", scores: null };
}

/** The classification, as a file somebody can keep beside the documents. */
function summaryCsv(register: ParsedRegister, derive: boolean) {
  const esc = (value: string | number | null) => {
    const s = value === null ? "" : String(value);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = [
    [
      "Position",
      "Coach",
      "Track",
      "Club",
      "Rating",
      "Register outcome",
      "Attendance met",
      "Journal",
      "Deliveries assessed",
      "Classification",
      "Why",
      "Document",
      "Six-area total",
      "Scores from",
    ],
    ...register.coaches.map((coach) => [
      coach.position,
      coach.name,
      coach.track === "CATCH_UP" ? "Catch-up" : "Main",
      coach.club,
      coach.rating,
      coach.outcome,
      coach.attendanceMet === null ? "" : coach.attendanceMet ? "Yes" : "No",
      coach.journal === null ? "" : coach.journal ? "Yes" : "No",
      coach.deliveries.length,
      VERDICT_LABEL[coach.verdict],
      coach.reason,
      coach.verdict === "action_plan"
        ? "Action plan"
        : coach.verdict === "passed"
          ? // Named for the form it actually is: the B's post-course feedback
            // letter, or FQ's `On Course Pass` form for the C.
            isBDiploma(register)
            ? "Feedback"
            : "On course pass"
          : "None",
      ...(() => {
        const { from, scores } = scoresFor(coach, register, derive);
        if (!scores) return ["", ""];
        const total = DELIVERY_AREAS.reduce((sum, area) => sum + (scores[area.code] ?? 0), 0);
        return [total, from];
      })(),
    ]),
  ];
  // A BOM, because this is opened in Excel on Windows and the coach names carry
  // apostrophes and accents that CP-1252 renders as mojibake without one.
  return Buffer.from(`﻿${rows.map((r) => r.map(esc).join(",")).join("\r\n")}\r\n`, "utf8");
}

async function docxFor(
  coach: RegisterCoach,
  register: ParsedRegister,
  kind: "action plan" | "feedback",
  folder: string,
  derive: boolean,
): Promise<ZipFile> {
  return {
    name: `${folder}/${planFilename(coach, kind, register)}`,
    data: await assessmentPlanDocx([coach], register, kind, undefined, derive),
  };
}

/**
 * One coach's row on the feedback list that travels with the bundle.
 *
 * The outcome is the register's own Outcome column verbatim — "Passed",
 * "In Progress" — because that is the word FQ's flow and FQ's people already
 * use, and the classification only stands in where the column is empty.
 */
function listRow(
  coach: RegisterCoach,
  register: ParsedRegister,
  kind: "action plan" | "feedback",
): FeedbackListRow {
  return {
    firstName: coach.firstName,
    lastName: coach.lastName,
    email: coach.email,
    outcome: coach.outcome?.trim() || VERDICT_LABEL[coach.verdict],
    fileName: planFilename(coach, kind, register).replace(/\.docx$/, ""),
  };
}


export async function POST(request: Request) {
  await requireAdmin();

  const form = await request.formData();
  const raw = String(form.get("register") ?? "");
  const want = String(form.get("kind") ?? "all");
  // The checkbox on the review page, which is ticked by default and is the
  // person's decision rather than the app's: scores worked out from the CETs'
  // write-ups go on a document a coach signs, so somebody says so each time.
  // An unchecked box posts nothing at all, which is why this reads the value
  // rather than its presence being enough.
  const derive = String(form.get("scores") ?? "") === "derive";

  let parsed;
  try {
    parsed = parsedRegisterSchema.safeParse(JSON.parse(raw));
  } catch {
    return new Response("That register could not be read. Upload it again.", { status: 400 });
  }
  if (!parsed.success) {
    return new Response("That register could not be read. Upload it again.", { status: 400 });
  }
  const register = parsed.data;

  // "all" is the two signed-off groups. The not-yet-classified group is asked
  // for on its own, because thirty documents nobody has judged yet mixed in
  // with the letters that are ready to send is how one goes out early.
  const files: ZipFile[] = [];
  const list: FeedbackListRow[] = [];
  for (const coach of register.coaches) {
    if (want === "awaiting") {
      if (awaitingJudgement(coach)) {
        files.push(await docxFor(coach, register, "action plan", "to-be-assessed", derive));
        list.push(listRow(coach, register, "action plan"));
      }
      continue;
    }
    if (coach.verdict === "action_plan" && want !== "feedback") {
      files.push(await docxFor(coach, register, "action plan", "action-plans", derive));
      list.push(listRow(coach, register, "action plan"));
    }
    if (coach.verdict === "passed" && want !== "action-plans") {
      files.push(await docxFor(coach, register, "feedback", "feedback", derive));
      list.push(listRow(coach, register, "feedback"));
    }
  }

  if (!files.length) {
    return new Response(
      "Nothing to export: no coach on that register falls into the group you asked for.",
      { status: 422 },
    );
  }

  // The summary travels with the documents. Somebody circulating thirty of
  // these needs to be able to say why each coach got the one they got, months
  // later, without the register in front of them.
  files.push({ name: "summary.csv", data: summaryCsv(register, derive) });

  // The mailing list for the documents beside it, in FQ's own Power Automate
  // layout: one row per document, in the order the bundle holds them. Blake's
  // ask of 2026-12-11. A deployment missing the template is not a reason to
  // withhold thirty assessments, so the zip goes out without the list and
  // `summary.csv` is still there to work from.
  try {
    files.push({ name: "Feedback List.xlsx", data: await buildFeedbackList(list) });
  } catch (error) {
    console.error("feedback list", error);
  }

  const stem = docxFilename(
    [register.qualification, register.location].filter(Boolean).join(" ") || "register",
    want === "feedback"
      ? "feedback"
      : want === "action-plans"
        ? "action plans"
        : want === "awaiting"
          ? "to be assessed"
          : "assessments",
  ).replace(/\.docx$/, ".zip");

  return new Response(new Uint8Array(writeZip(files)), {
    headers: {
      "Content-Type": CONTENT_TYPE,
      "Content-Disposition": `attachment; filename="assessments.zip"; filename*=UTF-8''${encodeURIComponent(stem)}`,
      "Cache-Control": "no-store",
    },
  });
}
