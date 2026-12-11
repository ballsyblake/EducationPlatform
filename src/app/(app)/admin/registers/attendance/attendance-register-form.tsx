"use client";

import { useState } from "react";
import { FormError } from "@/components/ui";
import {
  enrolledOnly,
  fofRegisterRows,
  FOF_REGIONS,
  suggestFofRegister,
  type FofSuggestion,
} from "@/lib/fof-register";
import { parseParticipantCsv, type ParticipantRow } from "@/lib/participant-csv";

/**
 * Choose an export, check what it says, download the register.
 *
 * No server action and no preview round trip: the CSV is parsed here — the
 * parser is pure and shared with the import routes, so the preview cannot
 * disagree with the file that comes back — and the export text rides in a
 * hidden field to the download route. One upload, one download.
 *
 * The three fields the export cannot answer are filled in as suggestions and
 * left editable. The venue comes out of the file name and the region out of a
 * lookup over the venue, both of which will be wrong eventually; being wrong in
 * a box somebody retypes costs a keystroke. The course date is nowhere in the
 * export at all — FQ book it elsewhere — so it is typed or left blank.
 */
export function AttendanceRegisterForm() {
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<FofSuggestion | null>(null);
  const [rows, setRows] = useState<ParticipantRow[]>([]);
  const [skipped, setSkipped] = useState<ParticipantRow[]>([]);
  const [fields, setFields] = useState({ location: "", region: "", course: "", courseDate: "" });

  async function onFile(file: File | undefined) {
    if (!file) return;
    const text = await file.text();
    const parsed = parseParticipantCsv(text);
    if (parsed.error) {
      setError(parsed.error);
      setSuggestion(null);
      setRows([]);
      return;
    }
    if (!parsed.rows.length) {
      setError("That file has a heading row and nobody under it.");
      setSuggestion(null);
      setRows([]);
      return;
    }

    const { kept, skipped: dropped } = enrolledOnly(parsed.rows);
    const guess = suggestFofRegister({
      fileName: file.name,
      courseColumn: parsed.rows.find((row) => row.courses)?.courses,
    });

    setError(null);
    setFileName(file.name);
    setCsv(text);
    setRows(kept);
    setSkipped(dropped);
    setSuggestion(guess);
    setFields({
      location: guess.location ?? "",
      region: guess.region ?? "",
      course: guess.course,
      courseDate: "",
    });
  }

  const set = (name: keyof typeof fields) => (value: string) =>
    setFields((current) => ({ ...current, [name]: value }));

  const preview = suggestion ? fofRegisterRows(rows, fields.course || suggestion.course) : [];

  return (
    <div className="space-y-5">
      <FormError message={error} />

      <form
        action="/admin/registers/attendance/export"
        method="post"
        encType="multipart/form-data"
        className="space-y-4"
      >
        <input type="hidden" name="csv" value={csv} />
        <input type="hidden" name="fileName" value={fileName ?? ""} />

        <div>
          <label className="label" htmlFor="fof-export">
            Learning Centre export (.csv)
          </label>
          <input
            id="fof-export"
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => void onFile(e.target.files?.[0])}
            className="block w-full text-sm text-ink-600 file:mr-3 file:rounded-lg file:border-0 file:bg-ink-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-ink-700 hover:file:bg-ink-200"
          />
          <p className="hint">
            The participant export, under the name the Learning Centre gives it — the file name
            is where the venue comes from.
          </p>
        </div>

        {suggestion && (
          <div className="space-y-4 rounded-xl bg-ink-50 p-4">
            <div>
              <p className="section-title">From the file</p>
              <p className="text-xs text-ink-500">
                {fileName} · read as &ldquo;{suggestion.stem}&rdquo;. {rows.length}{" "}
                {rows.length === 1 ? "coach" : "coaches"} on the register.
                {skipped.length > 0 && (
                  <>
                    {" "}
                    {skipped.length}{" "}
                    {skipped.length === 1 ? "row is" : "rows are"} left off —{" "}
                    {skipped.map((row) => row.status || "no status").join(", ")} rather than
                    enrolled.
                  </>
                )}
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="fof-location">
                  Location
                </label>
                <input
                  id="fof-location"
                  name="location"
                  value={fields.location}
                  onChange={(e) => set("location")(e.target.value)}
                  className="input"
                />
                <p className="hint">The venue, as it should read on every row.</p>
              </div>

              <div>
                <label className="label" htmlFor="fof-region">
                  Region
                </label>
                {/*
                  A select, not a box: the register's Region column validates
                  against FQ's own nine-region list on its Info Box tab, and a
                  near miss — "Central Queensland" for "Central Q" — is a cell
                  Excel flags on the file FQ then circulate.
                */}
                <select
                  id="fof-region"
                  name="region"
                  value={fields.region}
                  onChange={(e) => set("region")(e.target.value)}
                  className="input"
                >
                  <option value="">Leave blank</option>
                  {FOF_REGIONS.map((region) => (
                    <option key={region} value={region}>
                      {region}
                    </option>
                  ))}
                </select>
                <p className="hint">
                  {suggestion.region
                    ? `Taken from the venue. The export's own Suborganisation column is FQ's internal grouping, not one of these.`
                    : `Nothing here recognised that venue, so pick the region.`}
                </p>
              </div>

              <div>
                <label className="label" htmlFor="fof-course">
                  Courses
                </label>
                <input
                  id="fof-course"
                  name="course"
                  value={fields.course}
                  onChange={(e) => set("course")(e.target.value)}
                  className="input"
                />
                <p className="hint">The export&rsquo;s own answer, per row where rows differ.</p>
              </div>

              <div>
                <label className="label" htmlFor="fof-date">
                  Course date
                </label>
                <input
                  id="fof-date"
                  name="courseDate"
                  type="date"
                  value={fields.courseDate}
                  onChange={(e) => set("courseDate")(e.target.value)}
                  className="input"
                />
                <p className="hint">
                  Not in the export — nothing in it carries a schedule. Blank is fine; the
                  column is there to be filled in.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" className="btn-primary" disabled={!rows.length}>
                Download the register
              </button>
              <p className="text-xs text-ink-500">
                FQ&rsquo;s own template with the roster written in — its dropdowns, the 1&ndash;5
                descriptors on the Info Box tab and its print settings all intact. Gender,
                attendance, the rating and the CET notes come back blank: they are the
                course&rsquo;s to fill in.
              </p>
            </div>
          </div>
        )}
      </form>

      {preview.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-ink-200 text-left text-xs uppercase tracking-wide text-ink-500">
                <th className="py-2 pr-3 font-medium">Username</th>
                <th className="py-2 pr-3 font-medium">Name</th>
                <th className="py-2 pr-3 font-medium">Courses</th>
                <th className="py-2 pr-3 font-medium">Email</th>
                <th className="py-2 pr-3 font-medium">Phone</th>
                <th className="py-2 pr-3 font-medium">Date of birth</th>
                <th className="py-2 font-medium">On FALC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-200">
              {preview.map((row, at) => (
                <tr key={`${row.username ?? "row"}-${at}`}>
                  <td className="whitespace-nowrap py-2 pr-3">{row.username ?? "—"}</td>
                  <td className="whitespace-nowrap py-2 pr-3">
                    {[row.firstName, row.lastName].filter(Boolean).join(" ") || "—"}
                  </td>
                  <td className="py-2 pr-3">{row.course}</td>
                  <td className="py-2 pr-3">{row.email ?? "—"}</td>
                  <td className="whitespace-nowrap py-2 pr-3">{row.phone ?? "—"}</td>
                  <td className="whitespace-nowrap py-2 pr-3">{row.dob ?? "—"}</td>
                  <td className="py-2">{row.registeredOnFalc || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
