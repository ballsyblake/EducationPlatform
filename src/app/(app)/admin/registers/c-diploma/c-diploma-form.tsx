"use client";

import { useState } from "react";
import { FormError } from "@/components/ui";
import {
  C_REGISTER_ROWS,
  DEFAULT_DAYS,
  suggestCRegister,
  type CourseDay,
  type CRegisterSuggestion,
} from "@/lib/c-register";
import { enrolledOnly } from "@/lib/fof-register";
import { parseParticipantCsv, type ParticipantRow } from "@/lib/participant-csv";
import { longDate } from "@/lib/welcome-pack";

/**
 * Choose an export, say when and where the course runs, download both files.
 *
 * The same shape as the Foundation form next door: the CSV is parsed here with
 * the shared parser and rides to the download route as text, so the preview
 * and the register cannot disagree about what the file said.
 *
 * The course name and the venue are guessed from the file name and left
 * editable. The four days are not in the export at all — FQ book them
 * elsewhere — and a day left blank comes back as the template's own `TBD` on
 * the register and FQ's `XXX` on the welcome pack, which is a pack that can go
 * out before the last day is settled.
 */
export function CDiplomaRegisterForm() {
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<CRegisterSuggestion | null>(null);
  const [rows, setRows] = useState<ParticipantRow[]>([]);
  const [skipped, setSkipped] = useState<ParticipantRow[]>([]);
  const [fields, setFields] = useState({ courseName: "", location: "", address: "" });
  const [days, setDays] = useState<CourseDay[]>(DEFAULT_DAYS);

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
    const guess = suggestCRegister({
      fileName: file.name,
      courseColumn: parsed.rows.find((row) => row.courses)?.courses,
    });

    setError(null);
    setFileName(file.name);
    setCsv(text);
    setRows(kept);
    setSkipped(dropped);
    setSuggestion(guess);
    setFields({ courseName: guess.courseName, location: guess.location, address: "" });
    setDays(DEFAULT_DAYS);
  }

  const set = (name: keyof typeof fields) => (value: string) =>
    setFields((current) => ({ ...current, [name]: value }));

  const setDay = (at: number, part: keyof CourseDay) => (value: string) =>
    setDays((current) =>
      current.map((day, index) => (index === at ? { ...day, [part]: value } : day)),
    );

  const over = Math.max(0, rows.length - C_REGISTER_ROWS);
  const onRegister = rows.slice(0, C_REGISTER_ROWS);

  return (
    <div className="space-y-5">
      <FormError message={error} />

      <form
        action="/admin/registers/c-diploma/export"
        method="post"
        encType="multipart/form-data"
        className="space-y-4"
      >
        <input type="hidden" name="csv" value={csv} />

        <div>
          <label className="label" htmlFor="c-export">
            Learning Centre export (.csv)
          </label>
          <input
            id="c-export"
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => void onFile(e.target.files?.[0])}
            className="input-file"
          />
          <p className="hint measure">
            The participant export, under the name the Learning Centre gives it — the course and
            the region come from the file name.
          </p>
        </div>

        {suggestion && (
          <div className="space-y-4 rounded bg-ink-50 p-4">
            <div>
              <p className="section-title">From the file</p>
              <p className="text-xs text-ink-500">
                {fileName} · read as &ldquo;{suggestion.stem}&rdquo;. {onRegister.length}{" "}
                {onRegister.length === 1 ? "coach" : "coaches"} on the register.
                {skipped.length > 0 && (
                  <>
                    {" "}
                    {skipped.length} {skipped.length === 1 ? "row is" : "rows are"} left off —{" "}
                    {skipped.map((row) => row.status || "no status").join(", ")} rather than
                    enrolled.
                  </>
                )}
                {over > 0 && (
                  <>
                    {" "}
                    <strong>
                      {over} {over === 1 ? "coach is" : "coaches are"} past the {C_REGISTER_ROWS}{" "}
                      the template&rsquo;s Attendance sheet is wired for
                    </strong>{" "}
                    and will need adding by hand, under Catch Ups and Deferrals.
                  </>
                )}
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="c-course-name">
                  Course name
                </label>
                <input
                  id="c-course-name"
                  name="courseName"
                  value={fields.courseName}
                  onChange={(e) => set("courseName")(e.target.value)}
                  className="input"
                />
                <p className="hint">Course Info C4. The register titles itself from this.</p>
              </div>

              <div>
                <label className="label" htmlFor="c-location">
                  Location
                </label>
                <input
                  id="c-location"
                  name="location"
                  value={fields.location}
                  onChange={(e) => set("location")(e.target.value)}
                  className="input"
                />
                <p className="hint">The club, not the region — the file name only knows the region.</p>
              </div>

              <div className="sm:col-span-2">
                <label className="label" htmlFor="c-address">
                  Address
                </label>
                <input
                  id="c-address"
                  name="address"
                  value={fields.address}
                  onChange={(e) => set("address")(e.target.value)}
                  className="input"
                />
                <p className="hint measure">
                  Where coaches drive to. This is the welcome pack&rsquo;s Venue line as well as
                  the register&rsquo;s address, so write it as a coach needs to read it.
                </p>
              </div>
            </div>

            <div>
              <p className="section-title">Course dates</p>
              <p className="hint measure">
                Not in the export — nothing in it carries a schedule. A day left blank comes back
                as TBD on the register and XXX on the welcome pack.
              </p>
              <div className="mt-3 space-y-3">
                {days.map((day, at) => (
                  <div key={at} className="grid items-end gap-3 sm:grid-cols-[6rem_1fr_1fr_1fr]">
                    <p className="text-sm font-medium">Day {at + 1}</p>
                    <div>
                      <label className="label" htmlFor={`c-day-${at}`}>
                        Date
                      </label>
                      <input
                        id={`c-day-${at}`}
                        name={`day${at + 1}Date`}
                        type="date"
                        value={day.date ?? ""}
                        onChange={(e) => setDay(at, "date")(e.target.value)}
                        className="input"
                      />
                    </div>
                    <div>
                      <label className="label" htmlFor={`c-start-${at}`}>
                        Start
                      </label>
                      <input
                        id={`c-start-${at}`}
                        name={`day${at + 1}Start`}
                        type="time"
                        value={day.start}
                        onChange={(e) => setDay(at, "start")(e.target.value)}
                        className="input"
                      />
                    </div>
                    <div>
                      <label className="label" htmlFor={`c-end-${at}`}>
                        End
                      </label>
                      <input
                        id={`c-end-${at}`}
                        name={`day${at + 1}End`}
                        type="time"
                        value={day.end}
                        onChange={(e) => setDay(at, "end")(e.target.value)}
                        className="input"
                      />
                    </div>
                    <p className="hint sm:col-span-4 sm:-mt-1">
                      {day.date ? longDate(day.date) : "To be booked"}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" className="btn-primary" disabled={!onRegister.length}>
                Download the register and the welcome pack
              </button>
              <p className="text-xs text-ink-500 measure">
                A zip of two files: FQ&rsquo;s 2027 register with the course and the roster in it,
                and the pre-course welcome pack as a PDF. Attendance, ratings and outcomes come
                back empty — they are the course&rsquo;s to fill in.
              </p>
            </div>
          </div>
        )}
      </form>

      {onRegister.length > 0 && (
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th className="py-2 pr-3 font-medium">#</th>
                <th className="py-2 pr-3 font-medium">Name</th>
                <th className="py-2 pr-3 font-medium">FA number</th>
                <th className="py-2 pr-3 font-medium">Email</th>
                <th className="py-2 pr-3 font-medium">Date of birth</th>
                <th className="py-2 font-medium">Region</th>
              </tr>
            </thead>
            <tbody>
              {onRegister.map((row, at) => (
                <tr key={`${row.username ?? "row"}-${at}`}>
                  <td className="py-2 pr-3">{at + 1}</td>
                  <td className="whitespace-nowrap py-2 pr-3">
                    {[row.firstName, row.lastName].filter(Boolean).join(" ") || "—"}
                  </td>
                  <td className="whitespace-nowrap py-2 pr-3">{row.externalId ?? "—"}</td>
                  <td className="py-2 pr-3">{row.email ?? "—"}</td>
                  <td className="whitespace-nowrap py-2 pr-3">{row.dob ?? "—"}</td>
                  <td className="py-2">{row.suborganisation ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
