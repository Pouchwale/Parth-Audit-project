# DCRS API: guide for the other app's developer

DCRS shares data with other apps the same way OneDesk CRM does. An app that already takes data from OneDesk CRM can take it from DCRS with almost the same code. It only has to accept the source name `dcrs`, the DCRS key and DCRS's submodule ids.

One key works two ways:

| Way | Who starts it | When to use it |
|---|---|---|
| **Send** | DCRS posts to your receiving address | Your app is on the internet and DCRS cannot be reached from it |
| **Ask** | Your app calls DCRS | Your app can reach DCRS's public address |

Both ways give exactly the same data. Everything is **read only**: nothing in DCRS can be changed or approved through a key.

## The key

- It looks like `DcrsApi` followed by 64 lowercase hex characters.
- DCRS's super admin makes it on the **Developer kit** page and hands it to you in person or through a password manager, never by chat or email.
- Keep it as a server secret. Never put it in a web page, a log or a link.
- A key can expire (30 days, 90 days, 1 year) or last until removed. A removed key stops at once.

## The submodules

| Submodule id | Module | Label | Ask at |
|---|---|---|---|
| `scores.this-month` | Scores | This month | `GET /api/v1/scores/this-month` |
| `scores.last-month` | Scores | Last month | `GET /api/v1/scores/last-month` |

The data of both is:

```json
{
  "count": 1,
  "period": { "from": "2027-01-01", "to": "2027-01-31" },
  "rows": [
    {
      "id": "GP3.0000",
      "gp3No": "GP3.0000",
      "name": "Example Person",
      "departments": [{ "code": "QC", "name": "Quality Control" }],
      "score": -20,
      "scoreText": "−20",
      "due": 10, "done": 8, "onTime": 7, "late": 1, "neverDone": 2, "pending": 3
    }
  ]
}
```

- `id` is the GP3 number, or the person's name when they have none.
- `score` is 0 or a minus number: 8 of 10 done is -20. It is `null` (and `scoreText` is `—`) when nothing has fallen due yet. Show a dash, not 0.
- `done` is `onTime` + `late`. `pending` is not due yet and never counted.
- The worst score comes first. Super admins are left out.

## Ask

Every request needs the header `X-API-Key: <key>` (`Authorization: Bearer <key>` also works). A key in the link is refused.

| Route | Answer |
|---|---|
| `GET /api/v1/me` | `{ "name", "expiresAt", "scopes": [{ "id", "access", "module", "label", "path" }] }`: only the submodules ticked on your key |
| `GET /api/v1/scores/this-month` | The data above |
| `GET /api/v1/scores/last-month` | The data above, for last month |

| Status | When |
|---|---|
| `401` | No key, or the key is wrong, expired or removed |
| `403` | The key does not have this submodule |
| `404` | No such path, or any method but GET |
| `503` | DCRS cannot answer just now; try again in a minute |

An answer is kept for one minute. Asking every 5 to 15 minutes is enough.

## Send: what you build

Make one route, for example `POST https://your-app.example.com/api/receive`, and give its **full** address to DCRS's super admin. It must be that route, never your website's home page.

1. Check `X-API-Key` **first**, before reading the body, in constant time. Missing or wrong: answer `401` and save nothing. DCRS tests this: it first sends a test message with a deliberately wrong key, and sends no data unless you answer `401` or `403`.
2. Accept a JSON body of up to 2 MB. Put no login page, CAPTCHA, bot check or redirect in front of this route. DCRS never follows a redirect.
3. Check `version` (1), `source` (`dcrs`) and `type`.
4. For a `test` message, reply as below and save nothing.
5. For a `submodule` message, save in **one database transaction**. Compare `sequence` with the last one you saved for that submodule: answer `409` if it is lower, otherwise replace the whole submodule with `data`. Rows missing from the new message are removed.
6. Reply only after the save, within 20 seconds, repeating the `id` and `revision`.
7. The same message may arrive twice. Saving it again must not make duplicates.
8. Use `400` for a bad form, `422` for figures that fail your checks, and `500` or `503` when saving failed. DCRS tries again 10 minutes later.

DCRS posts with `Content-Type: application/json`, `Accept: application/json` and `X-API-Key`. It sends 2 minutes after it starts, then every 10 minutes, and when the super admin presses **Send now**. It sends only the submodules that changed since you last confirmed them.

