export type UserRole = "admin" | "staff";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  /**
   * The departments whose documents this account may see — the codes of the
   * company's own master list of formats (QC, PRD, HR, MKT, …). EMPTY means
   * every department: the administrator, management, the MR and QA all work
   * across the plant, and so does an account nobody has assigned yet.
   * See engine/departmentScope.ts.
   */
  departments: string[];
}

/** A user as the administrator sees them on Users & Access (REQUIREMENTS §66). Never a password or its hash. */
export interface ManagedUser extends AuthUser {
  createdAt: string;
  /** Still on the built-in first password: only the super admin's own account can be (REQUIREMENTS §105). */
  mustChangePassword?: boolean;
  /** Waiting for a password from the super admin: nobody can sign in to it yet (§105). */
  noPasswordYet?: boolean;
  /** False for somebody who has left: they cannot sign in, and nothing of theirs is deleted. */
  active?: boolean;
  /** When they last signed in, ISO; null if they never have. */
  lastSignIn?: string | null;
  /** When the super admin removed the account (REQUIREMENTS §110), ISO; null while it is on the list. */
  removedAt?: string | null;
  /** Who removed it, by name. */
  removedBy?: string | null;
  /** The sign-in it gave up to another account (a rename's "Replace it"), or null. */
  signInGivenUp?: string | null;
  /** The sign-ins it had before it was renamed. */
  formerSignIns?: string[];
  /** The person's GP3 No., when they were picked from HR Master Data (REQUIREMENTS §414). */
  gp3No?: string;
  /** The person's own week off (REQUIREMENTS §436): 0 to 6 their day (0 = Sunday), -1 no week off, null the plant's day. */
  weekOffDay?: number | null;
}
