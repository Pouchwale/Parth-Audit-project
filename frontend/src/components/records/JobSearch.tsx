// ONE SEARCH FOR FG CODE OR PO NUMBER (REQUIREMENTS §467, 29-Dec-2026).
//
// "give me one universal search button ... if user will enter FG code or PO number then that document will appear
// instantly. and this is only applicable to all those documents which is present in image" (the owner, 29-Dec-2026;
// the image listed F/QC/37, 36, 35, 34 and 13).
//
// One box, on the Quality Control page and on each of those five formats' pages. As a person types, every record of
// the five whose FG code (F/QC/13 calls it the item code) or PO number holds what was typed is listed at once, newest
// first, each with an Open button. Spaces, dashes and capitals do not matter ("fgla19377" finds "FGLA 19377").
// It reads the records already in the browser, so nothing is asked of the server.
import React, { useMemo, useState } from "react";
import { FiArrowRight, FiSearch, FiX } from "react-icons/fi";
import { documentRepository } from "../../data/repositories/documentRepository";
import { recordRepository } from "../../data/repositories/recordRepository";
import { routeForRecord } from "../../engine/reminders";
import { useAppStore } from "../../store/AppStore";
import { useRouter } from "../../store/router";
import { formatDisplayDate } from "../../utils/date";
import { StatusBadge } from "../common/StatusBadge";
import { findJobs, jobKey, JOB_SEARCH_DOCUMENT_IDS } from "../../engine/jobSearch";

export { JOB_SEARCH_DOCUMENT_IDS };

const MAX_SHOWN = 50;

export function JobSearch() {
  const { mode, version } = useAppStore();
  const { navigate } = useRouter();
  const isDemo = mode === "demo";
  const [query, setQuery] = useState("");

  // Only the formats this person may see (the catalogue is already scoped to them).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const docs = useMemo(() => documentRepository.getAll().filter((d) => JOB_SEARCH_DOCUMENT_IDS.includes(d.id)), [version]);
  const records = useMemo(() => docs.flatMap((d) => recordRepository.query({ documentId: d.id, isDemo })), [docs, isDemo, version]);
  const hits = useMemo(() => findJobs(records, query), [records, query]);

  if (docs.length === 0) return null;
  const typed = jobKey(query).length > 0;

  return (
    <section className="card mb-4 job-search no-print" data-section="job-search">
      <div className="card-pad">
        <label className="job-search-box">
          <FiSearch size={16} aria-hidden />
          <input
            className="input"
            type="text"
            inputMode="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search FG code or PO number"
            aria-label="Search FG code or PO number in F/QC/13, 34, 35, 36 and 37"
            data-field="job-search"
            autoComplete="off"
          />
          {query && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setQuery("")} aria-label="Clear the search" data-action="job-search-clear">
              <FiX size={14} />
            </button>
          )}
        </label>
        <div className="text-xs text-muted mt-1">Searches F/QC/13, 34, 35, 36 and 37.</div>

        {typed && (
          <div className="mt-3" data-state="job-search-results" data-count={hits.length}>
            {hits.length === 0 ? (
              <p className="text-sm text-muted">No record has that FG code or PO number.</p>
            ) : (
              <>
                <div className="text-sm text-muted mb-2">
                  {hits.length} record{hits.length === 1 ? "" : "s"} found
                  {hits.length > MAX_SHOWN ? ` · the newest ${MAX_SHOWN} shown, type more to narrow it` : ""}
                </div>
                <ul className="job-search-list">
                  {hits.slice(0, MAX_SHOWN).map(({ record: r, fg, po, job }) => {
                    const doc = docs.find((d) => d.id === r.documentId);
                    return (
                      <li key={r.id}>
                        <button type="button" className="job-search-row" data-record={r.id} onClick={() => navigate(routeForRecord(doc, r.id))}>
                          <span className="job-search-main">
                            <span className="font-semibold">
                              {doc?.formatNo} · {formatDisplayDate(r.dueDate)}
                            </span>
                            <span className="text-sm">
                              FG {fg || "—"} · PO {po || "—"}
                              {job ? ` · ${job}` : ""}
                            </span>
                          </span>
                          <StatusBadge status={r.status} />
                          <span className="job-search-open">
                            Open <FiArrowRight size={13} />
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
