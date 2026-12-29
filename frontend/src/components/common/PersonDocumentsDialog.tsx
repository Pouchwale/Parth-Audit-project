// WHAT A SCORE IS MADE OF, PERSON BY PERSON (REQUIREMENTS §464, 29-Dec-2026).
//
// "in the scoring dashboard it should be clearly visible when we click the
// particular persons score that which documents were assigned to that person,
// which all documents they filled and which documents they did not fill. it
// should be easily understandable and clearly visible to the user and to the
// super admin" (the owner, 29-Dec-2026).
//
// One pop-up, opened by a click on a person's score — on the super admin's
// dashboard (TeamScoreCard), on the Performance Scorecard (PersonCard) and on a
// person's own dashboard (MyScoreCard). It lists every document given to them in
// three plain groups, the worst first:
//   1. NOT FILLED (red): something fell due and was never done — how many, and the dates;
//   2. FILLED (green): everything that fell due was filled — how many on time, how many late;
//   3. NOTHING DUE (grey): given to them, but nothing fell due in the period.
// Each line opens the document. The figures are the scorecard's own
// (engine/performance.ts PersonScore.documents), so the pop-up, the card and the
// score can never disagree. It only reads.
import React from "react";
import { FiAlertCircle, FiArrowRight, FiCheckCircle, FiClock } from "react-icons/fi";
import { documentGroups, formatMinus, type PersonDocument, type PersonScore } from "../../engine/performance";
import { documentOpenRoute } from "../../engine/documentRoutes";
import { documentTextIn } from "../../i18n/documentText";
import { useAppStore } from "../../store/AppStore";
import { useRouter } from "../../store/router";
import { formatDisplayDate } from "../../utils/date";
import { Modal } from "./Modal";

/** How many missed dates are written out before "and N more". */
const DATES_SHOWN = 8;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function DocName({ d }: { d: PersonDocument }) {
  const { lang } = useAppStore();
  const numbered = d.doc.formatNo && !d.doc.formatNo.toUpperCase().startsWith("TO BE");
  return (
    <span className="pdoc-name">
      {numbered && (
        <strong className="notranslate" translate="no">
          {d.doc.formatNo}
        </strong>
      )}{" "}
      {documentTextIn(d.doc.name, lang)}
      <span className="pdoc-freq">{d.doc.frequency}</span>
    </span>
  );
}

function MissedDates({ dates }: { dates: string[] }) {
  if (dates.length === 0) return null;
  const shown = dates.slice(0, DATES_SHOWN);
  return (
    <div className="pdoc-dates" data-field="missed-dates">
      Not filled for:{" "}
      <span className="notranslate" translate="no">
        {shown.map(formatDisplayDate).join(", ")}
      </span>
      {dates.length > shown.length && <> and {dates.length - shown.length} more</>}
    </div>
  );
}

