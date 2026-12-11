import { redirect } from "next/navigation";
import { BrandLogoLarge, hasBrandLogo } from "@/components/brand";
import {
  canRevealMagicLink,
  getCurrentUser,
  magicLinkAvailable,
  passwordSignInAvailable,
} from "@/lib/auth";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/dashboard");

  /* Two fields, split down the middle: Deep Maroon carrying the identity, white
     carrying the work. The form used to float as a small card in the centre of
     an empty white page, which is the shape of a consumer sign-up rather than
     the way in to an association's own system — and it left the one brand band
     this app has off the only page everybody sees. The full-colour master logo
     stays on the white side, which is where it is permitted (2.A); the maroon
     side gets the mono treatment. */
  return (
    <main className="min-h-screen md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <section className="flex flex-col justify-center bg-maroon-800 px-6 py-12 text-white md:min-h-screen md:px-12">
        <div>
          <h1 className="headline max-w-[14ch] text-2xl leading-snug md:text-3xl">
            Coach education
          </h1>
          <div className="mt-4 h-[4px] w-14 bg-maroon-400" />
          <p className="mt-5 max-w-[42ch] text-sm leading-relaxed text-white/80">
            Courses, assessments and feedback for Football Queensland coaches — from the attendance
            register on the field to the action plan a coach is sent.
          </p>
        </div>
      </section>

      <section className="flex items-center justify-center px-6 py-12 md:px-10">
        <div className="w-full max-w-sm">
          {/* The full-colour master logo belongs on white, and this is the only
              white ground on the page (2.A). The Deep Maroon side carries the
              product's name set in brand type instead, which is not the mark. */}
          {hasBrandLogo && (
            <div className="mb-10 flex justify-start">
              <BrandLogoLarge />
            </div>
          )}

          <h2 className="text-lg font-semibold text-ink-900">Sign in</h2>
          <p className="mt-1 mb-6 text-sm text-ink-600">
            Staff and assessors only. Coaches are enrolled by the program.
          </p>

          <LoginForm
            emailEnabled={magicLinkAvailable()}
            passwordEnabled={passwordSignInAvailable()}
          />

          {canRevealMagicLink() && (
            <p className="mt-8 border-t border-ink-200 pt-4 text-xs leading-relaxed text-ink-500">
              Running in dev mail mode — sign-in links are printed to the server console and{" "}
              <code className="rounded bg-ink-100 px-1 py-0.5">.mail-outbox.log</code>. Set{" "}
              <code className="rounded bg-ink-100 px-1 py-0.5">SMTP_HOST</code> to send real email.
            </p>
          )}
        </div>
      </section>
    </main>
  );
}
