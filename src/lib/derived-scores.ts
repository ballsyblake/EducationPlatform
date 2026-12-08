/**
 * Six-area scores worked out from what the CETs actually wrote, for a register
 * that carries none.
 *
 * **Why this exists.** FQ's newer registers score the six areas themselves and
 * those are read straight off the sheet (`register-file.ts`). The older ones
 * carry a 1-5 rating and nothing else, and a third kind turns up too — the
 * Gold Coast Knights C Diploma of December 2026 — where the Assessment sheet is
 * written up in full, every delivery shaded with the CET's level, and the
 * rating column never filled in. Those produced a document with six empty `/3`
 * boxes and the words `Total Score x / 18`, which is what Blake sent back on
 * 2026-12-08: the paperwork reads as a form somebody forgot to finish.
 *
 * **What this is not.** It is not the 1-5 to 18 conversion the rest of this
 * repository keeps refusing, and it must not become one. Nothing here reads
 * `coach.rating` or a delivery's 1-5 rating. The two things it reads are the
 * CET's own three-way judgement — the colour on the write-up cell, NYC / C /
 * HC — and the words of the write-up itself.
 *
 * **The method, in order.**
 *
 * 1. **The outcome is settled elsewhere and is never moved.** The caller passes
 *    the outcome the document already states (`outcomeOf`), and the derived
 *    total is clamped into that outcome's own band. A derived score can never
 *    contradict the register: a coach the CETs passed cannot come out at 8/18.
 * 2. **The total comes from the levels.** A delivery the CET shaded Competent
 *    anchors at the middle of the competent band, Highly Competent at the
 *    middle of its band, and Not Yet Competent two points below the competency
 *    line rather than at the middle of a band that runs down to zero — a coach
 *    who was watched and written up is near the line, and the middle of 0-8 on
 *    a C Diploma would put nought in two areas. Nought is a judgement ("the
 *    required elements are absent") and not one anybody made here. Several
 *    deliveries average.
 * 3. **Every area gets the same score, and the write-up only places the odd
 *    half point.** Six areas rarely divide a total exactly — nine points is
 *    one and a half each, ten is not — and the areas the CET wrote well of
 *    take the remainder. Nothing wider than that, and this is measured rather
 *    than asserted: the 50/50 Logan Lightning C register of November 2026 is
 *    the one register that scores its own six areas, so running it with its
 *    scores hidden says what a derivation would have got. The totals come out
 *    0.41 of eighteen off on average and the outcome right for all 23 scored
 *    coaches. Spreading the areas on the strength of the write-up — an action
 *    step naming an area as a gap, a sentence naming it read for tone — was
 *    tried at half a point and at a full point of swing, and **both were more
 *    than twice as wrong per area** as scoring them level (0.53 against 0.23
 *    of three). FQ score a coach within half a point across all six far more
 *    often than not, and prose is too weak a signal to beat that; the
 *    write-up keeps the half point it can be trusted with.
 * 4. **Half points, as FQ score them.** Priscilla Tan's scores of 2026-11-05
 *    came back with 1.5 for two areas; FA's grid has no box between 1 and 2 and
 *    the C forms write the number in rather than ticking it, so halves print.
 *
 * Everything here is an estimate off a CET's prose, and it is labelled as one
 * everywhere a person chooses — the review table, the summary CSV and the
 * checkbox that turns it off. It is deliberately **not** labelled on the
 * document itself: that page is FQ's form and the app does not annotate their
 * paperwork, and the alternative Blake was living with is six blank boxes.
 *
 * Pure and client-safe — the review page scores the table with the same
 * function the documents are built from, which is the only way the two can be
 * made to agree.
 */

import {
  DELIVERY_AREAS,
  MAX_DELIVERY_POINTS,
  outcomeFor,
  type DeliveryOutcome,
} from "@/lib/delivery-rubric";
import type { ParsedRegister, RegisterCoach, RegisterDelivery } from "@/lib/register-file";

/** Scores worked out for one coach, and enough of the working to explain them. */
export type DerivedScores = {
  /** Keyed by `DeliveryArea.code`, 0-3 in half points. */
  scores: Record<string, number>;
  total: number;
  outcome: DeliveryOutcome["label"];
  /** Where the total came from: the CETs' per-delivery levels, or the outcome. */
  anchor: "levels" | "outcome";
  /** How many deliveries carried a level, for the page that says so. */
  levelled: number;
};

/**
 * Whether a coach is one whose scores may be worked out at all.
 *
 * Only the two groups the register has settled. The `Not yet judged` bundle
 * exists precisely because the CETs have not decided those coaches yet — those
 * documents are what they decide *on* — and printing six numbers on a form
 * handed to an assessor to fill in would be answering the question the form is
 * asking. They keep their blank boxes.
 */
