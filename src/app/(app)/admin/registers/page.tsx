import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { RegisterForm } from "./register-form";

export const metadata = { title: "Action plans from a register" };

/**
 * Action plans and feedback letters, out of a course register.
 *
 * The documents FQ send every coach at the end of a course, which until now
 * were typed one at a time from the register that already holds every word of
 * them: the assessor, the block, the topic, the write-up and the three action
 * steps per delivery are all in the Assessment sheet, and the pass/fail split
 * is in the Attendance sheet's Outcome column.
 *
 * Read-only on purpose. The register is parsed, classified and turned into
 * documents, and nothing is written to the database — importing a register
 * loads real coaches' records and is a separate, deliberate step.
 */
export default async function RegistersPage() {
  await requireAdmin();

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={{ href: "/admin", label: "Manage" }}
        title="Action plans from a register"
        subtitle="Upload a course register, check who needs an action plan and who passed, and download a document for each of them."
      />

      {/* Above the upload form, not under it. It started as a sentence at the
          foot of this page and Blake could not find the page it points at,
          which is the whole problem with a link under somebody else's form:
          you have to already be on the wrong page to see it. It now has a tab
          of its own as well. */}
      <section className="card card-pad">
        <h2 className="text-lg font-semibold text-ink-900">
          Starting a course rather than finishing one?
        </h2>
        <p className="mt-1 text-sm text-ink-700">
          <Link
            href="/admin/registers/c-diploma"
            className="font-medium text-maroon-700 hover:underline"
          >
            Build the C Diploma register and welcome pack from its export
          </Link>{" "}
          — upload the Learning Centre participant export and FQ&rsquo;s 2027 register comes back
          with the course and the roster in it, with the pre-course welcome pack as a PDF beside
          it.
        </p>
        <p className="mt-2 text-sm text-ink-700">
          <Link
            href="/admin/registers/attendance"
            className="font-medium text-maroon-700 hover:underline"
          >
            Build the Foundation of Football register from its export
          </Link>{" "}
          — the same, for a grassroots course.
        </p>
      </section>

      <section className="card card-pad">
        <RegisterForm />
      </section>
    </div>
  );
}
