import React, { useEffect, useMemo, useRef, useState } from "react";
import { FiCheckCircle, FiEdit3, FiInfo } from "react-icons/fi";
import type { LogSheetData, LogSheetLayout } from "../../types";
import {
  CHANGE_KINDS,
  changeWords,
  controlledDocuments,
  CONTROLLED_DOCUMENTS_LIST,
  documentOption,
  documentPicked,
  isMachineKind,
  kindForDocument,
  kindForMachine,
  machineFromList,
  NO_MACHINE,
  withChangeWords,
  wordsOfPicked,
  type ChangeKind,
  type ChangeMachine,
} from "../../engine/documentChange";
import { machineByNumber } from "../../engine/equipmentMaster";
import { EquipmentMachineList } from "./EquipmentFetch";

// THE TYPE OF CHANGE ABOVE F/SYS/03 (REQUIREMENTS §479): on the screen only, never part of the paper. Picking the type (and,
// for a machine, its number) writes the request's words in the boxes under it. A box a person has written in is asked first.

const MACHINE_BOXES: { key: keyof ChangeMachine; label: string; type?: "date" }[] = [
  { key: "description", label: "Machine" },
  { key: "manufacturer", label: "Manufacturer" },
  { key: "model", label: "Model" },
  { key: "country", label: "Country of origin" },
  { key: "department", label: "Department" },
  { key: "installed", label: "Installation date", type: "date" },
];

