import { useEffect, useRef, useState } from "react";
import { integer } from "./components";
import { useI18n } from "./i18n";
import type { Day } from "./types";

type DailyCount = Pick<Day, "day" | "total" | "fatal">;

export function DailyHeatmap({
  series,
  breakdown,
}: {
  series: DailyCount[];
  breakdown?: Map<string, Day>;
}) {
  const { t, locale } = useI18n();
  const [chosen, setChosen] = useState("");
  const viewport = useRef<HTMLDivElement>(null);
  const single = series.length === 7;
  const offset = single ? 0 : (new Date(series[0].day).getUTCDay() + 6) % 7;
  const weeks = Math.ceil((series.length + offset) / 7);
  const max = Math.max(...series.map((d) => d.total), 1);
  const current =
    series.find((d) => d.day === chosen) ??
    series.reduce((best, day) => (day.total >= best.total ? day : best));
  const totals = breakdown?.get(current.day);
  const weekday = new Intl.DateTimeFormat(locale, {
    weekday: "short",
    timeZone: "UTC",
  });

  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const button = el.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (button) el.scrollLeft = button.offsetLeft - el.clientWidth / 2;
  }, [series.length]);

  const cell = (d: DailyCount, i: number) => {
    const strength = d.total ? Math.ceil(4 * Math.sqrt(d.total / max)) : 0;
    const label = [
      d.day,
      t("Error events") + " " + integer(d.total),
      t("Fatal events") + " " + integer(d.fatal),
    ].join(" · ");
    return (
      <button
        key={d.day}
        className={"event-day shade-" + strength}
        style={
          single
            ? undefined
            : {
                gridColumn: Math.floor((offset + i) / 7) + 2,
                gridRow: ((offset + i) % 7) + 2,
              }
        }
        aria-pressed={current.day === d.day}
        title={label}
        aria-label={label}
        onClick={() => setChosen(d.day)}
      >
        {single && <span>{d.day.slice(5)}</span>}
        <span>{integer(d.total)}</span>
        {d.fatal > 0 && <i className="fatal-dot" aria-hidden="true" />}
      </button>
    );
  };
  return (
    <section className="event-map" aria-label={t("Daily error heatmap")}>
      <div className="heat-legend">
        <span>0</span>
        {[0, 1, 2, 3, 4].map((n) => (
          <i key={n} className={"shade-" + n} />
        ))}
        <span>
          {t("Error events")} {integer(max)}
        </span>
        <i className="fatal-dot" />
        <span>{t("Contains fatal events")}</span>
      </div>
      <div ref={viewport} className="week-viewport">
        <div
          className={"event-grid" + (single ? " one-week" : "")}
          style={{
            minWidth: single ? 7 * 53 - 5 : 38 + weeks * 47,
            gridTemplateColumns: single
              ? "repeat(7,1fr)"
              : "38px repeat(" + weeks + ",minmax(0,1fr))",
          }}
        >
          {!single && (
            <small className="weekday" style={{ gridColumn: 1, gridRow: 1 }}>
              UTC
            </small>
          )}
          {!single &&
            Array.from({ length: weeks }, (_, i) => {
              const date = series[Math.max(0, i * 7 - offset)].day;
              return (
                <small key={date} style={{ gridColumn: i + 2, gridRow: 1 }}>
                  {date.slice(5)}
                </small>
              );
            })}
          {!single &&
            Array.from({ length: 7 }, (_, i) => (
              <small
                key={i}
                className="weekday"
                style={{ gridRow: i + 2, gridColumn: 1 }}
              >
                {weekday.format(
                  new Date(series[0].day).getTime() + (i - offset) * 86400000,
                )}
              </small>
            ))}
          {series.map(cell)}
        </div>
      </div>
      <div className="visual-readout" aria-live="polite">
        <strong>{current.day}</strong>
        <span>
          {t("Error events")} <b>{integer(current.total)}</b>
        </span>
        {breakdown && (
          <>
            <span>
              {t("Authenticated")} <b>{integer(totals?.authenticated ?? 0)}</b>
            </span>
            <span>
              {t("Anonymous")}{" "}
              <b>{integer(current.total - (totals?.authenticated ?? 0))}</b>
            </span>
          </>
        )}
        <span className={current.fatal > 0 ? "error-text" : ""}>
          {t("Fatal events")} <b>{integer(current.fatal)}</b>
        </span>
      </div>
    </section>
  );
}
