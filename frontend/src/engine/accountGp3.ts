// THE GP3 NO. AN ACCOUNT IS KEPT WITH (REQUIREMENTS §414): the person's number on HR Master Data, taken when the super
// admin picks them in "Add a person". It only says whose account it is: nobody signs in with it, and it opens nothing.
//
// WITH NO IMPORTS, like engine/accountNames.ts: the server loads this file with Node's type stripping.

export const MAX_GP3_LENGTH = 30;

/** A GP3 No. as compared: "GP3.1461", "gp3 1461", "01461" and "1461" are one (as engine/hrMaster.ts sameGp3 has it). */
export function accountGp3Key(value: unknown): string {
  const key = String(value ?? "")
    .trim()
    .replace(/^gp\s*-?\s*3\s*(?:no\.?|number|#)?\s*[:#./-]?\s*/i, "")
    .replace(/\s+/g, "")
    .toUpperCase();
  return /^\d+$/.test(key) ? String(Number(key)) : key;
}

/** The GP3 No. sent with a new account: "" for none, null for something that is not one. */
export function readAccountGp3(value: unknown): string | null {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") return null;
  const gp3No = value.trim();
  if (!gp3No) return "";
  return gp3No.length <= MAX_GP3_LENGTH && /^[A-Za-z0-9 ./#:-]+$/.test(gp3No) && accountGp3Key(gp3No) ? gp3No : null;
}

/** The account already kept with this GP3 No., a removed one included (it is brought back, not made twice). */
export function accountWithGp3<T>(gp3No: unknown, accounts: readonly T[], gp3Of: (account: T) => unknown): T | undefined {
  const key = accountGp3Key(gp3No);
  return key ? accounts.find((a) => accountGp3Key(gp3Of(a)) === key) : undefined;
}