export function DocumentChangeFill({ layout, data, onChange }: { layout: LogSheetLayout; data: LogSheetData; onChange: (data: LogSheetData) => void }) {
  const header = (data.header ?? {}) as Record<string, string>;
  const [picked, setPicked] = useState<ChangeKind | "" | null>(null);
  const [machine, setMachine] = useState<ChangeMachine>(NO_MACHINE);
  const [kept, setKept] = useState<string[]>([]);
  const [filled, setFilled] = useState(false);
  // What the last pick wrote: those boxes follow the next pick, the person's own words do not.
  const last = useRef<Record<string, string>>({});
  // The type was taken from the machine, not picked: it follows the next machine.
  const fromMachine = useRef(false);

  const kind: ChangeKind | "" = picked ?? kindForDocument(header.currentDocumentNo ?? "");
  const blocked = header.requestType === "New Document Introduction" || header.requestType === "Existing Document Removal";
  const labelOf = (key: string) => {
    const n = /^(response|impact)(\d)$/.exec(key);
    if (n) return `Change Analysis ${n[2]}`;
    return ([...layout.headerFields, ...(layout.footerFields ?? [])].find((f) => f.key === key)?.label ?? key).replace(/\s*\(Not Applicable.*$|[\s:–-]+$/g, "");
  };

  const write = (k: ChangeKind | "", m: ChangeMachine, replace = false) => {
    const words = changeWords(k, header, m) ?? {};
    const next = replace ? { header: { ...header, ...words }, kept: [] } : withChangeWords(header, words, { ...wordsOfPicked(header, words), ...last.current });
    last.current = words;
    setKept(next.kept);
    setFilled(Object.keys(words).length > 0);
    if (Object.keys(next.header).some((key) => next.header[key] !== header[key])) onChange({ ...data, header: next.header });
  };
  const pickKind = (k: ChangeKind | "") => {
    fromMachine.current = false;
    setPicked(k);
    write(k, machine);
  };
  const setMachineBox = (key: keyof ChangeMachine, value: string) => {
    let next = { ...machine, [key]: value };
    let k = kind;
    if (key === "no") {
      const found = machineByNumber(value);
      if (found) next = { ...machineFromList(found), no: value, installed: machine.installed };
      // "M-8" on the way to "M-87" brought another machine's details: they go with its number.
      else if (machineByNumber(machine.no)) next = { ...NO_MACHINE, no: value, installed: machine.installed };
      if (found ? !k || fromMachine.current : fromMachine.current) {
        k = found ? kindForMachine(next.description) : "";
        fromMachine.current = true;
        setPicked(k);
      }
    }
    setMachine(next);
    write(k, next);
  };
  const machineKind = isMachineKind(kind);

  // Another document picked: the bar follows it, its own last words go, and what else is written there is named.
  const shownNo = useRef(header.currentDocumentNo ?? "");
  useEffect(() => {
    const no = header.currentDocumentNo ?? "";
    if (no === shownNo.current) return;
    shownNo.current = no;
    if (no === last.current.currentDocumentNo || !documentPicked(header.currentDocumentTitle ?? "")) return;
    fromMachine.current = false;
    setPicked(null);
    setMachine(NO_MACHINE);
    write(kindForDocument(no), NO_MACHINE);
  }, [header.currentDocumentNo]);

  return (
    <div className="card mt-4 no-print" data-section="document-change-fill" data-no-mark="" style={{ borderStyle: "dashed" }}>
      <div className="card-pad">
        <div className="flex items-center gap-2 wrap">
          <label className="text-sm font-semibold" htmlFor="change-kind">
            <FiEdit3 size={13} style={{ verticalAlign: -2 }} /> Type of change
          </label>
          <select id="change-kind" className="input input-sm" style={{ maxWidth: 340 }} data-field="change-kind" disabled={blocked} value={kind} onChange={(e) => pickKind(e.target.value as ChangeKind | "")}>
            <option value="">Select…</option>
            {CHANGE_KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
          {(machineKind || kind === "") && !blocked && (
            <>
              <label className="text-sm" htmlFor="change-machine">
                Machine No.
              </label>
              <input
                id="change-machine"
                className="input input-sm"
                style={{ maxWidth: 130 }}
                data-field="change-machine"
                list="equipment-machines"
                placeholder="M-87"
                value={machine.no}
                onChange={(e) => setMachineBox("no", e.target.value)}
              />
            </>
          )}
        </div>
        {machineKind && !blocked && (
          <div className="mt-2" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 8 }}>
            {MACHINE_BOXES.map((b) => (
              <label key={b.key} className="text-xs">
                {b.label}
                <input className="input input-sm" type={b.type ?? "text"} data-field={`change-machine-${b.key}`} value={machine[b.key]} onChange={(e) => setMachineBox(b.key, e.target.value)} />
              </label>
            ))}
          </div>
        )}
        <div className="text-xs text-muted mt-1">
          {blocked
            ? "The ready words are for an Existing Document Change. Write a new document's or a removal's words in the boxes."
            : machineKind
              ? "A Machine No. on F/MNT/01 brings its details. If it is not on the list yet, type them here."
              : "Pick the current document's title below, then the type of change. The words are filled and can be changed."}
        </div>
        {filled && (
          <div className="text-sm mt-2" data-state="change-filled">
            <FiCheckCircle size={13} style={{ verticalAlign: -2, color: "var(--color-success)" }} /> Draft words filled from the earlier requests. Read and correct them before anybody signs: they say what was reviewed and approved.
          </div>
        )}
        {kept.length > 0 && (
          <div className="text-sm mt-2" data-state="change-kept">
            <FiInfo size={13} style={{ verticalAlign: -2 }} /> Left as written: {Array.from(new Set(kept.map(labelOf))).join(", ")}.{" "}
            <button type="button" className="btn btn-secondary btn-sm" data-action="change-replace" onClick={() => write(kind, machine, true)}>
              Replace them
            </button>
          </div>
        )}
        <EquipmentMachineList />
      </div>
    </div>
  );
}

/** The controlled documents offered in Current Document Title. */
export function ControlledDocumentsList() {
  const documents = useMemo(() => controlledDocuments(), []);
  return (
    <datalist id={CONTROLLED_DOCUMENTS_LIST}>
      {documents.map((d, i) => (
        <option key={`${d.no}-${i}`} value={documentOption(d)} />
      ))}
    </datalist>
  );
}
