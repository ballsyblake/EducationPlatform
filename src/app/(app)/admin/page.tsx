import Link from "next/link";
import { Badge, PageHeader, StatTile } from "@/components/ui";
import { staffCourseIds } from "@/lib/access";
import { isAdmin, requireStaff } from "@/lib/auth";
import { getGradingQueueCounts } from "@/lib/coursework";
import { prisma } from "@/lib/db";
import { getSupportQueueCount } from "@/lib/support";
import { CreateCourseForm } from "./create-course-form";

export const metadata = { title: "Manage" };

export default async function AdminPage() {
  const user = await requireStaff();
  // Null for an admin — the absence of a filter — and a list of ids for an
  // educator, who runs the courses they are rostered onto and no others.
  const scope = await staffCourseIds(user);
  const mine = scope === null ? {} : { id: { in: scope } };

  const [courses, queue, coachCount, supportQueue, openCases] = await Promise.all([
    prisma.course.findMany({
      where: mine,
      orderBy: [{ published: "desc" }, { createdAt: "desc" }],
      include: {
        _count: { select: { enrollments: true, assignments: true, quizzes: true, materials: true } },
        // Just the last one. The list needs to say whether delivery is over,
        // and pulling nine days per course to find out would be nine times the
        // rows for one date.
        days: { orderBy: { date: "desc" }, take: 1, select: { date: true } },
      },
    }),
    getGradingQueueCounts(scope),
    prisma.user.count({
      where: {
        role: "COACH",
        active: true,
        ...(scope === null ? {} : { enrollments: { some: { courseId: { in: scope } } } }),
      },
    }),
    getSupportQueueCount(new Date(), scope),
    prisma.supportCase.count({
      where: { status: "IN_PROGRESS", ...(scope === null ? {} : { courseId: { in: scope } }) },
    }),
  ]);

  // Closed cohorts sort below open ones, whatever their season. A closed course
  // is a record rather than work, and the first thing this page has to answer is
  // what is live — which it could not, when every cohort ever run sat in one
  // flat list.
  const now = new Date();
  const ordered = [...courses].sort((a, b) => {
    if (Boolean(a.closedAt) !== Boolean(b.closedAt)) return a.closedAt ? 1 : -1;
    return 0;
  });
  const openCourses = courses.filter((c) => !c.closedAt).length;

  return (
    <>
      <PageHeader
        title={isAdmin(user) ? "Manage program" : "Your courses"}
        subtitle={
          isAdmin(user)
            ? "Courses, coursework, and the staff who see them."
            : "The courses you are rostered onto."
        }
      />

      <div className="mb-8 grid grid-cols-2 gap-x-8 gap-y-6 lg:grid-cols-5">
        <StatTile
          label="Courses"
          value={openCourses}
          hint={
            courses.length - openCourses > 0
              ? `${courses.length - openCourses} closed`
              : "None closed yet"
          }
        />
        <StatTile label="Active coaches" value={coachCount} />
        <StatTile
          label="Needs grading"
          value={queue.total}
          tone={queue.total ? "warn" : "good"}
          hint={`${queue.submissions} submission${queue.submissions === 1 ? "" : "s"} and ${
            queue.attempts
          } quiz attempt${queue.attempts === 1 ? "" : "s"}`}
          href="/admin/grading"
        />
        <StatTile
          label="Published"
          value={courses.filter((c) => c.published).length}
          hint="Visible to coaches"
        />
        <StatTile
          label="In support"
          value={openCases}
          tone={supportQueue ? "warn" : "muted"}
          hint={
            supportQueue
              ? `${supportQueue} deliver${supportQueue === 1 ? "y" : "ies"} to assess`
              : "Open post-course cases"
          }
          href="/admin/support"
        />
      </div>

      <div className={`grid gap-6 ${isAdmin(user) ? "lg:grid-cols-[2fr_1fr]" : ""}`}>
        <section>
          <h2 className="mb-3 text-lg font-semibold text-ink-900">Courses</h2>
          {courses.length ? (
            <div className="card divide-y divide-ink-200">
              {ordered.map((course) => (
                <Link
                  key={course.id}
                  // Course settings are an admin's. An educator's way in is the
                  // course page they actually work on: the roll, the delivery
                  // write-ups, and what the course makes of each coach.
                  href={
                    isAdmin(user)
                      ? `/admin/courses/${course.id}`
                      : `/admin/courses/${course.id}/assess`
                  }
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-ink-50"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate font-medium text-ink-900">{course.title}</p>
                      {!course.published && <Badge tone="warn">Draft</Badge>}
                      {course.closedAt ? (
                        <Badge tone="muted">Closed</Badge>
                      ) : (
                        course.days[0] &&
                        course.days[0].date < now && <Badge tone="info">Delivered</Badge>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-ink-500">
                      {course.season ? `${course.season} · ` : ""}
                      {course._count.enrollments} enrolled · {course._count.assignments}{" "}
                      assignment{course._count.assignments === 1 ? "" : "s"} ·{" "}
                      {course._count.quizzes} quiz{course._count.quizzes === 1 ? "" : "zes"} ·{" "}
                      {course._count.materials} material{course._count.materials === 1 ? "" : "s"}
                    </p>
                  </div>
                  <span className="text-sm font-medium text-maroon-700">
                    {isAdmin(user) ? "Manage" : "Open"}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="card card-pad text-sm text-ink-500">
              {isAdmin(user)
                ? "No courses yet — create your first one on the right."
                : "You aren't rostered onto a course yet. An admin adds you to a course team from its register."}
            </div>
          )}
        </section>

        {isAdmin(user) && (
          <aside>
            <h2 className="mb-3 text-lg font-semibold text-ink-900">New course</h2>
            {/* The export route first: a cohort FQ has taken enrolments for
                already exists in the Learning Centre, and typing it in here and
                then importing its roster is the same work done twice. */}
            <div className="card card-pad mb-3">
              <p className="text-sm text-ink-700">
                Taken the enrolments in the Learning Centre?{" "}
                <Link
                  href="/admin/courses/new-from-export"
                  className="font-medium text-maroon-700 hover:underline"
                >
                  Create the cohort from its export
                </Link>{" "}
                and its roster comes with it.
              </p>
              {/* The same export, the other thing FQ do with it. Beside the
                  cohort link rather than on a page of its own, because
                  somebody holding a fresh export is in one of these two
                  moments and will not think to look under Action plans. */}
              <p className="mt-2 text-sm text-ink-700">
                Need the attendance register instead?{" "}
                <Link
                  href="/admin/registers/c-diploma"
                  className="font-medium text-maroon-700 hover:underline"
                >
                  Build the C Diploma register and welcome pack
                </Link>{" "}
                or{" "}
                <Link
                  href="/admin/registers/attendance"
                  className="font-medium text-maroon-700 hover:underline"
                >
                  the Foundation of Football one
                </Link>{" "}
                from the same export.
              </p>
            </div>
            <div className="card card-pad">
              <CreateCourseForm />
            </div>
          </aside>
        )}
      </div>
    </>
  );
}
