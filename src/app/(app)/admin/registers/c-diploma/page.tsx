import { PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { CDiplomaRegisterForm } from "./c-diploma-form";

export const metadata = { title: "C Diploma register and welcome pack" };

/**
 * A C Diploma cohort's pre-course paperwork, out of a Learning Centre export.
 *
 * The third of the register pages, and the one for a diploma. `/admin/registers`
 * reads a finished register and writes a coach's assessment documents;
 * `/admin/registers/attendance` writes a Foundation of Football register; this
 * writes the C Diploma register and the welcome pack that goes with it, which
 * are the two things FQ send before a course runs and the two things somebody
 * currently retypes out of the same CSV.
 *
 * Read-only. Nothing is written to the database.
 */
export default async function CDiplomaRegisterPage() {
  await requireAdmin();

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={{ href: "/admin/registers", label: "Action plans" }}
        title="C Diploma register and welcome pack"
        subtitle="Upload a Learning Centre participant export and download FQ's 2027 C Diploma register with the roster in it, and the pre-course welcome pack as a PDF."
      />

      <section className="card card-pad">
        <CDiplomaRegisterForm />
      </section>
    </div>
  );
}
