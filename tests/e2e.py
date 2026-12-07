"""End-to-end test in a real browser (demo data, no camera): python tests/e2e.py  (serve the folder on :8890 first)"""
import sys, time, re, os, zipfile, io, subprocess
from playwright.sync_api import sync_playwright
BASE = "http://localhost:8890/"; OUT = os.environ.get("SHOTS", "/tmp/shots"); os.makedirs(OUT, exist_ok=True); errors = []; ok = 0
def check(c, m):
    global ok
    assert c, m; ok += 1; print("  ok ", m)
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True); pg = ctx.new_page()
    not404 = []; pg.on("response", lambda r: not404.append(r.url) if r.status >= 400 and "/api/" not in r.url else None); pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None); pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(BASE + "?speed=25#/"); pg.wait_for_selector("#frm"); pg.screenshot(path=f"{OUT}/01_form.png", full_page=True)
    pg.click("button[type=submit]"); check(pg.locator(".errb").count() == 1 and "Consent is required" in pg.inner_text("#frmErr"), "form refuses to continue without consent and name")
    pg.fill("#name", "Test Person"); pg.fill("#email", "bad"); pg.check("#consent"); pg.click("button[type=submit]"); check("email" in pg.inner_text("#frmErr"), "invalid email refused")
    pg.fill("#email", "t@example.com"); pg.fill("#age", "17"); pg.click("button[type=submit]"); check("18 or over" in pg.inner_text("#frmErr"), "under-18 refused")
    pg.fill("#age", "30"); pg.fill("#field", "Computer Science"); pg.fill("#skills", "Python, SQL"); pg.check("#glasses"); pg.fill("#cvsq", "7"); pg.fill("#osdi", "19"); pg.check("input[name=cond][value='Dry eye']"); pg.select_option("#setting", "Controlled lab / supervised")
    pg.click("button[type=submit]"); pg.wait_for_selector("#bDemo"); pg.screenshot(path=f"{OUT}/02_camera.png"); check(pg.is_disabled("#bBegin"), "Begin is disabled until a camera or demo source is on")
    pg.click("#bDemo"); pg.wait_for_function("!document.querySelector('#bBegin').disabled"); pg.click("#bBegin"); pg.wait_for_selector("#stepCard")
    seen = set(); t0 = time.time(); shots = {}
    while time.time() - t0 < 120:
        h = pg.locator("#stepCard h2").first.inner_text() if pg.locator("#stepCard h2").count() else ""
        if "Post-task" in h or "Finishing" in h: break
        for key, name in [("Set-up", "03_setup"), ("Gaze calibration", "04_calib"), ("Baseline", "05_baseline"), ("Paragraph 1 of 5", "06_read"), ("Question", "07_question")]:
            if key in h and name not in shots: time.sleep(0.15); pg.screenshot(path=f"{OUT}/{name}.png"); shots[name] = 1
        if pg.locator("#qf").count():
            try:
                if pg.locator("#ans").count(): pg.fill("#ans", "a lock prevents two threads racing on shared data")
                else: pg.locator("input[name=ans]").first.check()
                pg.click("#qf button[type=submit]", timeout=500)
            except Exception: pass
        seen.add(h[:22]); time.sleep(0.12)
    check(any("calibration" in s.lower() for s in seen) and any("Baseline" in s for s in seen) and any("Paragraph 5" in s for s in seen), "all step types shown (set-up, calibration, baseline, paragraph 5)")
    pg.wait_for_selector("#pf", timeout=30000); pg.screenshot(path=f"{OUT}/08_post.png"); pg.click("#pf button[type=submit]")
    pg.wait_for_selector("text=Your results", timeout=60000); time.sleep(1); check("#/results/" in pg.url, "navigates to the results page")
    pg.screenshot(path=f"{OUT}/09_results.png", full_page=True); body = pg.inner_text("body"); check("Test Person" in body and "DEMO" in body and "never combined" in body, "results show the name, the DEMO label and the separation note")
    for tab in ["C Visual fitness", "D Fatigue trend", "EAR & frames", "Items & grading"]: pg.click(f"button[data-tab]:has-text('{tab}')"); time.sleep(0.4); pg.screenshot(path=f"{OUT}/10_{tab[0]}{tab[2:5].strip()}.png", full_page=True)
    with pg.expect_download() as d: pg.click("button[data-dl=pdf]")
    path = d.value.path(); pdf = open(path, "rb").read(); check(pdf[:5] == b"%PDF-" and len(pdf) > 8000, f"PDF downloads ({len(pdf):,} bytes)")
    open(f"{OUT}/report.pdf", "wb").write(pdf); txt = subprocess.run(["pdftotext", "-layout", f"{OUT}/report.pdf", "-"], capture_output=True, text=True).stdout
    miss = [s for s in ["Test Person", "Technical score", "Moderate risk", "EAR and frame data", "screening indicator", "Questions and answers", "DEMO DATA"] if s not in txt]; check(not miss, f"PDF text contains the name, scores, disclaimer and EAR section (missing: {miss})")
    with pg.expect_download() as d: pg.click("button[data-dl=zip]")
    z = zipfile.ZipFile(d.value.path()); names = sorted(z.namelist()); check(names == ["blink_events.csv", "ear_series.csv", "eye_by_paragraph.csv", "questions.csv", "report.pdf", "summary.csv"], "ZIP has the six files")
    summ = z.read("summary.csv").decode("utf-8-sig").splitlines(); check(len(summ) == 2 and "technical_score" in summ[0] and "blinks_total" in summ[0], f"summary CSV has {len(summ[0].split(','))} columns"); check(len(z.read("questions.csv").decode("utf-8-sig").splitlines()) == 26, "questions CSV has 25 rows")
    pg.fill("#frm", "") if False else None
    # SUS
    for i in range(10): pg.locator(f"input[name=s{i}][value='4']").check()
    pg.click("#sus button[type=submit]"); pg.wait_for_selector("text=Your usability score"); check(True, "SUS saved and scored")
    # admin pages
    for page, expect in [("overview", "Candidates screened"), ("candidates", "Export CSV"), ("report", "Candidate profile"), ("panel/c", "screening indicator"), ("content", "Approved items"), ("grading", "Weighted"), ("eye", "Blink rate"), ("fairness", "Group comparison"), ("validation", "H11"), ("settings", "Thresholds")]:
        pg.goto(BASE + f"#/admin/{page}"); pg.wait_for_selector(f"text={expect}", timeout=15000); time.sleep(0.4); pg.screenshot(path=f"{OUT}/a_{page.replace('/', '_')}.png", full_page=True); check(True, f"admin page '{page}' renders")
    pg.goto(BASE + "#/admin/candidates"); pg.wait_for_selector("tr.k"); pg.click("tr.k >> nth=0"); pg.wait_for_selector("text=Review status"); pg.select_option("#st", "reviewed"); pg.fill("#cr", "72"); pg.click("#sv"); time.sleep(0.5); pg.goto(BASE + "#/admin/candidates"); pg.wait_for_selector(".chip:has-text(\"Reviewed\")"); check(True, "review status and criterion score are saved")
    with pg.expect_download() as d: pg.click("button[data-exp=summary]")
    csv = open(d.value.path(), encoding="utf-8-sig").read().splitlines(); check(len(csv) == 2, "cohort CSV export has one data row")
    # XSS check: a malicious name must be escaped everywhere
    pg.goto(BASE + "?speed=40#/"); pg.reload(); pg.wait_for_selector("#frm"); pg.fill("#name", "<img src=x onerror=window.__xss=1>"); pg.check("#consent"); pg.click("button[type=submit]"); pg.wait_for_selector("#bDemo"); pg.click("#bDemo"); pg.wait_for_function("!document.querySelector('#bBegin').disabled"); pg.click("#bBegin")
    pg.wait_for_selector("text=Your results", timeout=120000); pg.goto(BASE + "#/admin/candidates"); pg.wait_for_selector("tr.k"); time.sleep(0.5); check(pg.evaluate("window.__xss") is None and "<img" not in pg.inner_html("tbody").replace("&lt;img", ""), "a script in the name is escaped (no XSS)")
    b.close()
bad = [e for e in errors if "Failed to load resource" not in e] + not404   # /api/* is absent on a plain static server (expected)
print("console errors:", bad[:5]); check(not bad, "no console errors"); print(f"\n{ok} checks passed"); print("PASSED")