### Messages

Test message:

```json
{ "version": 1, "source": "dcrs", "type": "test",
  "sequence": 1767349800000, "sentAt": "2027-01-02T10:30:00.000Z", "revision": "5f2c0e9a1b7d4c3e8a6f0b1d2e3c4a5b" }
```

Data message. It holds the whole submodule as it is now, not only the changed rows:

```json
{ "version": 1, "source": "dcrs", "type": "submodule",
  "sequence": 1767349801000, "sentAt": "2027-01-02T10:30:01.000Z",
  "revision": "<sha-256 of data>",
  "submodule": { "id": "scores.this-month", "module": "Scores", "label": "This month", "access": "read" },
  "data": { "count": 1, "period": { "from": "2027-01-01", "to": "2027-01-31" }, "rows": [ { "id": "GP3.0000", "name": "Example Person", "score": -20 } ] } }
```

`sequence` only goes up, also after DCRS restarts. `revision` is the SHA-256 (hex) of the data's JSON with every object's keys in alphabetical order; the same data always has the same revision.

### The only replies that count as taken (HTTP 2xx, JSON)

| Message | Reply |
|---|---|
| `test` | `{ "ok": true, "type": "test", "revision": "<the same revision>" }` |
| `submodule` | `{ "ok": true, "id": "<the submodule id>", "revision": "<the same revision>" }` |

Anything else counts as not taken, even HTTP 200, and is sent again.

### What DCRS's page says when it does not work

| What happened | The page says |
|---|---|
| `401` or `403` to the right key | The other app refused the API key. Both apps must have the same key. |
| The wrong key was accepted | The other app accepted a wrong API key, so nothing was sent. It must answer 401. |
| The reply is a web page | This address opens a web page, not the place that receives data. |
| `404` or `405` | The other app does not take data at this address. |
| No answer | The other app did not answer in 30 seconds. |
| No `id` and `revision` in the reply | The other app did not confirm it, so it will be sent again. |

### A receiving route in Node.js (example)

```js
import crypto from "node:crypto";
import express from "express";

const app = express();
const KEY = Buffer.from(process.env.DCRS_API_KEY); // the server secret

app.post("/api/receive", (req, res, next) => {
  const given = Buffer.from(req.get("x-api-key") ?? "");
  if (given.length !== KEY.length || !crypto.timingSafeEqual(given, KEY)) return res.status(401).json({ error: "bad key" });
  next();
}, express.json({ limit: "2mb" }), async (req, res) => {
  const m = req.body;
  if (m.version !== 1 || m.source !== "dcrs") return res.status(400).json({ error: "bad form" });
  if (m.type === "test") return res.json({ ok: true, type: "test", revision: m.revision });
  if (m.type !== "submodule") return res.status(400).json({ error: "bad form" });
  // In one transaction: 409 if m.sequence is lower than the saved one; else replace the whole submodule m.submodule.id with m.data.rows.
  await saveSubmodule(m.submodule.id, m.sequence, m.data);
  res.json({ ok: true, id: m.submodule.id, revision: m.revision });
});
```

## Connecting the two apps

1. You build the receiving route and give its full address.
2. DCRS's super admin makes a key on the Developer kit page, ticks the submodules and saves your address.
3. The key is handed over in person or through a password manager.
4. You save it as a server secret and restart your app if needed.
5. The super admin presses **Send now**. The page must say **Working**.
6. Compare a few people's scores on both sides.
7. If a key is lost or leaked, the super admin makes a new one and removes the old one at once.

## Running it on the plant's PC (for DCRS's side)

- The routes and the sender are part of the Scores API program (`npm run scores-api`, `docs/scores-api.md`), on port 4105 with its tunnel.
- The sender's status port is `SCORES_CONTROL_PORT` (4106 by default). It listens on the PC alone and is never tunnelled; DCRS's server asks it for the page.
- The full keys are kept sealed in DCRS's database. They are unlocked with `backend/data/api-key-secret` of the DCRS folder, which DCRS makes at the first key. If that file is lost, no saved key can be sent: make new keys.
- The sender's state is `backend/data/api-sender-state.json` of the program's folder.
