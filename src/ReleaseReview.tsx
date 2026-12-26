import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { request } from "./api";
import { QueryFeedback, integer } from "./components";
import { useI18n } from "./i18n";
import { Key } from "./ReportBars";
import type { Day, Project } from "./types";

type Snapshot = { at: number; version: number; restoredFrom: number };
type ProfileBin = { key: string; devices: number };
const dayMs = 86400000;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const dayStart = (ms: number) => Math.floor(ms / dayMs) * dayMs;

function Column({
  count,
  max,
  fatal = 0,
  installations = false,
}: {
  count: number;
  max: number;
  fatal?: number;
  installations?: boolean;
}) {
  return (
    <span className="review-col" aria-hidden="true">
      <b>{integer(count)}</b>
      <span style={{ height: (72 * count) / max + "%" }}>
        {!!fatal && <i className="report-failed" style={{ flex: fatal }} />}
        {count > fatal && (
          <i
            className={installations ? "series-0" : "report-unmatched"}
            style={{ flex: count - fatal }}
          />
        )}
      </span>
    </span>
  );
}

export function ReleaseReview({
  project,
  history,
}: {
  project: Project;
  history: Snapshot[];
}) {
  const { t } = useI18n();
  const [anchor, setAnchor] = useState("");
  const [picked, setPicked] = useState("");
  const client = project.kind === "client";
  const today = dayStart(Date.now());
  const first = today - (client ? 89 : 179) * dayMs;
  const available = history.filter((e) => e.at >= first && e.at < today + dayMs);
  const review = useQuery({
    queryKey: ["release-review", project.id, today, history[0]?.version],
    enabled: !!available.length,
    queryFn: async ({ signal }) => {
      const [daily, profiles] = await Promise.all([
        request<Day[]>("/admin/stats/daily", "GET", undefined, project.id, signal),
        client
          ? request<ProfileBin[]>(
              "/admin/profiles/versions?days=90",
              "GET",
              undefined,
              project.id,
              signal,
            )
          : [],
      ]);
      const counts = new Map<string, number>();
      for (const b of profiles) counts.set(b.key, (counts.get(b.key) ?? 0) + b.devices);
      return { daily, counts };
    },
  });
  if (!available.length) return null;
  if (!review.data || review.error) return <QueryFeedback query={review} />;
  const focus = available.find((e) => String(e.version) === anchor) ?? available[0];
  // Keep the release in view without inventing future or expired observations.
  const start = Math.max(
    first,
    Math.min(today - 6 * dayMs, dayStart(focus.at) - 3 * dayMs),
  );
  const { daily, counts } = review.data;
  const week = Array.from({ length: 7 }, (_, i) => {
    const day = isoDay(start + i * dayMs);
    const errors = daily.find((d) => d.day === day);
    const changes = available.filter((e) => isoDay(e.at) === day).reverse();
    return {
      day,
      changes,
      profiles: counts.get(day) ?? 0,
      total: errors?.total ?? 0,
      fatal: errors?.fatal ?? 0,
    };
  });
  const current =
    week.find((d) => d.day === picked) ?? week.find((d) => d.day === isoDay(focus.at))!;
  const maxProfiles = Math.max(1, ...week.map((d) => d.profiles));
  const maxErrors = Math.max(1, ...week.map((d) => d.total));
  const action = (e: Snapshot) => t(e.restoredFrom ? "Rollback" : "Publish");
  return (
    <section className="report-chart release-review">
      <div className="report-head">
        <h3>
          {t("Release review")}{" "}
          <small>
            · {week[0].day} – {week[6].day} UTC
          </small>
        </h3>
        <select
          aria-label={t("Snapshot to review")}
          value={focus.version}
          onChange={(e) => {
            setAnchor(e.target.value);
            setPicked("");
          }}
        >
          {available.map((e) => (
            <option value={e.version} key={e.version}>
              {isoDay(e.at)} · {action(e)} v{e.version}
            </option>
          ))}
        </select>
      </div>
      <Key
        labels={[
          ...(client ? [t("Reporting installations")] : []),
          t("Non-fatal events"),
          t("Fatal events"),
        ]}
        colors={[...(client ? ["series-0"] : []), "report-unmatched", "report-failed"]}
      />
      <div className="review-week">
        {week.map((d) => {
          const last = d.changes[d.changes.length - 1];
          const text = [
            d.day,
            ...d.changes.map((e) => action(e) + " v" + e.version),
            ...(client
              ? [t("Reporting installations") + " " + integer(d.profiles)]
              : []),
            t("Error events") + " " + integer(d.total),
            t("Fatal events") + " " + integer(d.fatal),
          ].join(" · ");
          return (
            <button
              key={d.day}
              aria-label={text}
              title={text}
              aria-pressed={current === d}
              onClick={() => setPicked(d.day)}
            >
              <span
                className={last?.restoredFrom ? "review-rollback" : "review-publish"}
              >
                {last &&
                  (d.changes.length > 1 ? (
                    <>
                      <span className="review-count">
                        {t("{count} changes", { count: d.changes.length })}
                      </span>
                      <span className="review-compact">×{d.changes.length}</span>
                    </>
                  ) : (
                    action(last)
                  ))}
              </span>
              {client && <Column count={d.profiles} max={maxProfiles} installations />}
              <Column count={d.total} max={maxErrors} fatal={d.fatal} />
              <time dateTime={d.day}>{d.day.slice(5).replace("-", "/")}</time>
            </button>
          );
        })}
      </div>
      <div className="visual-readout" aria-live="polite">
        <strong>{current.day} UTC</strong>
        {client && (
          <span>
            {t("Reporting installations")} <b>{integer(current.profiles)}</b>
          </span>
        )}
        <span>
          {t("Error events")} <b>{integer(current.total)}</b>
        </span>
        <span>
          {t("Fatal events")} <b>{integer(current.fatal)}</b>
        </span>
        <div className="review-changes">
          {current.changes.length
            ? current.changes.map((e) => (
                <span key={e.version} aria-current={e.version === focus.version}>
                  {new Date(e.at).toISOString().slice(11, 19)} · {action(e)} v
                  {e.version}
                  {!!e.restoredFrom &&
                    " · " + t("Restored from v{version}", { version: e.restoredFrom })}
                </span>
              ))
            : t("No recorded changes this day")}
        </div>
      </div>
    </section>
  );
}