function Group({
  kind,
  title,
  hint,
  rows,
  empty,
  onOpen,
}: {
  kind: "not-filled" | "filled" | "nothing-due";
  title: string;
  hint: string;
  rows: PersonDocument[];
  empty: string;
  onOpen: (d: PersonDocument) => void;
}) {
  const Icon = kind === "not-filled" ? FiAlertCircle : kind === "filled" ? FiCheckCircle : FiClock;
  return (
    <section className="pdoc-group" data-group={kind} data-count={rows.length}>
      <h4 className="pdoc-group-title">
        <Icon size={16} aria-hidden="true" /> {title} <span className="pdoc-group-count">{rows.length}</span>
      </h4>
      <p className="pdoc-group-hint">{hint}</p>
      {rows.length === 0 ? (
        <p className="pdoc-empty">{empty}</p>
      ) : (
        <ul className="pdoc-list">
          {rows.map((d) => {
            const filled = d.onTime + d.late;
            return (
              <li key={d.doc.id} className="pdoc-row" data-document={d.doc.id} data-due={d.due} data-filled={filled} data-not-filled={d.overdue}>
                <div className="pdoc-main">
                  <DocName d={d} />
                  {kind === "not-filled" && (
                    <>
                      <div className="pdoc-figures">
                        <strong className="text-danger">{plural(d.overdue, "record")} not filled</strong> · {filled} of {d.due} filled
                        {d.late > 0 && <> ({d.late} late)</>}
                      </div>
                      <MissedDates dates={d.missed} />
                    </>
                  )}
                  {kind === "filled" && (
                    <div className="pdoc-figures">
                      <strong className="text-success">All {d.due} filled</strong> · {d.onTime} on time
                      {d.late > 0 && <span className="text-warning"> · {d.late} late</span>}
                    </div>
                  )}
                  {kind === "nothing-due" && (
                    <div className="pdoc-figures">{d.pending > 0 ? `${plural(d.pending, "record")} coming up, not due yet` : "Nothing was due in this period"}</div>
                  )}
                  {d.openToday > 0 && <div className="pdoc-today text-warning">{d.openToday === 1 ? "1 record must be filled today" : `${d.openToday} records must be filled today`}</div>}
                </div>
                <button type="button" className="btn btn-secondary btn-sm" data-action="open-person-document" onClick={() => onOpen(d)}>
                  Open <FiArrowRight size={13} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function PersonDocumentsDialog({ person, range, onClose, own = false }: { person: PersonScore; range: string; onClose: () => void; own?: boolean }) {
  const { navigate } = useRouter();
  const groups = documentGroups(person.documents);
  const filledRecords = person.onTime + person.late;
  const open = (d: PersonDocument) => {
    onClose();
    navigate(documentOpenRoute(d.doc));
  };
  const who = own ? "you" : person.person.name;
  return (
    <Modal title={own ? "My documents and score" : `${person.person.name} — documents and score`} onClose={onClose} width={820}>
      <div className="pdoc" data-section="person-documents" data-person={person.person.name}>
        <div className="pdoc-head">
          <div>
            <div className="text-sm text-muted notranslate" translate="no">
              {range}
            </div>
            <p className="pdoc-summary" data-field="person-documents-summary">
              {person.documents.length === 0 ? (
                <>No document is given to {who}, so there is no score.</>
              ) : (
                <>
                  {plural(person.documents.length, "document")} given to {who}. {person.due === 0 ? "Nothing fell due yet in this period." : <>Of {plural(person.due, "record")} due, {filledRecords} filled and <strong className={person.overdue ? "text-danger" : ""}>{person.overdue} not filled</strong>.</>}
                </>
              )}
            </p>
          </div>
          {person.answers && person.due > 0 && (
            <div className={`pdoc-score notranslate ${person.minus < 0 ? "text-danger" : "text-success"}`} translate="no" data-field="person-documents-score" data-minus={person.minus}>
              {formatMinus(person.minus)}
            </div>
          )}
        </div>

        {person.documents.length > 0 && (
          <>
            <div className="pdoc-tiles">
              <div className="pdoc-tile" data-tile="not-filled">
                <span className="pdoc-tile-value">{groups.notFilled.length}</span>
                <span className="pdoc-tile-label">Not filled</span>
              </div>
              <div className="pdoc-tile" data-tile="filled">
                <span className="pdoc-tile-value">{groups.filled.length}</span>
                <span className="pdoc-tile-label">Filled</span>
              </div>
              <div className="pdoc-tile" data-tile="nothing-due">
                <span className="pdoc-tile-value">{groups.nothingDue.length}</span>
                <span className="pdoc-tile-label">Nothing due</span>
              </div>
            </div>
            <Group
              kind="not-filled"
              title="Not filled"
              hint="Records of these documents fell due and were never filled. Each one counts against the score."
              rows={groups.notFilled}
              empty="Nothing left unfilled."
              onOpen={open}
            />
            <Group kind="filled" title="Filled" hint="Every record of these documents that fell due was filled." rows={groups.filled} empty="No document is fully filled yet." onOpen={open} />
            <Group
              kind="nothing-due"
              title="Given, nothing due"
              hint={`Given to ${who}, but no record fell due in this period.`}
              rows={groups.nothingDue}
              empty="None."
              onOpen={open}
            />
            {person.shared.length > 0 && (
              <p className="text-xs text-faint mt-2">
                Some documents are shared with somebody else: a record counts for whoever filled it, and one nobody filled counts for each of them.
              </p>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
