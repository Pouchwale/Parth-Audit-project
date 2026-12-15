import React, { useState } from "react";
import { FiUser, FiX } from "react-icons/fi";
import { hrMasterRepository } from "../../data/repositories/hrMasterRepository";
import { accountWithGp3 } from "../../engine/accountGp3";
import { describePerson, searchPeople } from "../../engine/hrMaster";
import type { HrMasterPerson } from "../../types";
import type { ManagedUser } from "../../types/auth";

// PICK THE PERSON A NEW ACCOUNT IS FOR (REQUIREMENTS §414): found on HR Master Data by name or GP3 No., as the HR formats
// find one. Picking fills the full name and keeps the GP3 No. with the account. The sign-in, the password and what they
// see are still the super admin's to give, and a name can still be typed for somebody who is not on the sheet.

const SHOWN = 8;

export function PersonPicker({
  gp3No,
  accounts,
  onPick,
  onClear,
  moveFrom,
  onBringBack,
}: {
  /** §438, Add a person: a person with a removed account brings that account back instead of making a new one. */
  onBringBack?: (account: ManagedUser) => void;
  /** The GP3 No. of the person picked; "" while nobody with one is. */
  gp3No: string;
  accounts: readonly ManagedUser[];
  onPick: (person: HrMasterPerson) => void;
  onClear: () => void;
  /** §426, Reset password's GP3 sign-in: a GP3 ID another account holds may be picked; it moves to this account. */
  moveFrom?: true;
}) {
  const [query, setQuery] = useState("");
  // One more than is shown, to know that there are more.
  const found = searchPeople(query, hrMasterRepository.all(), SHOWN + 1).candidates.filter((p) => p.fullName.trim());

  if (gp3No) {
    return (
      <div className="field" data-section="person-picked">
        <label>GP3 ID</label>
        <div className="flex gap-2 items-center">
          <strong className="notranslate" translate="no" data-field="gp3-no">
            {gp3No}
          </strong>
          <button className="btn btn-ghost btn-sm" type="button" data-action="clear-person" onClick={onClear}>
            <FiX size={12} /> Choose someone else
          </button>
        </div>
        <p className="text-xs text-muted mt-1">From HR Master Data, kept with the account. Changing the full name below takes it off.</p>
      </div>
    );
  }

  return (
    <div className="field" data-section="person-picker">
      <label htmlFor="new-user-person">Find the person</label>
      <input
        id="new-user-person"
        className="input"
        data-field="person-search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Name or GP3 ID"
        autoComplete="off"
        spellCheck={false}
      />
      {found.slice(0, SHOWN).map((p) => {
        const holder = accountWithGp3(p.gp3No, accounts, (a) => a.gp3No);
        // §438: a person whose account was removed is brought back from here, with their old sign-in and access.
        const revive = !moveFrom && holder?.removedAt && onBringBack ? holder : null;
        return (
          <button
            key={p.id}
            type="button"
            className="btn btn-ghost btn-sm notranslate"
            translate="no"
            style={{ justifyContent: "flex-start", textAlign: "left", whiteSpace: "normal", width: "100%" }}
            data-action={revive ? "bring-back-person" : "pick-person"}
            data-gp3={p.gp3No}
            disabled={!!holder && !moveFrom && !revive}
            onClick={() => {
              setQuery("");
              if (revive) onBringBack!(revive);
              else onPick(p);
            }}
          >
            <FiUser size={12} /> {describePerson(p)}
            {holder && moveFrom
              ? ` (now on ${holder.removedAt ? "a removed account" : "the account"} ${holder.name}: it moves to this one)`
              : revive ? ` (has a removed account ${holder!.email}: click to bring it back)`
              : holder ? ` (${holder.removedAt ? "has a removed account: bring it back" : "already has an account"}: ${holder.name})` : !p.gp3No.trim() ? " (no GP3 ID)" : ""}
          </button>
        );
      })}
      <p className="text-xs text-muted mt-1" data-state="person-search">
        {found.length > SHOWN
          ? "There are more: type more of the name."
          : query.trim() && found.length === 0
            ? "Nobody by that name or GP3 ID on HR Master Data. You can still type the full name below."
            : "From HR Master Data. Choosing a person fills in their full name and keeps their GP3 ID; it does not make the account."}
      </p>
    </div>
  );
}