export function scorable(coach: RegisterCoach) {
  return coach.verdict === "passed" || coach.verdict === "action_plan";
}

/* ------------------------------ The evidence ------------------------------ */

/**
 * What a sentence has to say for it to be about an area.
 *
 * FA's own vocabulary, because that is what a CET on an FA course writes in:
 * the 3Es under Presenting, the 4Es and SO CHANGE IT under Coaching, the 5Rs
 * under Content. Loose rather than precise — a write-up is prose, and the cost
 * of a miss is half a point moved between two areas of a total that does not
 * change.
 *
 * Deliberately no `engagement` and no `feedback`: the first is said of players
 * (Environment) and of the 3Es (Presenting) about equally across the two 2026
 * registers, and the second of players and of the coach. A word that lands on
 * two areas moves a point out of one of them for no reason.
 */
const AREA_WORDS: Record<string, RegExp> = {
  OBJECTIVE: /\b(objective|outcome of the session|session aim|aim|intent|key learning|learning focus|topic of the session)\b/i,
  CONTENT:
    /\b(content|5\s?rs|relevan\w*|realis\w*|repetition|reward\w*|reflection|technical|principles of play|football problem|session topic|progression)\b/i,
  ORGANISATION:
    /\b(organis\w*|set[- ]?up|setup|equipment|cones?|bibs?|goals?|area size|pitch|grouping|groups|transitions?|dead time|flow|numbers)\b/i,
  PRESENTING:
    /\b(present\w*|engage|explain\w*|exit|demonstrat\w*|whiteboard|instruction\w*|communicat\w*|audib\w*|3\s?es|visual|clarity|framing|frame)\b/i,
  // No bare `enter`, `educate`, `enhance` or `ensure`. They are the 4Es, and
  // they are also four of the commonest verbs in an action step — "ensure the
  // whiteboard illustrates the objective" is about Presenting, and on the
  // Logan register that one word alone was pulling Coaching down on nearly
  // every coach.
  COACHING:
    /\b(coaching|intervention\w*|4\s?es|freeze|rewind|replay|so\s?change\s?it|sochangeit|observ\w*|question\w*|stop-rewind|coaching moment|player behaviour)\b/i,
  ENVIRONMENT:
    /\b(environment|motivation\w*|climate|inclusiv\w*|safe\w*|enjoy\w*|atmosphere|positive culture|psychological|player experience)\b/i,
};

/** Words that make a sentence a compliment, and words that make it a criticism. */
const POSITIVE =
  /\b(strong|strength|effective\w*|good|well|excellent|clear\w*|confident|positive|consistent\w*|appropriate\w*|successful\w*|pleasing|maximis\w*|evident|demonstrated an? understanding|sound)\b/i;
const NEGATIVE =
  /\b(lack\w*|limited|unclear|uncertain\w*|difficult\w*|poor\w*|inconsisten\w*|absent|no evidence|little evidence|too (?:long|short|much|many)|below|further development|needs?|improve\w*|struggl\w*|missed|failed|not (?:yet|always|clear|evident))\b/i;

/**
 * A write-up's sentences, split on the punctuation and the line breaks the
 * assessors actually type. The register's cells are typed in Excel, so a
 * paragraph break is as common a sentence end as a full stop.
 */
