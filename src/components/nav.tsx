"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavLink = { href: string; label: string };

/** Whether a path sits under a link, exactly or as one of its sub-routes. */
function matches(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function NavLinks({ links }: { links: NavLink[] }) {
  const pathname = usePathname();

  // The longest matching href wins, and only that one lights up.
  //
  // Marking every match highlighted two tabs at once wherever one section's
  // path is a prefix of another's, which is most of this app: /admin is a
  // prefix of /admin/grading, /admin/courses of /admin/courses/[id]/days. The
  // section a page belongs to is the most specific link that contains it, so
  // the deepest match is the answer — and a page with no link of its own, like
  // a coach under /admin/coaches/[enrollmentId], still correctly lights up the
  // section above it.
  const activeHref = links
    .filter((l) => matches(pathname, l.href))
    .reduce<string | null>((best, l) => (best && best.length >= l.href.length ? best : l.href), null);

  // Wrapped, not scrolled. These tabs used to sit in an `overflow-x-auto`
  // strip, and an admin's row of them is wider than the bar: the last two —
  // Attendance register and Coach register — ran off the right-hand edge with
  // no scrollbar and nothing to say they were there, so the only way to reach
  // a page was to know its URL. Blake reported exactly that about the
  // attendance register on 2026-12-11. A second line of tabs on a narrow
  // window is the cost, and it is cheap next to a page nobody can find.
  return (
    <nav className="flex flex-wrap items-center gap-1">
      {links.map((link) => {
        const active = link.href === activeHref;

        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            /* A tab is marked by a rule under the word, not by a filled pill.
               Eleven filled pills across a maroon bar read as eleven buttons;
               the rule says which section you are in and nothing else. */
            className={`-mb-px border-b-2 px-3 py-2.5 text-sm whitespace-nowrap transition-colors ${
              active
                ? "border-maroon-600 font-semibold text-maroon-700"
                : "border-transparent font-medium text-ink-600 hover:border-ink-300 hover:text-ink-900"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
