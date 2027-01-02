// QC FMS — /qc/fms (REQUIREMENTS §496, 1-Jan-2027).
//
// Kapila Barad (and the super admin) keeps the team — Roshni Senma, Harsh Parmar and Meet Patel to begin with, any
// account added or removed — and gives tasks: once on a date, daily, weekly on a day, monthly, every 6 months or
// yearly, each by a time. Every person on a task sees it under My tasks on its day and presses Done; a day's task not
// Done by its time counts as never done on their score (engine/performance.ts), Done after it as late. The task board
// lists every day's task with filters — dates, person, how often, what became of it. The rules are engine/qcFms.ts;
// the server lets nobody but Kapila and the super admin change the team or the tasks (backend/storageRoutes.ts).
import { useEffect, useMemo, useState } from "react";
import { FiCheck, FiPlus, FiRotateCcw, FiSlash, FiTrash2, FiUserMinus, FiUserPlus } from "react-icons/fi";
import { usersApi, type DirectoryPerson } from "../api/client";
import { qcFmsRepository } from "../data/repositories/qcFmsRepository";
import { masterRepository } from "../data/repositories/masterRepository";
import { isTestAccount } from "../engine/masterDataAccess";
import { closedDays } from "../engine/performance";
import {
  FMS_DEFAULT_MEMBER_NAMES,
  FMS_FREQUENCIES,
  WEEKDAYS,
  doneId,
  isMember,
  managesFms,
  scheduleText,
  taskDaysFor,
  type FmsFrequency,
  type FmsTask,
  type QcFms,
  type TaskDay,
} from "../engine/qcFms";
import { applyQaTaskList } from "../engine/qcFmsTaskList";
import { useAppStore } from "../store/AppStore";
import { useAuth } from "../store/AuthContext";
import { addDays, formatDisplayDate, toISODate, todayISO } from "../utils/date";

const nameWords = (s: string) => s.trim().toLowerCase().split(/\s+/).filter(Boolean);

/** The account a wanted name is: every word of the name in the account's name. */
function accountNamed(people: DirectoryPerson[], wanted: string): DirectoryPerson | undefined {
  const w = nameWords(wanted);
  return people.find((p) => {
    const have = nameWords(p.name);
    return w.every((x) => have.includes(x));
  });
}

type Status = "on-time" | "late" | "not-done" | "due" | "upcoming";

function statusOf(d: TaskDay, today: string): Status {
  switch (d.judgement.outcome) {
    case "onTime":
      return "on-time";
    case "late":
      return "late";
    case "overdue":
      return "not-done";
    default:
      return d.date <= today ? "due" : "upcoming";
  }
}

const STATUS_LABEL: Record<Status, string> = { "on-time": "Done on time", late: "Done late", "not-done": "Not done", due: "Due today", upcoming: "Upcoming" };
const STATUS_BADGE: Record<Status, string> = { "on-time": "badge-Verified", late: "badge-Submitted", "not-done": "badge-Overdue", due: "badge-Due", upcoming: "badge-Scheduled" };

function StatusTag({ s }: { s: Status }) {
  return (
    <span className={`badge ${STATUS_BADGE[s]}`} data-status={s}>
      {STATUS_LABEL[s]}
    </span>
  );
}

const atText = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${formatDisplayDate(toISODate(d))} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** The item, the way to store it, and now (ticking each minute, so a time passing shows). */
export function useQcFms() {
  const { version, bump } = useAppStore();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const fms = useMemo(() => qcFmsRepository.get(), [version]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(id);
  }, []);
  const save = (next: QcFms) => {
    qcFmsRepository.save(next);
    bump();
  };
  return { fms, save, now };
}

/**
 * THE QA TASK LIST, SET BY ITSELF (§498, engine/qcFmsTaskList.ts): while Kapila Barad or the super admin has DCRS open,
 * the PDF's people found among the accounts get their lists — once each; somebody whose account comes later (Arunkumar
 * Shrimali) gets theirs then. Draws nothing. Not in demo mode.
 */