function sentences(comment: string) {
  return comment
    .split(/(?<=[.!?])\s+|\r?\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * How far each area wants to move, before anything is balanced.
 *
 * An action step is a gap: the step exists because the CET wants that area
 * worked on, whatever its wording. A sentence of the write-up counts for its
 * tone, and a sentence that is neither praise nor criticism counts for nothing
 * — half the write-up is a description of what happened.
 */
function weigh(deliveries: RegisterDelivery[]) {
  const weight: Record<string, number> = Object.fromEntries(
    DELIVERY_AREAS.map((area) => [area.code, 0]),
  );

  for (const delivery of deliveries) {
    for (const step of delivery.actions) {
      for (const area of DELIVERY_AREAS) {
        if (AREA_WORDS[area.code]?.test(step)) weight[area.code] -= 1;
      }
    }
    for (const sentence of sentences(delivery.comment ?? "")) {
      // Criticism first. A CET's sentence is regularly both — "strong presence
      // but the explanation lacked clarity" — and the half of it that moves a
      // score is the half naming what to work on.
      const tone = NEGATIVE.test(sentence) ? -1 : POSITIVE.test(sentence) ? 1 : 0;
      if (!tone) continue;
      for (const area of DELIVERY_AREAS) {
        if (AREA_WORDS[area.code]?.test(sentence)) weight[area.code] += tone;
      }
    }
  }

  return weight;
}

/* ------------------------------- The total -------------------------------- */

type Thresholds = { competent: number; highlyCompetent: number };

/** The points an outcome spans, at this diploma's lines. */
function bandOf(outcome: DeliveryOutcome["label"], t: Thresholds): [number, number] {
  if (outcome === "Highly Competent") return [t.highlyCompetent, MAX_DELIVERY_POINTS];
  if (outcome === "Competent") return [t.competent, t.highlyCompetent - 1];
  return [0, t.competent - 1];
}

/**
 * Where one delivery's level sits on the eighteen.
 *
 * Not Yet Competent is the one that is not its band's middle; see the note at
 * the head of this file.
 */
function anchorFor(level: "NYC" | "C" | "HC", t: Thresholds) {
  if (level === "HC") return (t.highlyCompetent + MAX_DELIVERY_POINTS) / 2;
  if (level === "C") return (t.competent + t.highlyCompetent - 1) / 2;
  return Math.max(0, t.competent - 2);
}

/** Half points, which is the grain FQ score in and this works in throughout. */
const toHalves = (points: number) => Math.round(points * 2);

/* ------------------------------ The spread -------------------------------- */

const MAX_HALVES = 6;
/**
 * Half a point, below which nothing derived goes.
 *
 * Nought on FA's grid is `Not Evident` — "the required elements are absent" —
 * and that is a judgement a CET makes, not one that falls out of arithmetic
 * because the action plan happened to name one area three times. The floor
 * lifts only where the total can carry it, which on a C Diploma is any total
 * from three points up.
 */
const MIN_HALVES = 1;

/**
 * Hands `totalHalves` out across the six areas, highest weight first, without
 * the total moving.
 *
 * The even share, plus a shift per area off its weight, minus the mean of the
 * shifts so they cancel; then whatever the clamping at 0 and 3 leaves over is
 * pushed back onto the areas that can still take it. A bounded loop rather
 * than a solve: six areas, and the arithmetic has to be explainable to a CET
 * who asks why they scored what they scored.
 */
function spread(totalHalves: number, weight: Record<string, number>) {
  const codes = DELIVERY_AREAS.map((a) => a.code);
  // Best-regarded first, ties in the order FA prints the areas. Ordering the
  // remainder by the write-up rather than by the rubric's own order is worth
  // about 0.03 of three on the Logan check — small, and the right small: the
  // half point lands on an area somebody said something good about.
  const byWeight = [...codes].sort(
    (a, b) => weight[b] - weight[a] || codes.indexOf(a) - codes.indexOf(b),
  );

  const floor = totalHalves >= MIN_HALVES * codes.length ? MIN_HALVES : 0;
  const base = Math.floor(totalHalves / codes.length);
  const value: Record<string, number> = {};
  let rem = totalHalves - base * codes.length;
  for (const code of byWeight) {
    value[code] = Math.max(floor, Math.min(MAX_HALVES, base + (rem > 0 ? 1 : 0)));
    if (rem > 0) rem -= 1;
  }

  return value;
}

/* -------------------------------- The API --------------------------------- */

/**
 * A coach's six areas, worked out from the CETs' write-ups.
 *
 * `null` where there is nothing to work from: a coach with no delivery written
 * up at all is a coach nobody watched, and six numbers off an empty cell would
 * be the app inventing an assessment rather than reading one. Those keep the
 * blank `/3` boxes they have always had.
 */
export function deriveAreaScores(
  coach: RegisterCoach,
  register: ParsedRegister,
  outcome: DeliveryOutcome["label"],
  thresholds: Thresholds,
): DerivedScores | null {
  void register;
  const written = coach.deliveries.filter(
    (d) => d.comment || d.actions.length || d.level !== null,
  );
  if (!written.length) return null;

  const levels = written.map((d) => d.level).filter((l): l is "NYC" | "C" | "HC" => l !== null);
  const anchor = levels.length
    ? levels.reduce((sum, level) => sum + anchorFor(level, thresholds), 0) / levels.length
    : // No colour anywhere on the sheet: the outcome's own band is all there
      // is, and its middle is the only defensible point in it.
      (bandOf(outcome, thresholds)[0] + bandOf(outcome, thresholds)[1]) / 2;

  // Clamped into the outcome the document already states. This is the step
  // that makes a derived score safe to print: it can rearrange six numbers,
  // never overturn a CET's verdict.
  const [lo, hi] = bandOf(outcome, thresholds);
  const totalHalves = Math.max(toHalves(lo), Math.min(toHalves(hi), toHalves(anchor)));

  const value = spread(totalHalves, weigh(written));
  const scores = Object.fromEntries(
    DELIVERY_AREAS.map((area) => [area.code, value[area.code] / 2]),
  );
  const total = Object.values(scores).reduce((sum, score) => sum + score, 0);

  return {
    scores,
    total,
    outcome: outcomeFor(total, thresholds).label,
    anchor: levels.length ? "levels" : "outcome",
    levelled: levels.length,
  };
}
