import React from "react";
import type { DocumentDefinition } from "../../types";
import { formatDisplayDate } from "../../utils/date";

/** "Obsolete 24-06-2025" beside a format's name (REQUIREMENTS §466): its records stay to be read, no new one is started. */
export function ObsoleteTag({ doc }: { doc: Pick<DocumentDefinition, "obsoleteSince"> }) {
  if (!doc.obsoleteSince) return null;
  return (
    <span className="badge badge-Rejected" data-obsolete={doc.obsoleteSince}>
      Obsolete {formatDisplayDate(doc.obsoleteSince)}
    </span>
  );
}
