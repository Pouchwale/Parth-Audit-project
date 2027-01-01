// MY QC FMS TASKS ON THE DASHBOARD (REQUIREMENTS §496): a member of the QC FMS team sees what is due today and what
// is past its time, with Done at hand, and a link to the whole list at /qc/fms. Nobody else sees the card.
import { useMemo } from "react";
import { FiCheck, FiCheckSquare } from "react-icons/fi";
import { closedDays } from "../../engine/performance";
import { isMember, taskDaysFor } from "../../engine/qcFms";
import { masterRepository } from "../../data/repositories/masterRepository";
import { useAuth } from "../../store/AuthContext";
import { Link } from "../../store/router";
import { setDone, useQcFms } from "../../pages/QcFmsPage";
import { addDays, formatDisplayDate, todayISO } from "../../utils/date";

export function MyFmsCard() {
  const { user } = useAuth();
  const { fms, save, now } = useQcFms();
  const me = user ? fms.members.find((m) => isMember(m, user))?.id : undefined;
  const today = todayISO();
  const isClosed = useMemo(() => closedDays(masterRepository.get()), []);
  const open = useMemo(
    () => (me ? taskDaysFor(fms, addDays(today, -60), today, now, isClosed, me).filter((d) => !d.judgement.done) : []),
    [fms, me, today, now, isClosed]
  );
  if (!me) return null;
  const late = open.filter((d) => d.judgement.outcome === "overdue").length;
  return (
    <div className="card mb-6" data-section="my-fms">
      <div className="card-header">
        <h3 className="text-lg" style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <FiCheckSquare /> My QC FMS tasks
        </h3>
        <Link to="/qc/fms" className="btn btn-secondary btn-sm">
          Open all
        </Link>
      </div>
      <div className="card-pad" style={{ paddingTop: 0 }}>
        {open.length === 0 ? (
          <p className="text-sm text-muted">Nothing to do right now.</p>
        ) : (
          <>
            <p className="text-sm mb-2">
              {open.length} to do{late ? <span className="text-danger"> · {late} past the time</span> : null}
            </p>
            <ul className="fms-list">
              {open.slice(0, 5).map((d) => (
                <li key={`${d.task.id}|${d.date}`} className="fms-row" data-status={d.judgement.outcome === "overdue" ? "not-done" : "due"}>
                  <div className="fms-main">
                    <strong>{d.task.title}</strong>
                    <span className="text-sm notranslate" translate="no">
                      {formatDisplayDate(d.date)} by {d.task.time}
                    </span>
                  </div>
                  <button type="button" className="btn btn-primary btn-sm" data-action="fms-done" onClick={() => save(setDone(fms, d, me, true))}>
                    <FiCheck size={13} /> Done
                  </button>
                </li>
              ))}
            </ul>
            {open.length > 5 && <p className="text-xs text-muted mt-2">{open.length - 5} more on the QC FMS page.</p>}
          </>
        )}
      </div>
    </div>
  );
}
