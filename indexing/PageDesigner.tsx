// THE PAGE DESIGNER: A FORMAT'S PAGE CHANGED FROM INDEXING, WITH NO CHANGE TO THE CODE (REQUIREMENTS §412; the owner,
// 30-Nov-2026: "whatever i want to do should be done from the idexing (frontend) itself only").
//
// Indexing → Formats → Page. The format's page is drawn as every record draws it (components/records/PaperTableSheet.tsx),
// each box showing its name. Click a box, and change it, its row, or the page. Print preview prints the page as it now
// stands, through the app's own print. Nothing changes until Save, which saves the next index version; a signed record
// keeps the page it was signed on (indexing/pageLayout.ts).

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { FiArrowDown, FiArrowUp, FiChevronLeft, FiPrinter, FiRotateCcw, FiRotateCw, FiSave, FiTrash2 } from "react-icons/fi";
import { PaperTablePart, type PaperTableParts } from "../frontend/src/components/records/PaperTableSheet";
import { paperFrameStyle, paperTablePrint, type PaperCell, type PaperTable } from "../frontend/src/data/seed/qcPaperTables";
import { documentRepository } from "../frontend/src/data/repositories/documentRepository";
import { addBox, addColumn, BOX_TYPES, COLUMN_TYPES, FIELD_TYPE_LABELS, printedCompanyName } from "../frontend/src/engine/formatOps";
import { smallestPrinted } from "../frontend/src/engine/paperReadable";
import { printFillOf } from "../frontend/src/engine/printFill";
import type { LogFieldType } from "../frontend/src/types";
import { formatDisplayDate } from "../frontend/src/utils/date";
import { registerPaperPager } from "../frontend/src/utils/paperPages";
import { printDocument } from "../frontend/src/utils/print";
import { emptyDraft, saveIndexDraft } from "./indexActions";
import { readIndexState } from "./indexState";
import {
  cellAt,
  deleteRow,
  describePage,
  insertColumn,
  insertRow,
  locate,
  mergeDown,
  mergeRight,
  moveRow,
  onPage,
  pageProblem,
  patchCell,
  patchPage,
  patchRow,
  placeOf,
  putBox,
  putColumn,
  putWords,
  rowAt,
  setCellWidth,
  setLine,
  setLineCount,
  setTableWidth,
  settled,
  splitCell,
  tableWidth,
  unmerge,
  withDesignFields,
  type Loc,
  type PageDesign,
} from "./pageLayout";
import { baseLayoutOf, currentDesign, issuedDesign, pageName, pagesOf } from "./pageVariants";

const CSS = `
.pg-grid { display: grid; grid-template-columns: minmax(0, 1fr) 330px; gap: 14px; align-items: start; }
@media (max-width: 1000px) { .pg-grid { grid-template-columns: minmax(0, 1fr); } }
.pg-canvas { overflow: auto; background: var(--color-surface-alt); border: 1px solid var(--color-border); border-radius: 8px; padding: 16px; max-height: calc(100vh - 190px); }
.pg-canvas td.pt-c { cursor: pointer; }
.pg-canvas td.pt-c:hover { background: rgba(37, 99, 235, .08); }
.pg-canvas td.pg-selected { outline: 2px solid #2563eb; outline-offset: -1px; background: rgba(37, 99, 235, .14) !important; }
.pg-canvas tr.pt-pb > td { border-top: 2px dashed #d97706; }
.pg-ph { color: #2563eb; font-style: italic; opacity: .85; }
/* The names stand in the boxes without taking room, as an empty box does, so the page is as tall here as it prints. */
.pg-canvas td.pt-c > .pg-ph { position: absolute; inset: 0; padding: calc(var(--pt-y) * var(--u)) 0 0 calc(var(--pt-x) * var(--u)); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.pg-canvas .pt-over > .pg-ph { position: absolute; inset: 0; padding: 0; overflow: hidden; white-space: nowrap; }
.pg-canvas .pt-sentence .pg-ph { display: inline-block; width: calc(var(--pt-bw) * var(--u)); max-width: 100%; height: 1em; line-height: 1; padding: 0; overflow: hidden; white-space: nowrap; vertical-align: baseline; }
.pg-panel { position: sticky; top: 8px; max-height: calc(100vh - 110px); overflow: auto; border: 1px solid var(--color-border); border-radius: 8px; background: var(--color-surface); padding: 12px; font-size: 13px; }
.pg-panel fieldset { border: 0; border-top: 1px solid var(--color-border); padding: 8px 0 4px; margin: 8px 0 0; min-width: 0; }
.pg-panel legend { font-weight: 700; padding: 0 6px 0 0; }
.pg-tools { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; margin-top: 6px; }
.pg-num { display: inline-flex; align-items: center; gap: 4px; margin: 4px 10px 0 0; }
.pg-num input { width: 66px; }
.pg-panel textarea, .pg-panel select.wide, .pg-panel input.wide { width: 100%; }
.pg-panel label.pg-check { display: block; margin-top: 6px; }
@media print {
  .pg-grid { display: block; }
  .pg-canvas { overflow: visible; max-height: none; border: 0; padding: 0; background: none; }
  .pg-canvas td.pg-selected { outline: none; background: none !important; }
  .pg-canvas tr.pt-pb > td { border-top-style: none; }
  .pg-canvas tr.pt-pb > td.pt-et { border-top: 1px solid #000; }
  .pg-ph { visibility: hidden; }
  /* (a sentence whose box prints as its words prints nothing for an empty one) */
  .pg-canvas .pt-sw .pg-ph { display: none; }
}
`;

