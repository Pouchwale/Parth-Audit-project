import React, { useEffect, useState } from "react";
import { customerPortalApi } from "../../api/client";
import { CUSTOMER_NAMES_LIST } from "../../engine/customerNameDocs";

// THE GP3 MASTER PORTAL'S CUSTOMER NAMES, OFFERED IN THE CUSTOMER BOXES (engine/customerNameDocs.ts). They come from this
// system's own server (backend/customerPortal.ts): the browser never reaches the portal. They are read when a record
// opens and kept nowhere, so the next person signed in on this computer is never offered names they may not see.
// Without them the boxes are typed in as before.

const READ_AGAIN_MS = 5_000;

function useCustomerNames(): string[] {
  const [names, setNames] = useState<string[]>([]);
  useEffect(() => {
    let gone = false;
    let timer: number | undefined;
    const read = (again: boolean) => {
      customerPortalApi
        .names()
        .then((res) => {
          if (gone) return;
          setNames(res.names);
          // The very first time, the server is only now reading the portal.
          if (again && res.names.length === 0) timer = window.setTimeout(() => read(false), READ_AGAIN_MS);
        })
        .catch(() => undefined);
    };
    read(true);
    return () => {
      gone = true;
      window.clearTimeout(timer);
    };
  }, []);
  return names;
}

function NameOptions({ id, names }: { id: string; names: string[] }) {
  return (
    <datalist id={id}>
      {names.map((name) => (
        <option key={name} value={name} />
      ))}
    </datalist>
  );
}

/** The suggestion list of a record's customer boxes. */
export function CustomerNameList() {
  return <NameOptions id={CUSTOMER_NAMES_LIST} names={useCustomerNames()} />;
}

/** For a box of several lines, which cannot offer a list itself: a name picked here is handed to it. Never printed. */
export function CustomerNamePicker({ onPick }: { onPick: (name: string) => void }) {
  const names = useCustomerNames();
  const [typed, setTyped] = useState("");
  if (names.length === 0) return null;
  const listId = `${CUSTOMER_NAMES_LIST}-picker`;
  return (
    <span className="caf-screen-only no-print" data-section="customer-picker">
      <input
        className="input caf-input"
        list={listId}
        value={typed}
        placeholder="Pick a customer"
        aria-label="Pick a customer from the GP3 portal"
        onChange={(e) => {
          if (names.includes(e.target.value)) {
            onPick(e.target.value);
            setTyped("");
          } else setTyped(e.target.value);
        }}
      />
      <NameOptions id={listId} names={names} />
    </span>
  );
}
