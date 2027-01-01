// THE QC FMS ITEM (REQUIREMENTS §496): the team, the tasks and each person's Done, as one company item, "qcFms",
// synced with the server like the master data (data/serverSync.ts). The server lets Kapila Barad and the super admin
// change the team and the tasks, and everybody else add or take back their own Done only (backend/storageRoutes.ts).
import { readJSONCached, writeJSON } from "../storageAdapter";
import { readFms, type QcFms } from "../../engine/qcFms";

export const QC_FMS_KEY = "qcFms";

export const qcFmsRepository = {
  get(): QcFms {
    return readFms(readJSONCached<unknown>(QC_FMS_KEY, null));
  },
  /** Stores the whole item; false when the browser could not keep it. */
  save(next: QcFms): boolean {
    return writeJSON(QC_FMS_KEY, next);
  },
};
