import { useState } from "react";
import { integer } from "./components";
import { useI18n } from "./i18n";

type VersionBin = { key: string; value: string; devices: number };

function totalsByVersion(bins: VersionBin[]) {
  const counts = new Map<string, number>();
  for (const { value, devices } of bins)
    counts.set(value, (counts.get(value) ?? 0) + devices);
  return counts;
}

function versionKeys(counts: Map<string, number>) {
  const named = [...counts.keys()]
    .filter((key) => key && key !== "other")
    .sort((a, b) => counts.get(b)! - counts.get(a)! || b.localeCompare(a));
  return [
    ...named.slice(0, 5),
    ...(named.length > 5 || counts.has("other") ? ["other"] : []),
    ...(counts.has("") ? [""] : []),
  ];
}

function swatch(key: string, i: number) {
  return (
    "version-fill " +
    (!key ? "missing" : key === "other" ? "remaining" : "series-" + i)
  );
}

function useVersionLabel() {
  const { t } = useI18n();
  return (key: string) =>
    key === "other" ? t("Other versions") : key || t("Not reported");
}

export function DeviceBars({
  bins,
  systems,
  osName,
  onSelect,
}: {
  bins: VersionBin[];
  systems: VersionBin[];
  osName: (key: string) => string;
  onSelect: (os: string, version?: string) => void;
}) {
  const { t } = useI18n();
  const label = useVersionLabel();
  const counts = totalsByVersion(bins);
  const keys = versionKeys(counts);
  const max = Math.max(1, ...systems.map((s) => s.devices));

  return (
    <section
      className="device-bars"
      aria-label={t("Installations by OS and Desktop version")}
    >
      <div className="version-key">
        <strong>{t("Desktop version")}</strong>
        {keys.map((key, i) => (
          <span key={key}>
            <i className={swatch(key, i)} />
            {label(key)} <b>{integer(counts.get(key)!)}</b>
          </span>
        ))}
      </div>
      {systems.map(({ key: os, devices }) => {
        const row = totalsByVersion(bins.filter((b) => b.key === os));
        const name = osName(os);
        return (
          <div key={os} className="system-bar">
            <button className="system-name" onClick={() => onSelect(os)}>
              {name}
            </button>
            <div className="version-track">
              {keys.map((key, i) => {
                const n = row.get(key);
                if (!n) return null;
                const text = [
                  name,
                  label(key),
                  integer(n),
                  ((100 * n) / devices).toFixed(1) + "%",
                ].join(" · ");
                const segment = {
                  className: "version-piece " + swatch(key, i),
                  style: { width: (100 * n) / max + "%" },
                  "data-digits": String(n).length,
                  title: text,
                  "aria-label": text,
                };
                // A roll-up is not a version value and must never be sent as a filter.
                return key === "other" ? (
                  <span key={key} {...segment} role="img">
                    <b>{integer(n)}</b>
                  </span>
                ) : (
                  <button
                    key={key}
                    {...segment}
                    onClick={() => onSelect(os, key)}
                  >
                    <b>{integer(n)}</b>
                  </button>
                );
              })}
            </div>
            <strong>{integer(devices)}</strong>
          </div>
        );
      })}
    </section>
  );
}

export function AdoptionBars({ bins }: { bins: VersionBin[] }) {
  const { t } = useI18n();
  const label = useVersionLabel();
  const [chosenDay, setChosenDay] = useState("");
  const [asText, setAsText] = useState(false);
  const [focus, setFocus] = useState("");
  const grouped = new Map<string, VersionBin[]>();
  for (const bin of bins) {
    if (!grouped.has(bin.key)) grouped.set(bin.key, []);
    grouped.get(bin.key)!.push(bin);
  }
  const days = [...grouped.keys()].sort().reverse();
  const keys = versionKeys(totalsByVersion(bins));
  const active = keys.includes(focus) ? focus : keys[0];
  const selected = grouped.has(chosenDay) ? chosenDay : days[0];
  const selectedRows = grouped.get(selected)!;
  const breakdown = (rows: VersionBin[]) =>
    rows.map((b) => label(b.value) + " × " + integer(b.devices)).join(" · ");
  return (
    <>
      <div className="version-key adoption-key">
        {keys.map((key, i) => (
          <button
            key={key}
            aria-pressed={active === key}
            onClick={() => setFocus(key)}
          >
            <i className={swatch(key, i)} />
            {label(key)}
          </button>
        ))}
        <button
          className="adoption-text"
          aria-pressed={asText}
          onClick={() => setAsText(!asText)}
        >
          {t("Versions by count")}
        </button>
      </div>
      {!asText && (
        <div className="visual-readout" aria-live="polite">
          <strong>{selected}</strong>
          <span>{breakdown(selectedRows)}</span>
        </div>
      )}
      <div className="table-wrap">
        <table className="adoption-bars">
          <thead>
            <tr>
              <th>{t("UTC day")}</th>
              <th className="numeric">{t("Installations")}</th>
              <th>{t(asText ? "Versions by count" : "Version mix")}</th>
              <th className="numeric">{label(active)} %</th>
            </tr>
          </thead>
          <tbody>
            {days.map((day) => {
              const rows = grouped.get(day)!;
              const total = rows.reduce((sum, row) => sum + row.devices, 0);
              const row = new Map<string, number>();
              for (const b of rows) {
                const key = keys.includes(b.value) ? b.value : "other";
                row.set(key, (row.get(key) ?? 0) + b.devices);
              }
              return (
                <tr
                  key={day}
                  aria-selected={day === selected}
                  onClick={() => setChosenDay(day)}
                >
                  <td>
                    <button
                      className="link-button"
                      aria-pressed={day === selected}
                    >
                      {day}
                    </button>
                  </td>
                  <td className="numeric">{integer(total)}</td>
                  <td>
                    {asText ? (
                      <span className="wrap">{breakdown(rows)}</span>
                    ) : (
                      <div className="version-track">
                        {keys.map((key, i) => {
                          const n = row.get(key);
                          if (!n) return null;
                          const pct = (100 * n) / total;
                          const text = [
                            day,
                            label(key),
                            integer(n),
                            pct.toFixed(1) + "%",
                          ].join(" · ");
                          return (
                            <button
                              key={key}
                              className={"version-piece " + swatch(key, i)}
                              style={{ width: pct + "%" }}
                              aria-label={text}
                              title={text}
                              onClick={() => setFocus(key)}
                            />
                          );
                        })}
                      </div>
                    )}
                  </td>
                  <td className="numeric">
                    {total
                      ? ((100 * (row.get(active) ?? 0)) / total).toFixed(1) +
                        "%"
                      : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