const RECORD = "page-design";

/** A number typed, used when the box is left or Enter is pressed. */
function Num({ label, value, onSet, step = 0.5, min = 0, max = 400, name }: { label: string; value: number; onSet: (n: number) => void; step?: number; min?: number; max?: number; name: string }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const use = () => {
    const n = Number(text);
    if (text.trim() === "" || !Number.isFinite(n) || n < min || n > max) setText(String(value));
    else if (n !== value) onSet(n);
  };
  return (
    <label className="pg-num">
      {label}
      <input className="input" type="number" data-page-field={name} step={step} min={min} max={max} value={text} onChange={(e) => setText(e.target.value)} onBlur={use} onKeyDown={(e) => e.key === "Enter" && use()} />
    </label>
  );
}

function Tool({ on, title, onClick, children, disabled, action }: { on?: boolean; title: string; onClick: () => void; children: React.ReactNode; disabled?: boolean; action: string }) {
  return (
    <button type="button" className={`btn btn-sm ${on ? "btn-primary" : "btn-secondary"}`} title={title} aria-pressed={on} disabled={disabled} onClick={onClick} data-action={action}>
      {children}
    </button>
  );
}

export function PageDesigner({ documentId, actor, onClose, onSaved }: { documentId: string; actor: string; onClose: () => void; onSaved: (message: string) => void }) {
  const pages = useMemo(() => pagesOf(documentId), [documentId]);
  const [key, setKey] = useState(pages[0]?.key ?? documentId);
  const start = useMemo(() => currentDesign(key), [key]);
  const issued = issuedDesign(key);
  const layout = baseLayoutOf(documentId);
  if (!start || !issued || !layout) {
    return (
      <div className="card">
        <div className="card-pad">
          <p className="mb-2">This format has no page of rows and boxes to design.</p>
          <button className="btn btn-secondary btn-sm" onClick={onClose}>
            Back to Indexing
          </button>
        </div>
      </div>
    );
  }
  return (
    <Designer
      key={key}
      pageKey={key}
      documentId={documentId}
      start={start}
      issued={issued}
      actor={actor}
      onClose={onClose}
      onSaved={onSaved}
      chooser={(dirty) =>
        pages.length > 1 && (
          <select
            className="input"
            aria-label="Which page"
            data-action="page-variant"
            value={key}
            onChange={(e) => {
              if (!dirty || window.confirm("Leave this page without saving? The changes not saved are dropped.")) setKey(e.target.value);
            }}
          >
            {pages.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </select>
        )
      }
    />
  );
}

function Designer({
  pageKey,
  documentId,
  start,
  issued,
  actor,
  onClose,
  onSaved,
  chooser,
}: {
  pageKey: string;
  documentId: string;
  start: PageDesign;
  issued: PageDesign;
  actor: string;
  onClose: () => void;
  onSaved: (message: string) => void;
  chooser: (dirty: boolean) => React.ReactNode;
}) {
  const doc = documentRepository.getByIdUnscoped(documentId)!;
  const baseLayout = baseLayoutOf(documentId)!;
  const [steps, setSteps] = useState<{ list: PageDesign[]; at: number; tag: string }>({ list: [start], at: 0, tag: "" });
  const [place, setPlace] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [label, setLabel] = useState("");
  const [type, setType] = useState<LogFieldType>("text");
  const [options, setOptions] = useState("");
  const [pageBreaks, setPageBreaks] = useState<number[] | null>(null);
  // The page's saves as they were when it was opened: another save since means this one would undo it.
  const openedAt = useRef(readIndexState().pages?.[pageKey]?.length ?? 0);
  const canvas = useRef<HTMLDivElement>(null);
  useEffect(() => registerPaperPager(RECORD, setPageBreaks), []);

  const design = steps.list[steps.at];
  const form = design.paper;
  const layout = withDesignFields(baseLayout, design);
  const changes = useMemo(() => describePage(start, design), [start, design]);
  const dirty = changes.length > 0;
  const loc = place ? locate(form, place) : null;
  const cell = loc ? cellAt(form, loc) : undefined;
  const row = loc ? rowAt(form, loc) : undefined;
  const line = loc?.part === "lines";

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // `tag`: typing in one place is one step to undo.
  const use = (next: PageDesign, tag = "") => {
    setMessage(null);
    setSteps((s) => {
      const join = tag !== "" && tag === s.tag && s.at > 0;
      const list = [...s.list.slice(0, join ? s.at : s.at + 1), next].slice(-60);
      return { list, at: list.length - 1, tag };
    });
  };
  const paper = (next: PaperTable | null, refused = "", tag = "") => {
    if (!next) setMessage(refused);
    else if (next !== form) use({ ...design, paper: next }, tag);
  };
  const change = (c: Partial<PaperCell>, tag = "") => loc && paper(patchCell(form, loc, c), "", tag);
  const go = (next: Loc | null) => setPlace(next ? placeOf(form, next) : null);

  // The chosen box is outlined.
  useLayoutEffect(() => {
    const root = canvas.current;
    if (!root) return;
    root.querySelectorAll(".pg-selected").forEach((e) => e.classList.remove("pg-selected"));
    if (place && loc) root.querySelector(`td[data-pt-cell="${loc.part === "lines" ? placeOf(form, loc) : place}"]`)?.classList.add("pg-selected");
  });

  const fields = [...layout.headerFields, ...(layout.footerFields ?? [])];
  const boxName = (k: string) => fields.find((f) => f.key === k)?.label ?? k;
  const columnName = (k: string) => layout.columns.find((c) => c.key === k)?.label ?? k;
  const holder = (text: string) => <span className="pt-words pg-ph">[{text.replace(/\s+/g, " ")}]</span>;
  const on = onPage(form);
  const freeBoxes = fields.filter((f) => !on.boxes.has(f.key));
  const freeColumns = layout.columns.filter((c) => !on.cols.has(c.key));

  const parts: PaperTableParts = {
    form,
    layout,
    words: { companyName: printedCompanyName(doc), title: doc.name, formatNo: doc.formatNo, revisionNo: doc.revisionNo ?? "", revisionDate: doc.revisionDate ? formatDisplayDate(doc.revisionDate) : "", page: "1" } as PaperTableParts["words"],
    box: (k) => holder(boxName(k)),
    gridCell: (_line, col) => holder(columnName(col)),
    pick: (p) => <span className="pg-pick">{p.after ? `${p.word} □` : p.mark === "check" ? `□ ${p.word}` : p.word}</span>,
    rowCount: Math.max(form.lines?.count ?? 0, baseLayout.rowMode.kind === "fixedRows" ? baseLayout.rowMode.rows.length : 0, 1),
    pageBreaks,
    value: () => "",
    cellText: () => "",
    calc: () => "",
    chart: () => holder("Chart"),
  };
  // (a register's lines are as many as the paper rules, so that its foot is where the page has it)
  if (form.lines) parts.rowCount = form.lines.count;

  const fill = !!form.fillA4 || printFillOf(doc) === "page";
  const print = paperTablePrint(form, fill);
  const paged = !!pageBreaks?.length || [...form.head, ...form.body].some((r) => r.pb);
  const letters = Math.round(smallestPrinted(form) * 10) / 10;
  const problem = pageProblem(design, baseLayout, issued.paper);

  const typedOptions = () => options.split("\n").map((o) => o.trim()).filter(Boolean);
  const newBox = () => {
    if (!loc || !label.trim()) return setMessage("Give the new box a name.");
    if (type === "select" && typedOptions().length === 0) return setMessage("Write the choices, one on each line.");
    const extra = type === "select" ? { options: typedOptions() } : {};
    const made = addBox(layout, "footer", label, { type, ...extra });
    const field = (made.layout.footerFields ?? []).find((f) => f.key === made.key)!;
    use({ ...design, fields: [...(design.fields ?? []), field], paper: putBox(form, loc, made.key, type === "paragraph") });
    setLabel("");
    setOptions("");
  };
  const newColumn = () => {
    if (!loc || !label.trim()) return setMessage("Give the new column a name.");
    const kind = type === "paragraph" ? "text" : type;
    if (kind === "select" && typedOptions().length === 0) return setMessage("Write the choices, one on each line.");
    const made = addColumn(layout, label, { type: kind, ...(kind === "select" ? { options: typedOptions() } : {}) });
    const column = made.layout.columns.find((c) => c.key === made.key)!;
    const next = insertColumn(form, loc, made.key, label.trim());
    if (!next) return setMessage("Choose a column's box in the table first, at least 6 mm wide.");
    use({ ...design, columns: [...(design.columns ?? []), column], paper: next });
    setLabel("");
    setOptions("");
  };

  const save = () => {
    if ((readIndexState().pages?.[pageKey]?.length ?? 0) !== openedAt.current) {
      setMessage("This page was saved by someone else while it was open here. Go back to Indexing and open it again, so that their change is not lost.");
      return;
    }
    // Back exactly as issued is the issued page again, not a copy of it.
    const same = describePage(issued, design).length === 0;
    const result = saveIndexDraft({ ...emptyDraft(), pages: { [pageKey]: same ? null : settled(design, baseLayout, start) } }, reason, actor, "page design");
    if (!result.ok) return setMessage(result.error);
    onSaved(`${pageName(pageKey)}: page saved as version ${result.versionNo} (${result.changes.length} change${result.changes.length === 1 ? "" : "s"}). New and open records use it now; signed records keep the page they were signed on.`);
  };

  const leave = () => {
    if (!dirty || window.confirm("Leave the page designer without saving? The changes not saved are dropped.")) onClose();
  };

  const edge = (e: "l" | "t" | "r" | "b"): boolean => !!cell && (form.rules === "cells" ? (cell.edges ?? "ltrb").includes(e) : !cell.open?.includes(e));
  const isWords = !!cell && !cell.skip && !cell.box && !cell.col && !cell.sentence && !cell.pick && !cell.at && !cell.calc && !cell.chart && !cell.num && !cell.img;
  const refOf = (text: string) => (text.startsWith("@") ? "" : text);
  const drawnWords = () => canvas.current?.querySelector(`td[data-pt-cell="${place}"] .pt-words`)?.textContent ?? "";
  const words = cell ? (cell.lab !== undefined ? refOf(cell.lab) || drawnWords() : (cell.t ?? "")) : "";

  return (
    <div data-page="page-designer" data-page-key={pageKey}>
      <style>{CSS}</style>
      <div className="flex items-center justify-between wrap gap-3 mb-3 no-print">
        <div>
          <button className="btn btn-ghost btn-sm" onClick={leave} data-action="page-back">
            <FiChevronLeft size={14} /> Back to Indexing
          </button>
          <h1 className="text-xl mt-1" translate="no">
            Page design: {pageName(pageKey)}
          </h1>
        </div>
        <div className="flex gap-2 wrap items-center">
          {chooser(dirty)}
          <Tool action="page-undo" title="Undo" disabled={steps.at === 0} onClick={() => setSteps((s) => ({ ...s, at: Math.max(0, s.at - 1), tag: "" }))}>
            <FiRotateCcw size={13} /> Undo
          </Tool>
          <Tool action="page-redo" title="Redo" disabled={steps.at >= steps.list.length - 1} onClick={() => setSteps((s) => ({ ...s, at: Math.min(s.list.length - 1, s.at + 1), tag: "" }))}>
            <FiRotateCw size={13} /> Redo
          </Tool>
          <Tool action="page-print" title="Print this page as it now stands, before saving it" onClick={() => printDocument(canvas.current?.querySelector("[data-print-doc]"))}>
            <FiPrinter size={13} /> Print preview
          </Tool>
          <Tool
            action="page-issued"
            title="The page as it was issued (saved as a version when you press Save)"
            onClick={() => {
              use({ ...design, paper: issued.paper });
              setPlace(null);
            }}
          >
            As issued
          </Tool>
        </div>
      </div>

      <div className="pg-grid">
        <div
          className="pg-canvas"
          ref={canvas}
          onClick={(e) => {
            const td = (e.target as Element).closest("td[data-pt-cell]");
            if (td) {
              const at = locate(form, td.getAttribute("data-pt-cell")!);
              go(at);
              setMessage(null);
            }
          }}
        >
          <div data-print-doc data-print-fill={printFillOf(doc)} data-ix-skip>
            <div
              className="paper-sheet paper-table-sheet"
              data-bind-record={RECORD}
              data-paper={form.page}
              data-paper-left={print.left}
              data-sheet={documentId}
              data-paper-form="table"
              data-paper-own={form.ownWords ? "" : undefined}
              data-fill-a4={fill ? "" : undefined}
              data-paper-paged={form.ownWords && paged ? "" : undefined}
              data-paper-pages={pageBreaks?.length ? pageBreaks.length + 1 : undefined}
              data-paper-flows={form.flows || form.lines ? "" : undefined}
              data-paper-read={form.readFit ? "" : undefined}
              style={{ "--pt-left": String(print.left), "--pt-top": String(print.top), ...(fill ? { "--pt-print-scale": String(print.scale) } : {}) } as React.CSSProperties}
            >
              {form.ownWords && paged && <div className="pt-page-top" aria-hidden="true" />}
              <div className="paper-head">
                {form.pageFrame && <div className={`pt-page-frame${form.pageFrame.double ? " pt-page-frame-double" : ""}`} aria-hidden="true" style={paperFrameStyle(form, print)} />}
                <div className="doc-header doc-header-paper">
                  <div className="doc-letterhead">
                    <PaperTablePart part="head" parts={parts} />
                  </div>
                </div>
              </div>
              <div className="paper-body">
                <PaperTablePart part="body" parts={parts} />
              </div>
              <div className="paper-foot">
                <PaperTablePart part="foot" parts={parts} />
              </div>
              <div className="paper-page-foot" aria-hidden="true" />
            </div>
          </div>
        </div>

        <div className="pg-panel no-print" data-section="page-panel">
          {!loc || !cell || !row ? (
            <p className="text-muted" data-section="page-hint">
              Click any box on the page to change it or its row. Blue names in brackets are the boxes people fill; they are not printed. An orange dashed line is where a new page starts.
            </p>
          ) : (
            <>
              <div className="text-xs text-muted" data-section="page-chosen">
                {line ? "A line of the register (every line changes together)" : `${loc.part === "head" ? "Heading" : loc.part === "foot" ? "Foot" : "Page"}, row ${loc.r + 1}`}, box {loc.c + 1}
              </div>
              <fieldset>
                <legend>What is in the box</legend>
                {isWords && (
                  <textarea className="input" rows={3} translate="no" aria-label="The words" data-page-field="words" value={words} onChange={(e) => change({ t: e.target.value, lab: undefined, bs: undefined }, `words:${place}`)} />
                )}
                {cell.at?.map((l, i) => (
                  <input
                    key={i}
                    className="input wide mt-1"
                    translate="no"
                    aria-label={`Line ${i + 1}`}
                    data-page-field={`line${i}`}
                    value={l.t}
                    onChange={(e) => change({ at: cell.at!.map((x, k) => (k === i ? { ...x, t: e.target.value } : x)) }, `at:${place}:${i}`)}
                  />
                ))}
                {cell.sentence && (
                  <>
                    <label>
                      Words before
                      <input className="input wide" translate="no" data-page-field="before" value={cell.sentence.before} onChange={(e) => change({ sentence: { ...cell.sentence!, before: e.target.value } }, `before:${place}`)} />
                    </label>
                    <div className="text-sm mt-1">
                      Then the box <b>{boxName(cell.sentence.box)}</b>
                    </div>
                    <label>
                      Words after
                      <input className="input wide" translate="no" data-page-field="after" value={cell.sentence.after} onChange={(e) => change({ sentence: { ...cell.sentence!, after: e.target.value } }, `after:${place}`)} />
                    </label>
                  </>
                )}
                {cell.box && (
                  <div>
                    People fill: <b>{boxName(cell.box)}</b>
                  </div>
                )}
                {cell.col && (
                  <div>
                    Column: <b>{columnName(cell.col)}</b>
                  </div>
                )}
                {cell.num && <div>The line's number</div>}
                {cell.calc && <div>Worked out from {columnName(cell.calc.of)}</div>}
                {cell.chart && <div>A chart of the record's figures</div>}
                {cell.img && <div>A picture: {cell.img.alt}</div>}
                {cell.pick?.map((p, i) => (
                  <label key={i} className="pg-check">
                    Answer {i + 1}
                    <input className="input wide" translate="no" data-page-field={`answer${i}`} value={p.word} onChange={(e) => change({ pick: cell.pick!.map((x, k) => (k === i ? { ...x, word: e.target.value } : x)) }, `pick:${place}:${i}`)} />
                  </label>
                ))}
                {!!cell.over?.length && <div className="text-xs text-muted mt-1">{cell.over.length} more box{cell.over.length === 1 ? "" : "es"} stand inside these words.</div>}
                {!isWords && (
                  <div className="pg-tools">
                    <Tool action="page-put-words" title="Print words here instead. What records already hold in this box is kept, but no longer shown on the page." onClick={() => paper(putWords(form, loc, ""))}>
                      Words here instead
                    </Tool>
                  </div>
                )}
                {!line && freeBoxes.length > 0 && (
                  <select className="input wide mt-2" aria-label="Put a box here" data-action="page-put-box" value="" onChange={(e) => e.target.value && paper(putBox(form, loc, e.target.value, fields.find((f) => f.key === e.target.value)?.type === "paragraph"))}>
                    <option value="">Put a box that is not on the page here…</option>
                    {freeBoxes.map((f) => (
                      <option key={f.key} value={f.key}>
                        {f.label || f.key}
                      </option>
                    ))}
                  </select>
                )}
                {line && freeColumns.length > 0 && (
                  <select className="input wide mt-2" aria-label="Put a column here" data-action="page-put-column" value="" onChange={(e) => e.target.value && paper(putColumn(form, loc, e.target.value))}>
                    <option value="">Put a column that is not on the page here…</option>
                    {freeColumns.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                )}
                {pageKey === documentId && (!line || cell.col) ? (
                  <details className="mt-2">
                    <summary data-action="page-new">Add a new box{cell.col ? " or column" : ""}</summary>
                    <input className="input wide mt-1" placeholder="Its name" aria-label="Name of the new box" data-page-field="new-name" value={label} onChange={(e) => setLabel(e.target.value)} />
                    <select className="input wide mt-1" aria-label="What it holds" data-page-field="new-type" value={type} onChange={(e) => setType(e.target.value as LogFieldType)}>
                      {(line ? COLUMN_TYPES : BOX_TYPES).map((b) => (
                        <option key={b} value={b}>
                          {FIELD_TYPE_LABELS[b]}
                        </option>
                      ))}
                    </select>
                    {type === "select" && <textarea className="input mt-1" rows={3} placeholder="One choice on each line" aria-label="Choices" data-page-field="new-options" value={options} onChange={(e) => setOptions(e.target.value)} />}
                    <div className="pg-tools">
                      {!line && (
                        <Tool action="page-add-box" title="The new box fills this one" onClick={newBox}>
                          New box here
                        </Tool>
                      )}
                      {cell.col && (
                        <Tool action="page-add-column" title="A new column at the right of this one, with its heading" onClick={newColumn}>
                          New column at its right
                        </Tool>
                      )}
                    </div>
                  </details>
                ) : (
                  pageKey !== documentId && <div className="text-xs text-muted mt-2">This format is drawn on several pages, so its new boxes are added with Edit format.</div>
                )}
              </fieldset>

              <fieldset>
                <legend>How it looks</legend>
                <div className="pg-tools">
                  <Tool action="page-bold" title="Bold" on={!!cell.b} onClick={() => change({ b: cell.b ? undefined : true, bs: undefined })}>
                    <b>B</b>
                  </Tool>
                  <Tool action="page-underline" title="Underlined" on={!!cell.u} onClick={() => change({ u: cell.u ? undefined : true })}>
                    <u>U</u>
                  </Tool>
                  <Tool action="page-left" title="At the left" on={!cell.a} onClick={() => change({ a: undefined })}>
                    Left
                  </Tool>
                  <Tool action="page-centre" title="In the centre" on={cell.a === "c"} onClick={() => change({ a: "c", cx: undefined })}>
                    Centre
                  </Tool>
                  <Tool action="page-right" title="At the right" on={cell.a === "r"} onClick={() => change({ a: "r" })}>
                    Right
                  </Tool>
                  <Tool action="page-middle" title="In the middle of the box's height" on={!!cell.vm} onClick={() => change({ vm: cell.vm ? undefined : true })}>
                    Middle
                  </Tool>
                </div>
                <Num name="size" label="Letter size" value={cell.pt ?? form.pt} min={4} max={60} onSet={(n) => change({ pt: n, lh: undefined, ...(cell.at ? { at: cell.at.map((l) => ({ ...l, pt: n })) } : {}) })} />
                <Num name="left" label="Space at left (mm)" value={cell.x ?? 0} onSet={(n) => change({ x: n })} />
                <Num name="top" label="Space at top (mm)" value={cell.y ?? 0} onSet={(n) => change({ y: n })} />
                <Num name="spacing" label="Line spacing (mm)" value={Math.round((cell.lh ?? ((cell.pt ?? form.pt) * 25.4) / 72) * 100) / 100} min={1} max={30} step={0.1} onSet={(n) => change({ lh: n })} />
                <div className="pg-tools" role="group" aria-label="Lines round the box">
                  Lines:
                  {(
                    [
                      ["l", "Left"],
                      ["t", "Top"],
                      ["r", "Right"],
                      ["b", "Bottom"],
                    ] as const
                  ).map(([e, name]) => (
                    <Tool key={e} action={`page-line-${e}`} title={`${name} line`} on={edge(e)} onClick={() => paper(setLine(form, loc, e, !edge(e)))}>
                      {name}
                    </Tool>
                  ))}
                </div>
                {(cell.box || cell.col) && (
                  <>
                    <label className="pg-check">
                      <input type="checkbox" data-page-field="grow" checked={!!cell.grow} onChange={(e) => change(e.target.checked ? { grow: true, lines: true } : { grow: undefined })} /> As tall as what is written in it
                    </label>
                    <label className="pg-check">
                      <input type="checkbox" data-page-field="from-top" checked={!!cell.fromTop} onChange={(e) => change({ fromTop: e.target.checked || undefined })} /> Writing starts at the top
                    </label>
                  </>
                )}
              </fieldset>

              <fieldset>
                <legend>Size and shape</legend>
                <Num name="width" label="Box width (mm)" value={cell.w} min={2} max={300} onSet={(n) => paper(setCellWidth(form, loc, n))} />
                <Num name="height" label="Row height (mm)" value={row.h} min={0.1} max={290} onSet={(n) => paper(patchRow(form, loc, { h: n }))} />
                <div className="pg-tools">
                  <Tool action="page-split" title="Two boxes side by side" onClick={() => paper(splitCell(form, loc))}>
                    Split in two
                  </Tool>
                  <Tool action="page-join-right" title="One box with the one at its right, whose contents go" onClick={() => paper(mergeRight(form, loc), "These two boxes are not the same height, so they cannot be joined.")}>
                    Join right
                  </Tool>
                  {!line && (
                    <Tool action="page-join-down" title="One box with the one under it, whose contents go" onClick={() => paper(mergeDown(form, loc), "The box under it is not the same width, so they cannot be joined.")}>
                      Join below
                    </Tool>
                  )}
                  {(cell.rs ?? 1) > 1 && (
                    <Tool action="page-unjoin" title="A box on each row again" onClick={() => paper(unmerge(form, loc))}>
                      Separate rows
                    </Tool>
                  )}
                </div>
              </fieldset>

              {!line && (
                <fieldset>
                  <legend>Rows</legend>
                  <div className="pg-tools">
                    <Tool
                      action="page-gap-above"
                      title="An empty space above this row"
                      onClick={() => {
                        paper(insertRow(form, loc, "above", "gap"));
                        go({ ...loc, r: loc.r, c: 0 });
                      }}
                    >
                      Gap above
                    </Tool>
                    <Tool action="page-gap-below" title="An empty space under this row" onClick={() => paper(insertRow(form, loc, "below", "gap"))}>
                      Gap below
                    </Tool>
                    <Tool action="page-row-above" title="A new row like this one above it" onClick={() => paper(insertRow(form, loc, "above", "same"))}>
                      Row above
                    </Tool>
                    <Tool action="page-row-below" title="A new row like this one under it" onClick={() => paper(insertRow(form, loc, "below", "same"))}>
                      Row below
                    </Tool>
                    <Tool
                      action="page-row-up"
                      title="This row one place up"
                      onClick={() => {
                        const next = moveRow(form, loc, -1);
                        paper(next, "This row cannot move up: it is the first, or a joined box holds it.");
                        if (next) go({ ...loc, r: loc.r - 1 });
                      }}
                    >
                      <FiArrowUp size={12} /> Up
                    </Tool>
                    <Tool
                      action="page-row-down"
                      title="This row one place down"
                      onClick={() => {
                        const next = moveRow(form, loc, 1);
                        paper(next, "This row cannot move down: it is the last, or a joined box holds it.");
                        if (next) go({ ...loc, r: loc.r + 1 });
                      }}
                    >
                      <FiArrowDown size={12} /> Down
                    </Tool>
                    <Tool
                      action="page-row-delete"
                      title="Take this row off the page (what records hold in its boxes is kept)"
                      onClick={() => {
                        paper(deleteRow(form, loc));
                        setPlace(null);
                      }}
                    >
                      <FiTrash2 size={12} /> Delete row
                    </Tool>
                  </div>
                  {loc.part === "body" || loc.part === "foot" ? (
                    <label className="pg-check">
                      <input type="checkbox" data-page-field="new-page" checked={!!row.pb} onChange={(e) => paper(patchRow(form, loc, { pb: e.target.checked || undefined }))} /> Start a new page at this row
                    </label>
                  ) : null}
                </fieldset>
              )}
            </>
          )}

          <fieldset>
            <legend>The whole page</legend>
            <label>
              Paper{" "}
              <select className="input" data-page-field="page" value={form.page} onChange={(e) => paper(patchPage(form, { page: e.target.value as PaperTable["page"] }))}>
                <option value="portrait">A4 upright</option>
                <option value="landscape">A4 sideways</option>
              </select>
            </label>
            <div>
              <Num name="page-size" label="Usual letter size" value={form.pt} min={4} max={40} onSet={(n) => paper(patchPage(form, { pt: n }))} />
              <Num name="table-width" label="Table width (mm)" value={tableWidth(form)} min={40} max={400} onSet={(n) => paper(setTableWidth(form, n))} />
              {form.lines && <Num name="line-count" label="Lines printed" value={form.lines.count} min={1} max={200} step={1} onSet={(n) => paper(setLineCount(form, n))} />}
              {!fill && (
                <>
                  <Num name="page-left" label="Left margin (mm)" value={form.left} max={100} onSet={(n) => paper(patchPage(form, { left: n }))} />
                  <Num name="page-top" label="Top margin (mm)" value={form.top} max={100} onSet={(n) => paper(patchPage(form, { top: n }))} />
                </>
              )}
            </div>
            <label className="pg-check">
              <input type="checkbox" data-page-field="one-page" checked={!form.flows} onChange={(e) => paper(patchPage(form, e.target.checked ? { flows: undefined, fillA4: true, fitGrown: true, fitSlack: form.fitSlack ?? 4 } : { flows: true, fitGrown: undefined }))} /> Fit on one page
              (not ticked: runs over as many pages as it needs)
            </label>
            {!form.flows && <Num name="spare" label="Space kept spare (mm)" value={form.fitSlack ?? 0} max={100} onSet={(n) => paper(patchPage(form, { fitSlack: n || undefined }))} />}
            <div className={`text-xs mt-2 ${letters < 7 ? "text-danger" : "text-muted"}`} data-section="page-letters">
              Prints at {Math.round(print.scale * 100)}% size; its smallest letters are {letters} pt{letters < 7 ? ", which is hard to read. Use fewer or lower rows, or let it run over more pages." : "."}
            </div>
          </fieldset>

          <fieldset>
            <legend>Save</legend>
            <div className="text-xs text-muted" data-section="page-changes">
              {dirty ? `${changes.length} change${changes.length === 1 ? "" : "s"}, not saved yet` : "Nothing changed yet"}
            </div>
            {dirty && (
              <details className="text-xs mt-1">
                <summary>Show them</summary>
                <ul style={{ paddingLeft: 16, maxHeight: 180, overflow: "auto" }} translate="no">
                  {changes.map((c, i) => (
                    <li key={i}>
                      {c.what}: {c.before || "(none)"} → {c.after || "(none)"}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {dirty && problem && (
              <div className="text-danger text-sm mt-1" role="alert" data-section="page-problem">
                {problem}
              </div>
            )}
            <input className="input wide mt-2" placeholder="Why the page is changing" aria-label="Why the page is changing" data-page-field="reason" value={reason} onChange={(e) => setReason(e.target.value)} />
            <button className="btn btn-primary btn-sm mt-2" data-action="page-save" disabled={!dirty || !!problem || !reason.trim()} onClick={save}>
              <FiSave size={13} /> Save as a new version
            </button>
            {message && (
              <div className="text-danger text-sm mt-2" role="alert" data-section="page-message">
                {message}
              </div>
            )}
          </fieldset>
        </div>
      </div>
    </div>
  );
}
