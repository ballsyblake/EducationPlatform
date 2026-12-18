import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { jpegSize } from "./pdf";
import { buildWelcomePack, type WelcomePackFill } from "./welcome-pack";

/**
 * The welcome pack, with FQ's cover read off disk.
 *
 * The cover is page 1 of their own Word file, rendered once at 150 dpi and
 * committed: a full-bleed photograph, the two federations' logos and four
 * lines of Gibson, none of which changes per course. Rebuilding it in
 * Helvetica over the raw photograph would be a lookalike of a page FQ send to
 * every coach in the state, so it goes out as the page itself.
 *
 * Under `public/templates` beside the register templates, read at request
 * time. It is FQ's published front cover and holds nothing personal.
 */
const COVER = path.join(process.cwd(), "public", "templates", "c-diploma-welcome-cover.jpg");

export class WelcomePackError extends Error {}

export async function welcomePackPdf(fill: WelcomePackFill): Promise<Buffer> {
  let cover: Buffer;
  try {
    cover = await readFile(COVER);
  } catch {
    throw new WelcomePackError(
      "The welcome pack's cover page is missing from this deployment (public/templates).",
    );
  }

  const size = jpegSize(cover);
  if (!size) throw new WelcomePackError("The welcome pack's cover page is not a readable JPEG.");

  return buildWelcomePack(fill, { data: cover, ...size });
}
