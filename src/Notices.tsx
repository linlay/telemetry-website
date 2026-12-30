import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { request } from "./api";
import { EmptyState, IconButton, ManagementDialog, QueryFeedback, StatusPill } from "./components";
import { useI18n } from "./i18n";
import { readTarget, TargetFields, type Rule } from "./Rollout";
import { Refresh, systems, useReport } from "./Telemetry";
import type { Project } from "./types";

type Draft = {
  title: string; body: string; startsAt: number; endsAt: number;
  scope: "all" | "targeted"; rule?: Rule;
};
type Notice = Draft & {
  id: number; revision: number; test: boolean; publishedAt: number;
  revokedAt: number; actor: string; shown: number; confirmed: number;
};
const actions = { save: "Save draft", test: "Send test", publish: "Publish", revoke: "Withdraw notice" };
type Operation = { action: keyof typeof actions; item?: Notice; copy?: boolean };

function status(n: Notice, now: number) {
  if (!n.publishedAt) return "Notice draft";
  if (n.revokedAt) return "Withdrawn";
  if (n.endsAt <= now) return "Expired";
  return n.startsAt > now ? "Scheduled" : "In effect";
}

function localTime(ms?: number) {
  if (!ms) return "";
  const date = new Date(ms);
  return new Date(ms - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function audience(rule?: Rule) {
  return rule && [
    rule.percent + "%", rule.os && systems[rule.os], rule.minVersion && "≥ " + rule.minVersion,
    rule.maxVersion && "≤ " + rule.maxVersion, rule.subjects?.length && "SSO × " + rule.subjects.length,
  ].filter(Boolean).join(" · ");
}

export function Notices({ project }: { project: Project }) {
  const { t, locale } = useI18n();
  const [stack, setStack] = useState<number[]>([]);
  const [op, setOp] = useState<Operation>();
  const q = useReport<{ items: Notice[]; more: boolean }>(
    "notices" + (stack.length ? "?before=" + stack[stack.length - 1] : ""), project.id,
  );
  const items = q.data?.items;
  const now = Date.now();
  const time = (ms: number) => ms ? new Date(ms).toLocaleString(locale) : t("Immediately");
  const submit = useMutation({
    mutationFn: (payload: object) => request("/admin/notices", "POST", payload, project.id),
    onSuccess: async () => {
      if (stack.length) setStack([]);
      else await q.refetch();
      setOp(undefined);
    },
  });
  function open(value: Operation) {
    submit.reset();
    setOp(value);
  }
  return (
    <section className="panel list-panel">
      <header>
        <h3>{project.name} {!project.enabled && <StatusPill label="Paused" />}</h3>
        <div className="actions">
          <Refresh busy={q.isFetching} refresh={q.refetch} />
          <button className="primary" onClick={() => open({ action: "save" })}>
            <Plus size={16} />{t("New notice")}
          </button>
        </div>
      </header>
      <QueryFeedback query={q} />
      {items && (items.length ? (
        <div className="table-wrap">
          <table>
            <thead><tr>
              {["Notice title", "Audience", "Time", "Status", "Publisher", "Shown / confirmed", "Actions"]
                .map((s) => <th key={s}>{t(s)}</th>)}
            </tr></thead>
            <tbody>{items.map((item) => (
              <tr key={item.id}>
                <td className="wrap">{item.test && <StatusPill label="Test notice" />} {item.title}</td>
                <td>{audience(item.rule) || t("All installations")}</td>
                <td>{time(item.startsAt)}<br />{time(item.endsAt)}</td>
                <td><StatusPill label={status(item, now)} /></td>
                <td>{item.actor || "—"}</td>
                <td>{item.shown} / {item.confirmed}</td>
                <td><div className="actions">
                  {!item.publishedAt && <>
                    <button onClick={() => open({ action: "save", item })}>{t("Edit")}</button>
                    <button onClick={() => open({ action: "test", item })}>{t(actions.test)}</button>
                    <button onClick={() => open({ action: "publish", item })}>{t(actions.publish)}</button>
                  </>}
                  {!!item.publishedAt && !item.revokedAt && item.endsAt > now &&
                    <button onClick={() => open({ action: "revoke", item })}>{t(actions.revoke)}</button>}
                  <button onClick={() => open({ action: "save", item, copy: true })}>{t("Copy")}</button>
                </div></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : <EmptyState title="No notices yet" />)}
      {!!items?.length && <footer className="pagination">
        <IconButton label={t("Previous")} disabled={!stack.length} onClick={() => setStack(stack.slice(0, -1))}>
          <ChevronLeft size={16} />
        </IconButton>
        {stack.length + 1}
        <IconButton label={t("Next")} disabled={!q.data?.more} onClick={() => setStack([...stack, items[items.length - 1].id])}>
          <ChevronRight size={16} />
        </IconButton>
      </footer>}
      {op && <ManagementDialog title={actions[op.action]} busy={submit.isPending} onClose={() => setOp(undefined)}>
        <NoticeForm op={op} busy={submit.isPending} error={submit.error?.message} send={submit.mutate} />
      </ManagementDialog>}
    </section>
  );
}

function NoticeForm({ op, busy, error, send }: {
  op: Operation; busy: boolean; error?: string; send: (payload: object) => void;
}) {
  const { t, locale } = useI18n();
  const { item, action, copy } = op;
  const [scope, setScope] = useState(item?.scope ?? "targeted");
  const [title, setTitle] = useState(item?.title ?? "");
  const [body, setBody] = useState(item?.body ?? "");
  const [invalid, setInvalid] = useState("");
  const editing = action === "save";
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const get = (k: string) => String(form.get(k) ?? "").trim();
    const ref = !copy && item ? { id: item.id, revision: item.revision } : {};
    if (!editing) {
      send({ ...ref, action, ...(action === "test" && { subject: get("subject") }),
        ...(form.has("confirmAll") && { confirmAll: true }) });
      return;
    }
    const rule = scope === "targeted" ? readTarget(form) : undefined;
    if (rule && (!rule.percent || (rule.percent === 100 && !rule.os && !rule.minVersion &&
        !rule.maxVersion && !rule.subjects?.length))) return setInvalid("Choose a real audience restriction");
    const startsAt = get("start") ? Date.parse(get("start")) : 0;
    const endsAt = Date.parse(get("end"));
    if (!title.trim() || !body.trim() || [...title].length > 120 || [...body].length > 4000 ||
        endsAt <= Math.max(Date.now(), startsAt)) return setInvalid("Check text lengths and end time");
    const draft: Draft = { title, body, startsAt, endsAt, scope, rule };
    const payload = { action, ...ref, draft };
    if (new TextEncoder().encode(JSON.stringify(payload)).length > 32768)
      return setInvalid("Notice exceeds 32 KiB");
    setInvalid("");
    send(payload);
  }
  return (
    <form className="rollout-form" onSubmit={submit}>
      <fieldset disabled={busy}>
        {editing && <>
          <label>{t("Notice title")} · {[...title].length}/120
            <input name="title" required value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label>{t("Notice text")} · {[...body].length}/4000
            <textarea name="body" rows={4} required value={body} onChange={(e) => setBody(e.target.value)} />
          </label>
          <small>{Intl.DateTimeFormat().resolvedOptions().timeZone}</small>
          <div className="rollout-fields">
            <label>{t("Start · blank for immediate")}
              <input type="datetime-local" name="start" defaultValue={localTime(item?.startsAt)} />
            </label>
            <label>{t("End time")}
              <input type="datetime-local" name="end" required defaultValue={localTime(item?.endsAt)} />
            </label>
          </div>
          <label>{t("Audience")}
            <select name="scope" value={scope} onChange={(e) => setScope(e.target.value === "all" ? "all" : "targeted")}>
              <option value="targeted">{t("Match all conditions")}</option>
              <option value="all">{t("All installations")}</option>
            </select>
          </label>
          {scope === "targeted" && <TargetFields rule={item?.rule ?? { percent: 100 }} />}
        </>}
        <div className="release-block notice-preview">
          <small>{t(action === "test" ? "Test notice" : "Local preview")}</small>
          <strong>{title}</strong><div>{body}</div>
        </div>
        {action === "test" && <>
          <label>{t("One verified SSO subject")}<input required name="subject" pattern=".*\S.*" /></label>
          <small>{t("Only this account. Launch or sign in within 15 minutes. Other filters are ignored.")}</small>
        </>}
        {action === "publish" && item && <>
          <strong>{audience(item.rule) || t("All installations")}</strong>
          {item.rule?.subjects?.join(", ")}
          <small>{item.startsAt ? new Date(item.startsAt).toLocaleString(locale) : t("Immediately")}
            {" → "}{new Date(item.endsAt).toLocaleString(locale)}</small>
          {item.scope === "all" && <label className="check">
            <input required name="confirmAll" type="checkbox" />{t("Confirm publication to all installations")}
          </label>}
          <small>{t("Delivery waits for the next eligible event and may miss the deadline.")}</small>
        </>}
        {action === "revoke" && <small>{t("Withdrawal stops future delivery only.")}</small>}
        {(invalid || error) && <div role="alert">{t(invalid || error || "")}</div>}
        <button className="primary" type="submit">{t(actions[action])}</button>
      </fieldset>
    </form>
  );
}
