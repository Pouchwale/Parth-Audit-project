// THE BOXES THAT OFFER THE GP3 MASTER PORTAL'S CUSTOMER NAMES, by document id. Nothing is imported, so the server reads
// this too: a person who may see one of these documents is handed the names (backend/customerPortal.ts), nobody else.
//
// The names are only OFFERED. Nothing is written by itself, and any other name can be typed. F/MKT/01 is left out on
// purpose: every box of it is filled in by hand (REQUIREMENTS §322).

const CLEARANCE_BOXES = ["previousPoCustomerName", "newPoCustomerName"] as const;

export const CUSTOMER_NAME_BOXES: Readonly<Record<string, readonly string[]>> = {
  "disp-container-stuffing": ["customerName"],
  "prd-ink-formulation": ["partyName"],
  "prd-seaming-logbook": ["customerName"],
  "prd-cutting-logbook": ["customer"],
  "prd-rewinding-logbook": ["customerName"],
  "qc-coa-label": ["clientName"],
  "qc-coa-sleeve": ["clientName"],
  "qc-inspection-pouching": ["customerName"],
  "qc-obsolete-artwork": ["customerName"],
  "qc-minutes-of-meetings": ["clientName"],
  "qc-line-clearance-printing": CLEARANCE_BOXES,
  "qc-line-clearance-punching": CLEARANCE_BOXES,
  "qc-line-clearance-qc-machine": CLEARANCE_BOXES,
  "qc-line-clearance-qc-manual": CLEARANCE_BOXES,
  "qc-line-clearance-slitting": CLEARANCE_BOXES,
  "qc-line-clearance-sleeve-gluing": CLEARANCE_BOXES,
  "qc-line-clearance-sleeve-cutting": CLEARANCE_BOXES,
  "sys-mock-recall": ["customerName"],
  "sys-backward-trace": ["customerName"],
  "sys-forward-trace": ["customerName"],
  // Drawn by pages of their own (pages/CapaPage.tsx, components/records/ComplaintAckRecordView.tsx).
  "capa-customer-complaint": ["customerName"],
  "capa-complaint-ack": ["customerName"],
};

export const CUSTOMER_NAME_DOC_IDS: readonly string[] = Object.keys(CUSTOMER_NAME_BOXES);

/** The id of the <datalist> the boxes offer. */
export const CUSTOMER_NAMES_LIST = "portal-customer-names";

/** A document's customer boxes, each with the list it offers; undefined for a document with none. */
export function customerNameLists(docId: string): Record<string, string> | undefined {
  const boxes = Object.hasOwn(CUSTOMER_NAME_BOXES, docId) ? CUSTOMER_NAME_BOXES[docId] : undefined;
  return boxes && Object.fromEntries(boxes.map((key) => [key, CUSTOMER_NAMES_LIST]));
}
