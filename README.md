# ScreenFit Web

Dual-purpose candidate screening as a **static web app** (no Streamlit, no framework, no build step):
a 19-minute technical quiz interview, an optional webcam check of eye behaviour (EAR, blinks, PERCLOS, gaze) that runs **inside the browser**, a questionnaire-based visual-fatigue indicator (CVS-Q + OSDI), and a staff dashboard in the style of the proposal (panels A-F, cohort overview, item bank, grading review, eye analytics, fairness and audit, research validation, settings). Technical and visual results are never combined; no video is ever recorded or stored.

## Run it
```bash
npx serve .            # or:  python3 -m http.server 8080
# open http://localhost:8080  (camera works on localhost and on https)
```
* Candidate: `/#/`   Staff: `/#/admin/overview`   (button "Staff sign in")
* **No webcam?** On the camera page press *Try with demo data*. Synthetic eye numbers are generated and every screen, CSV and PDF is marked **DEMO**; demo sessions are excluded from cohort statistics once real ones exist.
* Fast test clock: add `?speed=25` to the URL (the interview runs 25x faster; for testing only).

## Deploy on Vercel (free)
1. Push this folder to a GitHub repository.
2. Vercel -> *Add New -> Project* -> import the repo. Framework preset **Other**, no build command, output directory = the root (leave empty).
3. Open the URL. That is all for **local mode**: finished sessions stay in the candidate's own browser (IndexedDB), and the staff pages show the sessions stored in *that* browser.

### Collect sessions from many candidates (optional remote store)
1. In the Vercel project: *Storage -> Marketplace -> Upstash Redis* (free tier). It adds `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (or `KV_REST_API_*`).
2. Add the environment variable `ADMIN_PASSWORD` (a long passphrase).
3. Redeploy. The staff pages now ask for the password; candidates' finished sessions are also saved to Redis; the staff dashboard lists them from any device. Update the consent text if you do this, because personal data then sits on a server.

### Optional LLM grading
Set `LLM_API_KEY` (and optionally `LLM_BASE_URL`, `LLM_MODEL`; defaults to a Groq OpenAI-compatible endpoint). The function `/api/grade` is then available; the browser falls back to its own grader on any failure. Without a key everything still works with the built-in grader.

### Hardening (recommended)
`vercel.json` sets security headers (camera allowed for this origin only). You can add a Content-Security-Policy; MediaPipe needs `script-src 'self' https://cdn.jsdelivr.net 'wasm-unsafe-eval'`, `connect-src 'self' https://cdn.jsdelivr.net https://storage.googleapis.com`, `worker-src 'self' blob:`, `media-src 'self' blob:`. Test the camera after adding it.

## What is where
```
index.html  css/app.css  vercel.json
js/   main.js (router)  eye.js (camera + demo)  features.js (port of features.py)  report.js  grade.js  bank.js + seed.js (23 items)
      stats.js  export.js (CSV, ZIP, PDF)  store.js (IndexedDB + optional remote)  charts.js
      pages/candidate.js  pages/admin.js  pages/report_view.js
api/  config.js  login.js  sessions.js  grade.js  _lib.js        (optional Vercel functions)
vendor/ jspdf, jszip (bundled so nothing but MediaPipe is loaded from a CDN)
tests/ engine.test.mjs  api.test.mjs  e2e.py
```

## Tests
```bash
node tests/engine.test.mjs    # JavaScript features/report/stats equal the Python prototype and scipy/sklearn
node tests/api.test.mjs       # serverless functions against a fake Upstash server
python3 tests/e2e.py          # real browser, demo data: form, interview, results, PDF, ZIP, CSV, all staff pages, XSS check
                              # (serve the folder on :8890 first:  python3 -m http.server 8890)
```

## Differences from the Python prototype (read before relying on results)
* **Grader:** the browser grader is TF-IDF cosine + keyword evidence, not the bge-small sentence-embedding model. Its agreement with human graders is exactly what hypothesis H2 tests; use *Grading review* to measure it. `/api/grade` can use an LLM instead.
* **Random sets:** seeded and reproducible *within this app*; the seed does not reproduce the Python prototype's sets (different generator).
* **Camera path:** the MediaPipe code is the same as the Python prototype's browser component, but it loads from jsDelivr/Google storage and needs a real camera, so it is not exercised by the automated tests (demo mode is).
* **Flesch-Kincaid** uses a heuristic syllable counter (correlation 0.96 with textstat, up to 1.4 grades apart). The 23 seed items span roughly grade 6.4 to 14.2, so the H1 target (spread within a set at most 1 grade) is **not** met by the current bank.
* **PDF** uses built-in fonts: characters outside Latin-1 show as "?" in the PDF; CSV files keep full Unicode.
* **Research page** gives exploratory statistics with normal approximations; do the final analysis offline from the CSV exports.
* Local mode shares nothing between devices. Use the remote store for a multi-device study.
