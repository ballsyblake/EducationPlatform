import { PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { AttendanceRegisterForm } from "./attendance-register-form";

export const metadata = { title: "Attendance register from an export" };

/**
 * A Foundation of Football attendance register, out of a Learning Centre
 * export.
 *
 * The other direction from `/admin/registers`, which reads a finished register
 * and writes documents. This writes the register itself: FQ take the
 * enrolments in the Learning Centre, export them, and then retype eleven
 * coaches' usernames, names, emails and dates of birth into the template
 * before the course has even run. The export already holds every one of them.
 *
 * Read-only, like its neighbour. Nothing is written to the database — no coach
 * is created and no cohort touched. Creating records from an export is
 * `/admin/courses/new-from-export`, which is a separate and deliberate step;
 * this hands back a file.
 */
export default async function AttendanceRegisterPage() {
  await requireAdmin();

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={{ href: "/admin/registers", label: "Action plans" }}
        title="Attendance register from an export"
        subtitle="Upload a Learning Centre participant export and download FQ's Foundation of Football register with the roster already in it."
      />

      <section className="card card-pad">
        <AttendanceRegisterForm />
      </section>
    </div>
  );
}
