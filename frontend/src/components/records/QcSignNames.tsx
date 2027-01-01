import React, { useState } from "react";
import { FiEdit3, FiPlus, FiX } from "react-icons/fi";
import { useAppStore } from "../../store/AppStore";
import { QC_FIRST_NAMES_LIST, QC_PEOPLE_LIST, qcFirstNames } from "../../engine/calibrationSigner";
import { addQcSignName, deleteQcSignName, qcSignNames } from "../../engine/qcSignNames";

// THE QC DOCUMENTS' SIGN LIST (REQUIREMENTS §481): what the drop-down offers, and the small bar above the record that adds a
// name to it or deletes one. On the screen only, never part of the paper.

export function QcPeopleList() {
  const { version } = useAppStore();
  const names = React.useMemo(() => qcSignNames(), [version]);
  const firsts = React.useMemo(() => qcFirstNames(names), [names]);
  return (
    <>
      <datalist id={QC_PEOPLE_LIST}>
        {names.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      {/* F/QC/12's Tested By: first names only (§433) */}
      <datalist id={QC_FIRST_NAMES_LIST}>
        {firsts.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
    </>
  );
}

export function QcSignNamesBar() {
  const { version, bump, currentUser } = useAppStore();
  const names = React.useMemo(() => qcSignNames(), [version]);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [says, setSays] = useState<string | null>(null);

  const add = () => {
    const problem = addQcSignName(typed, currentUser);
    setSays(problem);
    if (problem) return;
    setTyped("");
    bump();
  };
  const remove = (name: string) => {
    setSays(deleteQcSignName(name, currentUser));
    bump();
  };

  return (
    <div className="no-print mt-2 mb-2" data-section="qc-sign-names" data-no-mark="">
      <button type="button" className="btn btn-secondary btn-sm" data-action="qc-sign-names" aria-expanded={open} onClick={() => setOpen(!open)}>
        <FiEdit3 size={13} /> Edit sign names ({names.length})
      </button>
      {open && (
        <div className="card mt-2" style={{ borderStyle: "dashed" }}>
          <div className="card-pad">
            <div className="flex items-center gap-2 wrap">
              {names.map((n) => (
                <span key={n} className="flex items-center gap-1 text-sm notranslate" translate="no" data-qc-name={n} style={{ border: "1px solid var(--color-border)", borderRadius: 6, padding: "2px 4px 2px 10px" }}>
                  {n}
                  <button type="button" className="btn btn-ghost btn-sm" data-action="qc-name-delete" aria-label={`Delete ${n} from the list`} title={`Delete ${n} from the list`} onClick={() => remove(n)}>
                    <FiX size={13} />
                  </button>
                </span>
              ))}
              {names.length === 0 && <span className="text-sm text-muted">No names in the list.</span>}
            </div>
            <div className="flex items-center gap-2 wrap mt-2">
              <input
                className="input input-sm"
                style={{ maxWidth: 240 }}
                data-field="qc-name-new"
                aria-label="New name"
                placeholder="New name"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  add();
                }}
              />
              <button type="button" className="btn btn-primary btn-sm" data-action="qc-name-add" onClick={add}>
                <FiPlus size={13} /> Add name
              </button>
            </div>
            {says && (
              <div className="text-sm text-danger mt-1" role="alert" data-state="qc-name-problem">
                {says}
              </div>
            )}
            <div className="text-xs text-muted mt-1">This list is for every QC document and everybody. Names already signed on records do not change.</div>
          </div>
        </div>
      )}
    </div>
  );
}
