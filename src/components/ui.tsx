import Link from "next/link";
import type { ReactNode } from "react";

export type Tone = "muted" | "good" | "ok" | "warn" | "bad" | "info";

/* A judgement in this program is a fill colour on a register cell, so a badge
   is set as one: a square-cornered tint behind dark text, not a pill. The
   highlight colours earn their keep here, per "sparingly … to add brightness". */
const TONE_CLASSES: Record<Tone, string> = {
  muted: "bg-ink-100 text-ink-600",
  good: "bg-status-green-bg text-status-green-fg",
  ok: "bg-status-blue-bg text-status-blue-fg",
  warn: "bg-status-orange-bg text-status-orange-fg",
  // No red exists in the palette, so anything urgent speaks in Maroon.
  bad: "bg-maroon-100 text-maroon-800",
  info: "bg-status-blue-bg text-status-blue-fg",
};

export function Badge({ tone = "muted", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`badge ${TONE_CLASSES[tone]}`}>{children}</span>;
}

export function PageHeader({
  title,
  subtitle,
  breadcrumb,
  action,
}: {
  title: string;
  subtitle?: ReactNode;
  breadcrumb?: { href: string; label: string };
  action?: ReactNode;
}) {
  return (
    <div className="mb-7">
      {breadcrumb && (
        <Link
          href={breadcrumb.href}
          className="mb-2 inline-block text-sm text-ink-500 hover:text-maroon-700"
        >
          ← {breadcrumb.label}
        </Link>
      )}
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          {/* Main headlines: SemiBold, all caps, tracked out to match the logo (2.D). */}
          <h1 className="headline text-xl text-ink-900">{title}</h1>
        </div>
        {action}
      </div>
      {/* The page's one mark: a short length of Maroon on a full-width hairline. */}
      <div className="masthead-rule" />
      {subtitle && <div className="mt-3 max-w-[70ch] text-sm text-ink-600">{subtitle}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-2 border border-dashed border-ink-200 bg-ink-50 px-6 py-10">
      <p className="font-semibold text-ink-800">{title}</p>
      {description && <p className="max-w-[60ch] text-sm text-ink-600">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/* A spine in the reading's own tone. Used by figures, and by any row that
   carries a judgement — which is the register's own device, where a level is a
   fill colour on the cell and nothing else. */
export const SPINE: Record<Tone, string> = {
  muted: "border-ink-300",
  good: "border-status-green-fg",
  ok: "border-maroon-400",
  warn: "border-highlight-orange",
  bad: "border-maroon-600",
  info: "border-maroon-400",
};

export function StatTile({
  label,
  value,
  hint,
  tone = "muted",
  href,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: Tone;
  /** Where the work behind the figure is done. A count of things waiting on
      somebody is a worse tile for not being the way to go and clear them. */
  href?: string;
}) {
  // Figures are read as type, so they stay in colours that hold contrast —
  // Maroon leads, and the darkened highlight tones carry status.
  const accent: Record<Tone, string> = {
    muted: "text-ink-900",
    // Green, so an all-clear figure doesn't read as an alarm in Maroon.
    good: "text-status-green-fg",
    ok: "text-maroon-800",
    warn: "text-status-orange-fg",
    bad: "text-maroon-800",
    info: "text-maroon-800",
  };
  const body = (
    <>
      <p className={`num text-[1.75rem] leading-none font-bold tracking-tight ${accent[tone]}`}>
        {value}
      </p>
      <p className="mt-1.5 text-sm font-medium text-ink-700">{label}</p>
      {hint && <p className="mt-0.5 text-xs text-ink-500">{hint}</p>}
    </>
  );

  if (href) {
    return (
      <Link href={href} className={`figure-spine block ${SPINE[tone]} hover:border-maroon-600`}>
        {body}
      </Link>
    );
  }

  return <div className={`figure-spine ${SPINE[tone]}`}>{body}</div>;
}

export function ProgressBar({ value, tone = "good" }: { value: number; tone?: Tone }) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  // A progress bar is a large area of colour, so the lead brand colour carries
  // it rather than a highlight.
  const fill: Record<Tone, string> = {
    muted: "bg-ink-300",
    good: "bg-maroon-600",
    ok: "bg-maroon-600",
    warn: "bg-highlight-orange",
    bad: "bg-maroon-800",
    info: "bg-maroon-600",
  };
  return (
    <div
      className="h-1.5 w-full overflow-hidden bg-ink-100"
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={`h-full ${fill[tone]}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p className="border-l-[3px] border-maroon-600 bg-maroon-50 px-3 py-2 text-sm text-maroon-800">
      {message}
    </p>
  );
}

export function FormSuccess({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p className="border-l-[3px] border-status-green-fg bg-status-green-bg px-3 py-2 text-sm text-status-green-fg">
      {message}
    </p>
  );
}