export function QaTaskListLoader() {
  const { user } = useAuth();
  const { mode } = useAppStore();
  const { fms, save } = useQcFms();
  const manager = mode !== "demo" && managesFms(user, isTestAccount);
  const [people, setPeople] = useState<DirectoryPerson[] | null>(null);
  useEffect(() => {
    if (!manager) return;
    let alive = true;
    usersApi
      .directory()
      .then((res) => {
        if (alive) setPeople(Array.isArray(res?.people) ? res.people : []);
      })
      .catch(() => {
        if (alive) setPeople([]);
      });
    return () => {
      alive = false;
    };
  }, [manager]);
  useEffect(() => {
    if (!manager || !people || people.length === 0) return;
    const r = applyQaTaskList(fms, people, new Date(), user?.email ?? user?.name ?? "");
    if (r.changed) save(r.next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manager, people, fms]);
  return null;
}

/** The signed-in person's Done on a day's task, pressed or taken back. */
export function setDone(fms: QcFms, day: TaskDay, person: string, done: boolean): QcFms {
  const id = doneId(day.task.id, day.date, person);
  const rest = fms.done.filter((d) => d.id !== id);
  return { ...fms, done: done ? [...rest, { id, taskId: day.task.id, date: day.date, person, at: new Date().toISOString() }] : rest };
}

function MyTasks({ fms, me, now, onSave }: { fms: QcFms; me: string; now: number; onSave: (next: QcFms) => void }) {
  const today = todayISO();
  const [view, setView] = useState<"open" | "upcoming" | "done">("open");
  const isClosed = useMemo(() => closedDays(masterRepository.get()), []);
  const all = useMemo(() => taskDaysFor(fms, addDays(today, -60), addDays(today, 14), now, isClosed, me), [fms, today, now, isClosed, me]);
  const open = all.filter((d) => (d.judgement.outcome === "overdue" || d.judgement.outcome === "pending") && d.date <= today);
  const upcoming = all.filter((d) => d.judgement.outcome === "pending" && d.date > today);
  const done = all.filter((d) => d.judgement.done).reverse();
  const rows = view === "open" ? open : view === "upcoming" ? upcoming : done;
  return (
    <div className="card mb-6" data-section="fms-my-tasks">
      <div className="card-header">
        <h3 className="text-lg">My tasks</h3>
        <div className="flex gap-2 wrap">
          <button type="button" className={`btn btn-sm ${view === "open" ? "btn-primary" : "btn-secondary"}`} onClick={() => setView("open")} data-action="fms-view-open">
            To do now ({open.length})
          </button>
          <button type="button" className={`btn btn-sm ${view === "upcoming" ? "btn-primary" : "btn-secondary"}`} onClick={() => setView("upcoming")} data-action="fms-view-upcoming">
            Coming up ({upcoming.length})
          </button>
          <button type="button" className={`btn btn-sm ${view === "done" ? "btn-primary" : "btn-secondary"}`} onClick={() => setView("done")} data-action="fms-view-done">
            Done ({done.length})
          </button>
        </div>
      </div>
      <div className="card-pad" style={{ paddingTop: 0 }}>
        {rows.length === 0 ? (
          <p className="text-sm text-muted">{view === "open" ? "Nothing to do right now." : view === "upcoming" ? "Nothing in the next two weeks." : "Nothing done yet."}</p>
        ) : (
          <ul className="fms-list">
            {rows.map((d) => {
              const s = statusOf(d, today);
              return (
                <li key={`${d.task.id}|${d.date}`} className="fms-row" data-task={d.task.id} data-date={d.date} data-status={s}>
                  <div className="fms-main">
                    <strong>{d.task.title}</strong>
                    {d.task.details && <span className="text-sm text-muted">{d.task.details}</span>}
                    <span className="text-sm notranslate" translate="no">
                      {formatDisplayDate(d.date)} by {d.task.time}
                      {d.judgement.done && <> · done {atText(d.judgement.done.at)}</>}
                    </span>
                  </div>
                  <StatusTag s={s} />
                  {!d.judgement.done && d.date <= today && (
                    <button type="button" className="btn btn-primary btn-sm" data-action="fms-done" onClick={() => onSave(setDone(fms, d, me, true))}>
                      <FiCheck size={13} /> Done
                    </button>
                  )}
                  {d.judgement.done && d.date === today && (
                    <button type="button" className="btn btn-secondary btn-sm" data-action="fms-undo" title="Take back Done" onClick={() => onSave(setDone(fms, d, me, false))}>
                      <FiRotateCcw size={13} /> Undo
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-xs text-faint mt-2">A task not marked Done by its time counts as not done on your score; Done after the time counts as late.</p>
      </div>
    </div>
  );
}

function Team({ fms, onSave, people }: { fms: QcFms; onSave: (next: QcFms) => void; people: DirectoryPerson[] | null }) {
  const [pick, setPick] = useState("");
  const staff = (people ?? []).filter((p) => p.role !== "admin" && p.email).sort((a, b) => a.name.localeCompare(b.name));
  const addable = staff.filter((p) => !fms.members.some((m) => isMember(m, p)));
  const add = (p: DirectoryPerson) => onSave({ ...fms, members: [...fms.members, { id: String(p.email).trim().toLowerCase(), name: p.name }] });
  const remove = (id: string, name: string) => {
    const given = fms.tasks.filter((t) => t.assignees.includes(id) && !t.stoppedOn).length;
    if (!window.confirm(`Remove ${name} from the QC FMS?${given ? ` They are taken off ${given} task${given === 1 ? "" : "s"}; what they already did or missed stays on their score.` : ""}`)) return;
    onSave({
      ...fms,
      members: fms.members.filter((m) => m.id !== id),
      tasks: fms.tasks.map((t) => (t.assignees.includes(id) && !t.stoppedOn ? { ...t, assignees: t.assignees.filter((a) => a !== id) } : t)),
    });
  };
  const suggested = FMS_DEFAULT_MEMBER_NAMES.map((n) => ({ n, account: accountNamed(staff, n) })).filter((s) => !s.account || !fms.members.some((m) => isMember(m, s.account!)));
  return (
    <div className="card mb-6" data-section="fms-team">
      <div className="card-header">
        <h3 className="text-lg">Team</h3>
        <span className="text-sm text-muted">{fms.members.length} people</span>
      </div>
      <div className="card-pad" style={{ paddingTop: 0 }}>
        {fms.members.length === 0 ? (
          <p className="text-sm text-muted">Nobody yet. Add the people who will get tasks.</p>
        ) : (
          <ul className="fms-chips">
            {fms.members.map((m) => (
              <li key={m.id} className="fms-chip" data-member={m.id}>
                <span className="notranslate" translate="no">
                  {m.name}
                </span>
                <button type="button" className="btn btn-ghost btn-icon" aria-label={`Remove ${m.name}`} title="Remove from the team" data-action="fms-remove-member" onClick={() => remove(m.id, m.name)}>
                  <FiUserMinus size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {people === null ? (
          <p className="text-sm text-muted mt-2">Reading the accounts…</p>
        ) : (
          <>
            {suggested.length > 0 && (
              <div className="fms-suggest mt-3" data-section="fms-suggested">
                {suggested.map(({ n, account }) =>
                  account ? (
                    <button key={n} type="button" className="btn btn-secondary btn-sm" data-action="fms-add-suggested" onClick={() => add(account)}>
                      <FiUserPlus size={13} /> Add {account.name}
                    </button>
                  ) : (
                    <span key={n} className="text-xs text-warning">
                      No account named {n} yet — add them on Users &amp; Access first.
                    </span>
                  )
                )}
              </div>
            )}
            <div className="flex gap-2 wrap items-center mt-3">
              <select className="input input-sm" style={{ minWidth: 240 }} value={pick} onChange={(e) => setPick(e.target.value)} data-field="fms-add-person" aria-label="Person to add">
                <option value="">Add a person…</option>
                {addable.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={!pick}
                data-action="fms-add-member"
                onClick={() => {
                  const p = addable.find((x) => x.id === pick);
                  if (p) add(p);
                  setPick("");
                }}
              >
                <FiUserPlus size={13} /> Add
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function GiveTask({ fms, onSave, by }: { fms: QcFms; onSave: (next: QcFms) => void; by: string }) {
  const today = todayISO();
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [who, setWho] = useState<string[]>([]);
  const [frequency, setFrequency] = useState<FmsFrequency>("once");
  const [date, setDate] = useState(today);
  const [weekday, setWeekday] = useState(new Date().getDay());
  const [time, setTime] = useState("18:00");
  const [said, setSaid] = useState<string | null>(null);
  const everyone = fms.members.length > 0 && who.length === fms.members.length;
  const ready = !!title.trim() && who.length > 0 && /^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{2}:\d{2}$/.test(time);
  const give = () => {
    if (!ready) return;
    const task: FmsTask = {
      id: `fms-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      title: title.trim(),
      details: details.trim() || undefined,
      assignees: who,
      frequency,
      startDate: date,
      time,
      weekday: frequency === "weekly" ? weekday : undefined,
      createdAt: new Date().toISOString(),
      createdBy: by,
    };
    onSave({ ...fms, tasks: [...fms.tasks, task] });
    setSaid(`Given: "${task.title}" to ${who.length} ${who.length === 1 ? "person" : "people"}.`);
    setTitle("");
    setDetails("");
  };
  return (
    <div className="card mb-6" data-section="fms-give">
      <div className="card-header">
        <h3 className="text-lg">Give a task</h3>
      </div>
      <div className="card-pad fms-form" style={{ paddingTop: 0 }}>
        <label className="fms-field">
          <span>Task</span>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What has to be done" data-field="fms-title" />
        </label>
        <label className="fms-field">
          <span>Details (optional)</span>
          <input className="input" value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Where, how, what to check" data-field="fms-details" />
        </label>
        <div className="fms-field">
          <span>Give to</span>
          {fms.members.length === 0 ? (
            <span className="text-sm text-muted">Add people to the team first.</span>
          ) : (
            <div className="fms-who">
              <label className="fms-check">
                <input type="checkbox" checked={everyone} onChange={(e) => setWho(e.target.checked ? fms.members.map((m) => m.id) : [])} data-field="fms-everyone" /> Everyone
              </label>
              {fms.members.map((m) => (
                <label key={m.id} className="fms-check">
                  <input
                    type="checkbox"
                    checked={who.includes(m.id)}
                    onChange={(e) => setWho(e.target.checked ? [...who, m.id] : who.filter((x) => x !== m.id))}
                    data-field="fms-assignee"
                    data-member={m.id}
                  />{" "}
                  <span className="notranslate" translate="no">
                    {m.name}
                  </span>
                </label>
              ))}
            </div>
          )}
        </div>
        <div className="fms-grid">
          <label className="fms-field">
            <span>How often</span>
            <select className="input" value={frequency} onChange={(e) => setFrequency(e.target.value as FmsFrequency)} data-field="fms-frequency">
              {FMS_FREQUENCIES.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
          <label className="fms-field">
            <span>{frequency === "once" ? "Date" : "Starting from"}</span>
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} data-field="fms-date" />
          </label>
          {frequency === "weekly" && (
            <label className="fms-field">
              <span>Day</span>
              <select className="input" value={weekday} onChange={(e) => setWeekday(Number(e.target.value))} data-field="fms-weekday">
                {WEEKDAYS.map((d, i) => (
                  <option key={d} value={i}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="fms-field">
            <span>Done by (time)</span>
            <input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} data-field="fms-time" />
          </label>
        </div>
        <p className="text-xs text-muted">
          {frequency === "monthly" || frequency === "six-monthly" || frequency === "yearly"
            ? "It falls on the same day of the month as the date chosen (the last day in a shorter month)."
            : frequency === "daily"
              ? "Every day the plant is open, from the date chosen."
              : frequency === "weekly"
                ? "On the day chosen each week, from the date chosen."
                : "On the date chosen."}
        </p>
        <div className="flex gap-3 items-center wrap">
          <button type="button" className="btn btn-primary" disabled={!ready} onClick={give} data-action="fms-give">
            <FiPlus size={14} /> Give task
          </button>
          {said && (
            <span className="text-sm text-success" data-field="fms-given">
              {said}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function TasksGiven({ fms, onSave }: { fms: QcFms; onSave: (next: QcFms) => void }) {
  const today = todayISO();
  const [freq, setFreq] = useState<"" | FmsFrequency>("");
  const [person, setPerson] = useState("");
  const [showStopped, setShowStopped] = useState(false);
  const nameOf = (id: string) => fms.members.find((m) => m.id === id)?.name ?? id;
  const rows = fms.tasks
    .filter((t) => (!freq || t.frequency === freq) && (!person || t.assignees.includes(person)) && (showStopped || !t.stoppedOn || t.stoppedOn > today))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const stop = (t: FmsTask) => {
    if (!window.confirm(`Stop "${t.title}" from tomorrow? Days already past stay on the score.`)) return;
    onSave({ ...fms, tasks: fms.tasks.map((x) => (x.id === t.id ? { ...x, stoppedOn: addDays(today, 1) } : x)) });
  };
  const remove = (t: FmsTask) => {
    if (!window.confirm(`Delete "${t.title}" completely? It comes off everybody's score, past days too. This cannot be undone.`)) return;
    onSave({ ...fms, tasks: fms.tasks.filter((x) => x.id !== t.id), done: fms.done.filter((d) => d.taskId !== t.id) });
  };
  return (
    <div className="card mb-6" data-section="fms-tasks">
      <div className="card-header">
        <h3 className="text-lg">Tasks given</h3>
        <div className="flex gap-2 wrap items-center">
          <select className="input input-sm" value={freq} onChange={(e) => setFreq(e.target.value as "" | FmsFrequency)} data-field="fms-tasks-frequency" aria-label="How often">
            <option value="">Every frequency</option>
            {FMS_FREQUENCIES.map((f) => (
              <option key={f.key} value={f.key}>
                {f.label}
              </option>
            ))}
          </select>
          <select className="input input-sm" value={person} onChange={(e) => setPerson(e.target.value)} data-field="fms-tasks-person" aria-label="Person">
            <option value="">Everybody</option>
            {fms.members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <label className="text-sm">
            <input type="checkbox" checked={showStopped} onChange={(e) => setShowStopped(e.target.checked)} /> Stopped too
          </label>
        </div>
      </div>
      <div className="card-pad" style={{ paddingTop: 0 }}>
        {rows.length === 0 ? (
          <p className="text-sm text-muted">No task yet.</p>
        ) : (
          <ul className="fms-list">
            {rows.map((t) => (
              <li key={t.id} className="fms-row" data-task={t.id}>
                <div className="fms-main">
                  <strong>{t.title}</strong>
                  {t.details && <span className="text-sm text-muted">{t.details}</span>}
                  <span className="text-sm notranslate" translate="no">
                    {scheduleText(t, formatDisplayDate)}
                    {t.stoppedOn && ` · stopped from ${formatDisplayDate(t.stoppedOn)}`}
                  </span>
                  <span className="text-sm">
                    To:{" "}
                    <span className="notranslate" translate="no">
                      {t.assignees.map(nameOf).join(", ") || "nobody"}
                    </span>
                  </span>
                </div>
                {!t.stoppedOn && t.frequency !== "once" && (
                  <button type="button" className="btn btn-secondary btn-sm" data-action="fms-stop" onClick={() => stop(t)} title="No more days from tomorrow">
                    <FiSlash size={13} /> Stop
                  </button>
                )}
                <button type="button" className="btn btn-secondary btn-sm" data-action="fms-delete" onClick={() => remove(t)}>
                  <FiTrash2 size={13} /> Delete
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Board({ fms, now, only }: { fms: QcFms; now: number; only?: string }) {
  const today = todayISO();
  const [from, setFrom] = useState(`${today.slice(0, 8)}01`);
  const [to, setTo] = useState(addDays(today, 7));
  const [person, setPerson] = useState("");
  const [freq, setFreq] = useState<"" | FmsFrequency>("");
  const [status, setStatus] = useState<"" | Status>("");
  const isClosed = useMemo(() => closedDays(masterRepository.get()), []);
  const days = useMemo(() => (from && to && from <= to ? taskDaysFor(fms, from, to, now, isClosed, only ?? (person || undefined)) : []), [fms, from, to, now, isClosed, person, only]);
  const rows = days.filter((d) => (!freq || d.task.frequency === freq) && (!status || statusOf(d, today) === status));
  const counts = { done: 0, late: 0, missed: 0 };
  for (const d of rows) {
    if (d.judgement.outcome === "onTime") counts.done += 1;
    else if (d.judgement.outcome === "late") counts.late += 1;
    else if (d.judgement.outcome === "overdue") counts.missed += 1;
  }
  return (
    <div className="card mb-6" data-section="fms-board">
      <div className="card-header">
        <h3 className="text-lg">Task board</h3>
        <span className="text-sm text-muted" data-field="fms-board-counts">
          {counts.done} on time · {counts.late} late · <span className={counts.missed ? "text-danger" : ""}>{counts.missed} not done</span>
        </span>
      </div>
      <div className="card-pad" style={{ paddingTop: 0 }}>
        <div className="flex gap-2 wrap items-end mb-3">
          <label className="fms-field">
            <span>From</span>
            <input className="input input-sm" type="date" value={from} onChange={(e) => setFrom(e.target.value)} data-field="fms-board-from" />
          </label>
          <label className="fms-field">
            <span>To</span>
            <input className="input input-sm" type="date" value={to} onChange={(e) => setTo(e.target.value)} data-field="fms-board-to" />
          </label>
          {!only && (
            <label className="fms-field">
              <span>Person</span>
              <select className="input input-sm" value={person} onChange={(e) => setPerson(e.target.value)} data-field="fms-board-person">
                <option value="">Everybody</option>
                {fms.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="fms-field">
            <span>How often</span>
            <select className="input input-sm" value={freq} onChange={(e) => setFreq(e.target.value as "" | FmsFrequency)} data-field="fms-board-frequency">
              <option value="">Every frequency</option>
              {FMS_FREQUENCIES.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
          <label className="fms-field">
            <span>Status</span>
            <select className="input input-sm" value={status} onChange={(e) => setStatus(e.target.value as "" | Status)} data-field="fms-board-status">
              <option value="">Any</option>
              {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="doc-table" style={{ border: "none", overflowX: "auto" }}>
          <table className="compact" data-table="fms-board">
            <thead>
              <tr>
                <th>Date</th>
                <th>Day</th>
                <th>By</th>
                <th>Task</th>
                {!only && <th>Person</th>}
                <th>Status</th>
                <th>Done at</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="text-muted text-center" style={{ padding: 16 }}>
                    No task on these days.
                  </td>
                </tr>
              )}
              {rows.map((d) => (
                <tr key={`${d.task.id}|${d.date}|${d.person.id}`} data-status={statusOf(d, today)}>
                  <td className="notranslate" translate="no">
                    {formatDisplayDate(d.date)}
                  </td>
                  <td>{WEEKDAYS[new Date(d.deadline).getDay()].slice(0, 3)}</td>
                  <td className="notranslate" translate="no">
                    {d.task.time}
                  </td>
                  <td>{d.task.title}</td>
                  {!only && (
                    <td className="notranslate" translate="no">
                      {d.person.name}
                    </td>
                  )}
                  <td>
                    <StatusTag s={statusOf(d, today)} />
                  </td>
                  <td className="notranslate text-sm" translate="no">
                    {atText(d.judgement.done?.at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function QcFmsPage() {
  const { user } = useAuth();
  const { fms, save, now } = useQcFms();
  const manager = managesFms(user, isTestAccount);
  const me = user ? fms.members.find((m) => isMember(m, user))?.id : undefined;
  const [people, setPeople] = useState<DirectoryPerson[] | null>(null);
  useEffect(() => {
    if (!manager) return;
    let alive = true;
    usersApi
      .directory()
      .then((res) => {
        if (alive) setPeople(Array.isArray(res?.people) ? res.people : []);
      })
      .catch(() => {
        if (alive) setPeople([]);
      });
    return () => {
      alive = false;
    };
  }, [manager]);

  return (
    <div data-page="qc-fms">
      <h1 className="text-2xl mb-1">QC FMS — tasks</h1>
      <p className="text-muted mb-4">
        Tasks Kapila Barad gives the QC team, each on its date and by its time. A task not marked Done by its time counts as not done on that person&apos;s
        score; Done after the time counts as late.
      </p>
      {me && <MyTasks fms={fms} me={me} now={now} onSave={save} />}
      {manager && (
        <>
          <Team fms={fms} onSave={save} people={people} />
          <GiveTask fms={fms} onSave={save} by={user?.email ?? user?.name ?? ""} />
          <TasksGiven fms={fms} onSave={save} />
        </>
      )}
      {(manager || me) && <Board fms={fms} now={now} only={manager ? undefined : me} />}
      {!manager && !me && <div className="card card-pad text-sm text-muted">You are not on the QC FMS team. Kapila Barad adds the people who get tasks.</div>}
    </div>
  );
}
