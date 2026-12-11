/**
 * One C Diploma document with the coach's own self-reflection carried onto it.
 *
 *   npm run assessment:reflection -- <register.xlsx> "<coach name>" \
 *     <their filled self-reflection.docx> \
 *     [--kind action-plan|on-course] [--scores 2,1.5,2,1.5,2,2] [--out <file>]
 *
 * FQ hand a C Diploma candidate their `Self-reflection / Action Plan` form, the
 * coach scores themselves out of three on the six areas and writes under each,
 * and the filled file comes back by email. Nothing else holds that writing —
 * the register has the CETs' write-ups and, on an eighteen-point register,
 * their six scores, but a coach's reflection on their own session exists only
 * in the file they sent.
 *
 * Blake sent Shirley Orellana's back on 2026-11-29 and asked for the action
 * plan content and the course feedback to be added to it. This is that: the
 * register's export — the CETs' feedback on each practical delivery, their
 * scoring, the covering letter, the sign-off and FA's rubric — with the
 * coach's reflection read out of their Word file and printed between the two.
 *
 * It is a script and not a button for the same reason `assessment:score` is:
 * the reflection arrives as an attachment in somebody's inbox, one coach at a
 * time, and loading a real person's record is a decision somebody takes on
 * purpose. The export bundle at `/admin/registers` is unchanged — it has no
 * reflections to print and still prints none.
 */

import { readFileSync, writeFileSync } from "node:fs";

import { assessmentPlanDocx, planFilename } from "@/lib/assessment-plan-docx";
import { AREA_CODES, DELIVERY_AREAS } from "@/lib/delivery-rubric";
import { readRegister } from "@/lib/register-file";
import { readSelfReflection } from "@/lib/self-reflection-file";

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function flag(argv: string[], name: string) {
  const i = argv.indexOf(`--${name}`);
  return i < 0 ? null : (argv[i + 1] ?? null);
}

async function main() {
  const argv = process.argv.slice(2);
  const positional = argv.filter((a, i) => !a.startsWith("--") && !argv[i - 1]?.startsWith("--"));
  const [path, who, reflectionPath] = positional;
  if (!path || !who || !reflectionPath) {
    fail(
      'Usage: c-self-reflection <register.xlsx> "<coach name>" <self-reflection.docx> [--kind action-plan|on-course]',
    );
  }

  const register = readRegister(readFileSync(path), path.split("/").pop() ?? path);
  const coach = register.coaches.find((c) => c.name.toLowerCase() === who.toLowerCase().trim());
  if (!coach) {
    fail(
      `No coach called ${who} on that register. It has: ${register.coaches.map((c) => c.name).join(", ")}`,
    );
  }

  const selfReflection = readSelfReflection(
    readFileSync(reflectionPath),
    reflectionPath.split("/").pop() ?? reflectionPath,
  );
  const written = AREA_CODES.filter((code) => selfReflection[code]);
  const own = written
    .map((code) => selfReflection[code]?.score)
    .filter((n): n is number => typeof n === "number");
  console.log(`${coach.name}: self-reflection on ${written.length} of ${DELIVERY_AREAS.length} areas.`);
  if (own.length === DELIVERY_AREAS.length) {
    // Said out loud rather than printed anywhere on the document, and never
    // merged into the CETs' total. The coach's own mark and the assessors' are
    // two judgements and the form keeps them in two tables.
    console.log(`  They scored themselves ${own.reduce((sum, n) => sum + n, 0)}/18.`);
  }

  // The CETs' scores. Read off the register where it carries them — the
  // eighteen-point registers score the six areas themselves — and `--scores`
  // for the older ones, where FQ settle them by email after the course closes.
  const raw = flag(argv, "scores");
  let scores: Record<string, number> | undefined;
  if (raw) {
    const numbers = raw.split(",").map((v) => Number(v.trim()));
    if (numbers.length !== DELIVERY_AREAS.length || numbers.some((n) => !(n >= 0 && n <= 3))) {
      fail(`--scores needs ${DELIVERY_AREAS.length} numbers between 0 and 3, in the order ${AREA_CODES.join(", ")}`);
    }
    scores = Object.fromEntries(DELIVERY_AREAS.map((area, i) => [area.code, numbers[i]]));
  } else if (Object.keys(coach.scores ?? {}).length) {
    console.log(
      `  The CETs scored ${AREA_CODES.map((code) => coach.scores?.[code] ?? "–").join(", ")} = ${coach.rating}/18 on the register.`,
    );
  }

  // Which of the C's two forms. The register's own verdict by default, the
  // same question the export bundle asks, because that is what decides whether
  // a coach is sent an action plan or the on-course pass form. `--kind` is for
  // the case where FQ have already sent one and want the other.
  const asked = flag(argv, "kind");
  if (asked && asked !== "action-plan" && asked !== "on-course") {
    fail("--kind is action-plan or on-course");
  }
  const kind =
    asked === "action-plan"
      ? ("action plan" as const)
      : asked === "on-course"
        ? ("feedback" as const)
        : coach.verdict === "passed"
          ? ("feedback" as const)
          : ("action plan" as const);
  console.log(`  Document: ${kind === "feedback" ? "On Course Pass" : "Action Plan"}.`);

  const out = flag(argv, "out") ?? planFilename(coach, kind, register);
  writeFileSync(
    out,
    await assessmentPlanDocx([coach], register, kind, {
      [coach.name]: { selfReflection, ...(scores ? { scores } : {}) },
    }),
  );
  console.log(`Wrote ${out}`);
}

void main();
