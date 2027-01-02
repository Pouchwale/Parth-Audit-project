# Scores API

Gives another system the scores of the people who use DCRS, as the super admin's dashboard shows them. Super admins and accounts that are switched off are left out. It only reads, and it gives nothing else: no email, no password, no document, no record.

## How it reaches an online system

DCRS runs on the plant's own network, which the internet cannot reach. So there are three parts:

1. `npm run scores-api`: a small program on the plant's PC, on port 4105 of that PC alone. It opens DCRS's database read only and answers the addresses below and no others.
2. A tunnel on the same PC (ngrok or Cloudflare Tunnel) that gives port 4105 a fixed `https://` address. Point it at 4105 only, never at DCRS's own port.
3. The online system's server, which calls that address with the secret key.

## The call

```
GET https://<the tunnel's address>/api/v1/scores
Authorization: Bearer <the secret key>
```

`X-API-Key: <the secret key>` works too. So does one link with the key in it, `https://<the tunnel's address>/api/v1/scores?key=<the secret key>`, for a system that can only be given a link; add `&month=2026-12` and the like after it. Treat that link as a password: whoever has it can read the scores. The header is safer, since addresses are often written into logs.

| Ask for | Address |
|---|---|
| This month | `/api/v1/scores` |
| A period | `/api/v1/scores?period=last-month` (`this-month`, `last-month`, `last-3-months`, `this-year`) |
| One month | `/api/v1/scores?month=2026-12` |
| From and to (up to a year) | `/api/v1/scores?from=2026-12-01&to=2026-12-15` |
| Is it running (no key) | `/health` |

## The answer

```json
{
  "generatedAt": "2027-01-01T06:30:00.000Z",
  "today": "2027-01-01",
  "period": { "key": "this-month", "from": "2027-01-01", "to": "2027-01-31" },
  "people": [
    {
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

- `score` is 0 or a minus number: 8 of 10 done is -20. `scoreText` is the same as DCRS writes it.
- `score` is `null` (and `scoreText` is `—`) when nothing has fallen due yet or the person has no document to fill. Show a dash, not 0.
- `done` is `onTime` + `late`. `pending` is not due yet and never counted.
- The worst score comes first; people without a score come last.
- `gp3No` is `null` for an account with no GP3 ID. Match people on it where it is there, since names can change.

## When it does not answer

| Status | Meaning |
|---|---|
| 400 | The period is written wrongly; `error` says how |
| 401 | The key is missing or wrong |
| 429 | More than 120 calls in a minute |
| 503 | The scores cannot be worked out just now; try again in a minute |
| No answer, or a 502 or 404 from the tunnel | The plant's PC, the program or the tunnel is off |

Keep the last good answer in the online system and show it, with its `generatedAt`, while the plant's PC is off. Asking every 5 to 15 minutes is enough: an answer is kept for one minute.

## Example (Node.js, on the online system's server)

```js
const res = await fetch(`${process.env.DCRS_SCORES_URL}/api/v1/scores`, {
  headers: { Authorization: `Bearer ${process.env.DCRS_SCORES_KEY}` },
  signal: AbortSignal.timeout(20_000),
});
if (!res.ok) throw new Error(`DCRS scores: ${res.status}`);
const { people, generatedAt } = await res.json();
```

Call it from the server, never from the page in the browser: a key in a page can be read by anybody who opens it.

## The Developer kit's addresses (§499)

The same program also answers the keys the super admin makes on DCRS's **Developer kit** page (`/developer-kit`). Each key reads only the modules ticked for it, and reads only.

| Address | Needs |
|---|---|
| `GET /api/v1/modules` | any kit key: its name and modules |
| `GET /api/v1/{module}/documents`, `/documents/{id}` | the module ticked (`qc`, `hr`, `prd`, ...) |
| `GET /api/v1/{module}/records?from=&to=&status=&documentId=&limit=&offset=` | the module ticked |
| `GET /api/v1/{module}/records/search?q=` | the module ticked |
| `GET /api/v1/{module}/records/{id}` | the module ticked |
| `GET /api/v1/people` | HR ticked: name, GP3 No., designation, department |
| `GET /api/v1/equipment` | MNT ticked |
| `GET /api/v1/scores` | Scores ticked, or the old scores key |

The key goes in `Authorization: Bearer`, `X-API-Key` or `?key=`, as above. Another module's address or thing is 404. The page's "Developer guide" button downloads the guide to hand to the other system's developer; send the key separately.

## The DCRS API (§501)

The same program also answers the DCRS API's keys (`DcrsApi…`, made in the Developer kit's "DCRS API (Send + Ask)" section) and sends their submodules to the other app, the OneDesk CRM way. Its guide for the other app's developer is `docs/dcrs-api.md`.

## Running it on the plant's PC

- `npm run scores-api`. DCRS must be running, since it starts the database.
- The key is made at the first start and kept in `backend/data/scores-api-key.txt` of the folder it runs from, which never goes to GitHub. To change it, delete the file and start the program again; the old key stops working at once.
- `SCORES_PORT` (4105), `SCORES_API_KEY` (instead of the file), `DCRS_FOLDER` (the DCRS folder whose database is read, when the program runs from another folder), `EMBEDDED_PG_PORT` (5433) and `DATABASE_URL` can be set.
- It works the scores out with the code of the folder it runs from. When the scoring rules of DCRS change, update that folder and start it again, or the two will differ.

### Starting by itself

`scripts\windows\start-scores-api.ps1` keeps the program and its ngrok tunnel running and starts again, within about 15 seconds, whichever stops. Once, in PowerShell, in the folder it runs from:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\start-scores-api.ps1 -Install -DcrsFolder "<the DCRS folder>"
Start-ScheduledTask "DCRS scores API"
```

From then on Windows starts it one minute after this account signs in, as it does DCRS. `-Stop` stops everything until the next sign-in, `-Remove` takes the task away. What it did is in `logs\watch.log`.
