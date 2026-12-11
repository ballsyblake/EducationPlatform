import Link from "next/link";
import { Badge, EmptyState, PageHeader, StatTile } from "@/components/ui";
import { staffCourseIds } from "@/lib/access";
import { requireStaff } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { displayName, formatDate, relativeDue } from "@/lib/format";
import {
  DEADLINE_SOURCE_LABEL,
  deadlineInForce,
  deadlineTone,
  DUE_SOON_DAYS,
  getOpenCaseDeadlines,
  getOverdueVideos,
  getReferralCandidates,
  getSupportQueue,
} from "@/lib/support";
import { PATHWAY_LABEL, stageOf } from "@/lib/support-rubric";
import { ReferralForm } from "./support-forms";

export const metadata = { title: "Post-course support" };

const CASE_STATUS: Record<string, { label: string; tone: "ok" | "good" | "bad" | "muted" }> = {
  IN_PROGRESS: { label: "In progress", tone: "ok" },
  SUCCESSFUL: { label: "Successful", tone: "good" },
  UNSUCCESSFUL: { label: "Not successful", tone: "bad" },
  WITHDRAWN: { label: "Withdrawn", tone: "muted" },
  LAPSED: { label: "Deadline passed", tone: "bad" },
};

export default async function SupportPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string }>;
}) {
  const admin = await requireStaff();
  const scope = await staffCourseIds(admin);
  const within = scope === null ? {} : { courseId: { in: scope } };
  const { show } = await searchParams;
  const includeClosed = show === "all";

  const [queue, overdue, candidates, cases, educators, coaches, courses, open] = await Promise.all([
    getSupportQueue(new Date(), scope),
    getOverdueVideos(new Date(), scope),
    getReferralCandidates(scope),
    prisma.supportCase.findMany({
      where: includeClosed ? within : { status: "IN_PROGRESS", ...within },
      include: {
        user: true,
        course: true,
        educator: true,
        attempts: { orderBy: { attemptNo: "asc" } },
      },
      orderBy: [{ status: "asc" }, { openedAt: "desc" }],
    }),
    prisma.user.findMany({
      // Educators run support cases; that is most of what the role is for.
      where: { role: { in: ["ADMIN", "EDUCATOR"] }, active: true },
      orderBy: [{ name: "asc" }, { email: "asc" }],
    }),
    prisma.user.findMany({
      // Scoped like everything else on this page. "Refer a coach who isn't on
      // that list" offered every active coach in the program to whoever opened
      // it, which handed an educator the name and address of everybody on a
      // course they have no seat near — and a referral they could not make
      // anyway, since `referToSupport` checks the course.
      where: {
        role: "COACH",
        active: true,
        ...(scope === null ? {} : { enrollments: { some: { courseId: { in: scope } } } }),
      },
      orderBy: [{ name: "asc" }, { email: "asc" }],
    }),
    prisma.course.findMany({
      where: scope === null ? {} : { id: { in: scope } },
      orderBy: { title: "asc" },
    }),
    // Open cases with the date each is actually due by, soonest first. Resolved
    // in one place so the tiles, the overdue list and the case list below can't
    // disagree about the same case.
    getOpenCaseDeadlines(new Date(), scope),
  ]);

  const educatorOptions = educators.map((e) => ({ id: e.id, label: displayName(e) }));
  const openCases = cases.filter((c) => c.status === "IN_PROGRESS");

  const pastDeadline = open.filter((c) => c.overdue);
  const dueSoon = open.filter(
    (c) => !c.overdue && c.daysLeft !== null && c.daysLeft <= DUE_SOON_DAYS,
  );
  const undated = open.filter((c) => c.deadlineInForce.date === null);

  // The case list is ordered by the deadline in force, which is two tables away
  // from the query that fetched it — so the order is applied here, off the
  // resolved list, rather than asked of the database.
  const deadlineOrder = new Map(open.map((c, i) => [c.id, i]));
  const orderedCases = [...cases].sort((a, b) => {
    const left = deadlineOrder.get(a.id);
    const right = deadlineOrder.get(b.id);
    if (left !== undefined && right !== undefined) return left - right;
    // Closed cases keep their own ordering, below every open one.
    if (left !== undefined) return -1;
    if (right !== undefined) return 1;
    return b.openedAt.getTime() - a.openedAt.getTime();
  });
  const deadlineOf = new Map(open.map((c) => [c.id, c]));

  /** The stage of a case already known to be past its date. */
  const pastDeadlineStage = (c: (typeof open)[number]) =>
    stageOf(c, c.deadlineInForce.date);

  return (
    <>
      <PageHeader
        title="Post-course support"
        subtitle="Coaches being reassessed on a session they deliver — live, or on film."
        action={
          <Link
            href={includeClosed ? "/admin/support" : "/admin/support?show=all"}
            className="btn-secondary btn-sm"
          >
            {includeClosed ? "Show only open" : "Include closed"}
          </Link>
        }
      />

      <div className="mb-8 grid grid-cols-2 gap-x-8 gap-y-6 sm:grid-cols-3 lg:grid-cols-6">
        <StatTile
          label="Open cases"
          value={openCases.length}
          hint={undated.length ? `${undated.length} with no deadline set` : undefined}
        />
        {/* The two the spreadsheet couldn't answer. First, and in that order. */}
        <StatTile
          label="Past the deadline"
          value={pastDeadline.length}
          tone={pastDeadline.length ? "bad" : "good"}
          hint={pastDeadline.length ? "Out of time, still open" : "Nobody is out of time"}
        />
        <StatTile
          label={`Due in ${DUE_SOON_DAYS} days`}
          value={dueSoon.length}
          tone={dueSoon.length ? "warn" : "muted"}
          hint="Coming up"
        />
        <StatTile
          label="Waiting on you"
          value={queue.length}
          tone={queue.length ? "warn" : "good"}
          hint="Film in, or an observation to write up"
        />
        <StatTile
          label="Video overdue"
          value={overdue.length}
          tone={overdue.length ? "bad" : "good"}
          hint="Coaches to chase"
        />
        <StatTile
          label="Not passed, no case"
          value={candidates.length}
          tone={candidates.length ? "warn" : "good"}
        />
      </div>

      {/* ----------------------- Past the deadline ------------------------ */}
      {pastDeadline.length > 0 && (
        <section className="mb-10">
          <h2 className="mb-1 text-lg font-semibold text-ink-900">Past the deadline</h2>
          <p className="mb-3 text-sm text-ink-500 measure">
            Open cases whose date has gone. Each one is an extension to ask for, an assessment to
            arrange, a write-up an educator still owes, or a case to close as lapsed — but not
            something to leave. The badge says which.
          </p>
          <div className="card divide-y divide-ink-200">
            {pastDeadline.map((supportCase) => (
              <Link
                key={supportCase.id}
                href={`/admin/support/${supportCase.id}`}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-ink-50"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-ink-900">{displayName(supportCase.user)}</p>
                  <p className="mt-0.5 text-xs text-ink-500">
                    {supportCase.course.title}
                    {supportCase.educator
                      ? ` · ${displayName(supportCase.educator)}`
                      : supportCase.educatorName
                        ? ` · ${supportCase.educatorName}`
                        : ""}
                    {supportCase.deadlineInForce.source &&
                      ` · ${DEADLINE_SOURCE_LABEL[supportCase.deadlineInForce.source]}`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {/* Why this one is here. A case past its date with a delivery
                      sitting in an educator's inbox needs a write-up, not an
                      extension, and the two used to look identical in this
                      list. */}
                  <Badge tone={pastDeadlineStage(supportCase).tone}>
                    {pastDeadlineStage(supportCase).label}
                  </Badge>
                  <Badge tone="bad">
                    {formatDate(supportCase.deadlineInForce.date)} ·{" "}
                    {Math.abs(supportCase.daysLeft ?? 0)} day
                    {Math.abs(supportCase.daysLeft ?? 0) === 1 ? "" : "s"} over
                  </Badge>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* --------------------------- The queue ---------------------------- */}
      <section className="mb-10">
        <h2 className="mb-3 text-lg font-semibold text-ink-900">Waiting on an educator</h2>
        {queue.length ? (
          <div className="card divide-y divide-ink-200">
            {queue.map((attempt) => (
              <Link
                key={attempt.id}
                href={`/admin/support/${attempt.caseId}`}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-ink-50"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-ink-900">{displayName(attempt.case.user)}</p>
                  <p className="mt-0.5 text-xs text-ink-500">
                    {attempt.case.course.title} · {PATHWAY_LABEL[attempt.pathway]} · assessment{" "}
                    {attempt.attemptNo}
                    {attempt.case.educator
                      ? ` · ${displayName(attempt.case.educator)}`
                      : attempt.case.educatorName
                        ? ` · ${attempt.case.educatorName}`
                        : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={attempt.status === "SUBMITTED" ? "ok" : "warn"}>
                    {attempt.status === "SUBMITTED"
                      ? attempt.pathway === "VIDEO_REVIEW"
                        ? `Film in ${formatDate(attempt.submittedAt)}`
                        : "Ready to write up"
                      : `Observed ${formatDate(attempt.dueAt)}`}
                  </Badge>
                  <span className="text-sm font-medium text-maroon-700">Review</span>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState
            title="Nothing waiting"
            description="Film that comes in, and observations whose date has passed, land here."
          />
        )}
      </section>

      {/* ------------------------- Overdue video -------------------------- */}
      {overdue.length > 0 && (
        <section className="mb-10">
          <h2 className="mb-3 text-lg font-semibold text-ink-900">Video overdue</h2>
          <div className="card divide-y divide-ink-200">
            {overdue.map((attempt) => (
              <Link
                key={attempt.id}
                href={`/admin/support/${attempt.caseId}`}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-ink-50"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-ink-900">{displayName(attempt.case.user)}</p>
                  <p className="mt-0.5 text-xs text-ink-500">{attempt.case.course.title}</p>
                </div>
                <Badge tone="bad">{relativeDue(attempt.dueAt).text}</Badge>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* --------------------- Who hasn't passed -------------------------- */}
      <section className="mb-10">
        <h2 className="mb-1 text-lg font-semibold text-ink-900">Rated below the pass mark</h2>
        <p className="mb-3 text-sm text-ink-500 measure">
          Rated on the register under their course&apos;s pass mark — what the rubric itself calls
          post-course support. Nobody is referred automatically; open a case when you&apos;ve had
          the conversation.
        </p>
        {candidates.length ? (
          <div className="space-y-3">
            {candidates.map((candidate) => (
              <details
                key={`${candidate.user.id}-${candidate.result.courseId}`}
                className="card card-pad"
              >
                <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-ink-900">{displayName(candidate.user)}</p>
                    <p className="mt-0.5 text-xs text-ink-500">
                      {candidate.result.courseTitle}
                      {candidate.user.title ? ` · ${candidate.user.title}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone="bad">
                      {candidate.result.rating?.toFixed(1) ?? "—"} · pass mark{" "}
                      {candidate.result.threshold}
                    </Badge>
                    <span className="text-sm font-medium text-maroon-700">Refer</span>
                  </div>
                </summary>
                <div className="mt-4 border-t border-ink-200 pt-4">
                  <ReferralForm
                    educators={educatorOptions}
                    defaultEducatorId={admin.id}
                    fixed={{
                      userId: candidate.user.id,
                      courseId: candidate.result.courseId,
                      coachName: displayName(candidate.user),
                      courseTitle: candidate.result.courseTitle,
                    }}
                  />
                </div>
              </details>
            ))}
          </div>
        ) : (
          <EmptyState
            title="Nobody outstanding"
            description="Every rated coach is either above their course's pass mark or already has a case open."
          />
        )}
      </section>

      {/* ----------------------------- Cases ------------------------------ */}
      <section className="mb-10">
        <h2 className="mb-3 text-lg font-semibold text-ink-900">
          {includeClosed ? "All cases" : "Open cases"}
        </h2>
        {cases.length ? (
          <div className="card divide-y divide-ink-200">
            {orderedCases.map((supportCase) => {
              const due = deadlineOf.get(supportCase.id);
              const stage = stageOf(supportCase, due?.deadlineInForce.date ?? null);
              const status = CASE_STATUS[supportCase.status];
              return (
                <Link
                  key={supportCase.id}
                  href={`/admin/support/${supportCase.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-ink-50"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-ink-900">{displayName(supportCase.user)}</p>
                    <p className="mt-0.5 text-xs text-ink-500">
                      {supportCase.course.title} · opened {formatDate(supportCase.openedAt)} ·{" "}
                      {supportCase.attempts.length} of {supportCase.attemptsAllowed} assessment
                      {supportCase.attemptsAllowed === 1 ? "" : "s"} used
                      {supportCase.educator
                        ? ` · ${displayName(supportCase.educator)}`
                        : supportCase.educatorName
                          ? ` · ${supportCase.educatorName}`
                          : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {due && (
                      <Badge tone={deadlineTone(due.deadlineInForce.date)}>
                        {due.deadlineInForce.date
                          ? `${due.overdue ? "Was due" : "Due"} ${formatDate(due.deadlineInForce.date)}`
                          : "No deadline"}
                      </Badge>
                    )}
                    {supportCase.status === "IN_PROGRESS" ? (
                      <Badge tone={stage.tone}>{stage.label}</Badge>
                    ) : (
                      <Badge tone={status.tone}>{status.label}</Badge>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <EmptyState
            title="No support cases"
            description="Refer a coach from the list above, or open a case for someone else below."
          />
        )}
      </section>

      {/* --------------------------- Refer anyone -------------------------- */}
      <section>
        <details className="card card-pad">
          <summary className="cursor-pointer font-semibold text-ink-900">
            Refer a coach who isn&apos;t on that list
          </summary>
          <p className="mt-2 mb-4 text-sm text-ink-500 measure">
            For a course with no pass mark, or a coach you want to see deliver for any other
            reason.
          </p>
          <ReferralForm
            educators={educatorOptions}
            defaultEducatorId={admin.id}
            coaches={coaches.map((c) => ({ id: c.id, label: `${displayName(c)} — ${c.email}` }))}
            courses={courses.map((c) => ({
              id: c.id,
              label: c.season ? `${c.title} (${c.season})` : c.title,
            }))}
          />
        </details>
      </section>
    </>
  );
}
