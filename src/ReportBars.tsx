import { useState } from "react";
import { integer } from "./components";
import { useI18n } from "./i18n";

const sum = (values: number[]) => values.reduce((s, v) => s + v, 0);
export function percent(n: number, total: number) {
  if (!total) return "—";
  const pct = 100 * n / total;
  if (n && pct < 0.05) return "<0.1%";
  if (n < total && pct >= 99.95) return ">99.9%";
  return pct.toFixed(1) + "%";
}

export function Segments({
  counts,
  colors,
  scale,
}: {
  counts: number[];
  colors: string[];
  scale: number;
}) {
  return (
    <span className="report-segments" aria-hidden="true">
      {counts.map(
        (n, i) =>
          n > 0 && (
            <span
              className={"version-piece version-fill " + colors[i]}
              key={i}
              data-digits={String(n).length}
              style={{ width: (100 * n) / scale + "%" }}
            >
              <b>{integer(n)}</b>
            </span>
          ),
      )}
    </span>
  );
}

export function Key({
  labels,
  colors,
  counts,
}: {
  labels: string[];
  colors: string[];
  counts?: number[];
}) {
  return (
    <div className="version-key">
      {labels.map((label, i) => (
        <span key={label}>
          <i className={"version-fill " + colors[i]} />
          {label}
          {counts && <b>{integer(counts[i])}</b>}
        </span>
      ))}
    </div>
  );
}

export type DepartmentCoverage = {
  departmentId: string;
  name: string;
  status: string;
  desktopOnly: number;
  both: number;
  mobileOnly: number;
  noProfile: number;
};

const deviceColors = ["series-0", "series-1", "series-2", "report-unmatched"];

export function CoverageBars({
  rows,
  status,
  onMembers,
}: {
  rows: DepartmentCoverage[];
  status: string;
  onMembers: (id: string) => void;
}) {
  const { t } = useI18n();
  const [relative, setRelative] = useState(false);
  const [selected, setSelected] = useState("");
  const labels = [
    "Computer only",
    "Computer and phone",
    "Phone only",
    "No matching device",
  ].map((k) => t(k));
  const entries = rows
    .filter((r) => r.status === status)
    .map((r) => {
      const counts = [r.desktopOnly, r.both, r.mobileOnly, r.noProfile];
      return { ...r, counts, total: sum(counts) };
    });
  if (!entries.length) return null;
  const max = entries.reduce((n, r) => Math.max(n, r.total), 1);
  const current = entries.find((r) => r.departmentId === selected) ?? entries[0];
  return (
    <details className="panel report-chart coverage-bars" open>
      <summary>
        {t("Department device coverage")}
        <small>
          {t(status === "active" ? "Active" : "Inactive")} ·{" "}
          {t("Once per person, by direct department")}
          {" · "}
          {t("{count} departments", { count: integer(entries.length) })}
        </small>
      </summary>
      <div className="report-head">
        <Key labels={labels} colors={deviceColors} />
        <div className="actions">
          <button aria-pressed={!relative} onClick={() => setRelative(false)}>
            {t("People")}
          </button>
          <button aria-pressed={relative} onClick={() => setRelative(true)}>
            {t("Share")}
          </button>
        </div>
      </div>
      <div className="report-row report-axis">
        <span>{t("Department")}</span>
        <span>{t(relative ? "Share" : "People")}</span>
        <span>{t("Total")}</span>
        <span>{t("Both")}</span>
      </div>
      <div className="report-scroll">
        {entries.map((r) => {
          const title = [
            r.name,
            ...labels.map((l, i) => l + " " + integer(r.counts[i])),
          ].join(" · ");
          return (
            <button
              className="report-row"
              key={r.departmentId}
              title={title}
              aria-label={title}
              aria-pressed={current === r}
              onClick={() => setSelected(r.departmentId)}
            >
              <span>{r.name}</span>
              <Segments
                counts={r.counts}
                colors={deviceColors}
                scale={relative ? r.total : max}
              />
              <b>{integer(r.total)}</b>
              <span>{percent(r.both, r.total)}</span>
            </button>
          );
        })}
      </div>
      <div className="visual-readout" aria-live="polite">
        <strong>{current.name}</strong>
        <Key labels={labels} colors={deviceColors} counts={current.counts} />
        <button className="link-button" onClick={() => onMembers(current.departmentId)}>
          {t("View members")}
        </button>
      </div>
    </details>
  );
}

type ToolRow = {
  key: string;
  name: string;
  ok: number;
  fail: number;
  latency: number[];
};

const toolColors = ["series-0", "report-failed"];
const latencyColors = ["series-0", "series-1", "series-3", "report-failed"];
export const latencyKeys = ["<1s", "1-5s", "5-30s", ">30s"];

export function ToolBars({ rows }: { rows: ToolRow[] }) {
  const { t } = useI18n();
  const [selected, setSelected] = useState("");
  const tools = rows
    .map((r) => ({ ...r, calls: r.ok + r.fail }))
    .sort((a, b) => b.calls - a.calls);
  const max = tools[0].calls;
  const current =
    tools.find((r) => r.key === selected) ??
    tools.find((r) => sum(r.latency)) ??
    tools[0];
  const samples = sum(current.latency);
  const labels = [t("Succeeded"), t("Failed")];
  return (
    <div className="report-chart tool-bars">
      <div className="report-head">
        <h3>{t("Calls and failure rate")}</h3>
        <Key labels={labels} colors={toolColors} />
      </div>
      <div className="report-row report-axis">
        <span>{t("Tool")}</span>
        <span>{t("Tool calls")}</span>
        <span>{t("Total")}</span>
        <span>{t("Failure rate")}</span>
      </div>
      {tools.map((r) => (
        <button
          key={r.key}
          className="report-row"
          aria-pressed={current === r}
          onClick={() => setSelected(r.key)}
          aria-label={[
            r.name,
            labels[0] + " " + integer(r.ok),
            labels[1] + " " + integer(r.fail),
            t("Failure rate") + " " + percent(r.fail, r.calls),
          ].join(" · ")}
        >
          <span>{r.name}</span>
          <Segments counts={[r.ok, r.fail]} colors={toolColors} scale={max} />
          <b>{integer(r.calls)}</b>
          <span className={r.fail ? "danger" : ""}>{percent(r.fail, r.calls)}</span>
        </button>
      ))}
      <div className="visual-readout" aria-live="polite">
        <strong>
          {current.name} · {t("Latency")}
        </strong>
        <span>
          {labels[0]} <b>{integer(current.ok)}</b> · {labels[1]}{" "}
          <b>{integer(current.fail)}</b>
        </span>
        {samples ? (
          <>
            {samples !== current.calls && (
              <span>{t("{count} latency samples", { count: integer(samples) })}</span>
            )}
            <Segments counts={current.latency} colors={latencyColors} scale={samples} />
            <Key
              labels={latencyKeys.map((k) => t(k))}
              colors={latencyColors}
              counts={current.latency}
            />
          </>
        ) : (
          <span>{t("No latency samples")}</span>
        )}
      </div>
    </div>
  );
}
