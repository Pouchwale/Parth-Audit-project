import React, { useEffect, useState } from "react";
import { FiRefreshCw, FiUsers } from "react-icons/fi";
import { ApiError, customerPortalApi, type CustomerPortalStatus } from "../../api/client";
import { formatDisplayDateTime } from "../../utils/date";

// CUSTOMER NAMES FROM THE GP3 PORTAL — the super admin's card on Users & Access: whether the portal is set up, when its
// names were last read, what went wrong if something did, and a button to read them now (backend/customerPortal.ts).

export function CustomerPortalCard() {
  const [status, setStatus] = useState<CustomerPortalStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (call: () => Promise<CustomerPortalStatus>) => {
    setBusy(true);
    setError(null);
    try {
      setStatus(await call());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The server could not be reached.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void run(customerPortalApi.status);
  }, []);

  return (
    <div className="card mb-4" data-section="customer-portal">
      <div className="card-header">
        <h3 className="text-base font-semibold">
          <FiUsers size={14} style={{ verticalAlign: -2 }} /> Customer names from the GP3 portal
        </h3>
      </div>
      <div className="card-pad text-sm">
        <p className="text-muted mb-2">The customer boxes offer these names. Any other name can still be typed, and records already filled in do not change.</p>
        {status && (
          <p className="mb-2" data-state="customer-portal-copy">
            {status.lastGoodAt
              ? `${status.count} customer names, last read ${formatDisplayDateTime(status.lastGoodAt)} from the portal's "${status.field}" field.`
              : "No names have been read yet."}
          </p>
        )}
        {status?.problem && (
          <p className="text-danger mb-2" data-state="customer-portal-problem">
            {status.problem}
            {status.lastGoodAt ? " The names last read are still offered." : ""}
          </p>
        )}
        {error && <p className="text-danger mb-2">{error}</p>}
        <button className="btn btn-secondary btn-sm" data-action="customer-portal-refresh" disabled={busy || !status?.configured} onClick={() => void run(customerPortalApi.refresh)}>
          <FiRefreshCw size={12} /> {busy ? "Reading…" : "Read the names now"}
        </button>
      </div>
    </div>
  );
}
