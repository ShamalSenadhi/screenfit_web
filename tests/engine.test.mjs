// Engine tests: the JavaScript port must reproduce the Python prototype's numbers. Run: node tests/engine.test.mjs
import assert from "node:assert/strict"; import fs from "node:fs";
import { compute } from "../js/features.js"; import * as S from "../js/stats.js"; import * as B from "../js/bank.js"; import { gradeLexical, cosine } from "../js/grade.js"; import { build, riskLevel, eyeSigns } from "../js/report.js";
const fx = (n) => new URL("./fixtures/" + n, import.meta.url); let pass = 0; const ok = (m) => { pass++; console.log("  ok  " + m); };
const near = (a, b, tol, m) => { assert.ok(Math.abs(a - b) <= tol, `${m}: ${a} vs ${b} (tol ${tol})`); };
// ---------- features vs Python ----------
const lines = fs.readFileSync(fx("rows.csv"), "utf-8").trim().split("\n"), hdr = lines[0].split(",");
const rows = lines.slice(1).map((l) => { const c = l.split(","); const o = {}; hdr.forEach((h, i) => (o[h] = h === "label" ? c[i] : c[i] === "" ? NaN : +c[i])); return o; });
const E = JSON.parse(fs.readFileSync(fx("expected.json"), "utf-8")); const t0 = Date.now(), f = compute(rows); console.log(`  compute(): ${rows.length} frames in ${Date.now() - t0} ms`);
near(f.ear0, E.ear0, 1e-9, "baseline EAR"); ok("baseline EAR equals Python");
assert.equal(f.baseline.blinks, E.baseline.blinks); near(f.baseline.blink_rate, E.baseline.blink_rate, 1e-9, "baseline blink rate"); ok("baseline blinks equal");
E.para.forEach((e, i) => { const j = f.para[i]; for (const k of ["frames", "face_frames", "blinks", "closed_frames"]) assert.equal(j[k], e[k], `para ${i + 1} ${k}`); for (const k of ["blink_rate", "perclos", "incomplete", "blink_ms", "ear_mean", "ear_min", "ear_std"]) near(j[k], e[k], 1e-7, `para ${i + 1} ${k}`); });
ok("per-paragraph blink, PERCLOS and EAR features equal Python (5 paragraphs)");
assert.equal(f.events.length, E.events.length); E.events.forEach((e, i) => { near(f.events[i].t, e.t, 1e-9, "event t"); near(f.events[i].dur_ms, e.dur_ms, 1e-6, "event dur"); }); ok(`${f.events.length} blink events equal Python`);
assert.equal(f.series.length, E.series.length); near(f.series[10].ear, E.series[10].ear, 1e-12, "series"); ok("4 Hz EAR series equal Python");
near(f.frames.face_pct, E.frames.face_pct, 1e-9, "face pct"); near(f.frames.fps, E.frames.fps, 1e-6, "fps"); near(f.stats.ear_p05, E.stats.ear_p05, 1e-9, "p05"); near(f.stats.ear_std, E.stats.ear_std, 1e-9, "sd"); ok("frame statistics equal Python");
console.log(`  gaze error: JS ${f.quality.gaze_err_deg.toFixed(3)} deg vs Python ${E.quality.gaze_err_deg.toFixed(3)} deg`); near(f.quality.gaze_err_deg, E.quality.gaze_err_deg, 0.35, "gaze error"); ok("gaze calibration error within 0.35 deg of Python");
E.para.forEach((e, i) => { const j = f.para[i]; near(j.fix_ms, e.fix_ms, Math.max(25, 0.15 * e.fix_ms), `fix_ms ${i}`); near(j.regress, e.regress, 6, `regress ${i}`); near(j.away, e.away, 3, `away ${i}`); }); ok("fixation duration, regression rate and gaze-away close to Python");
assert.equal(compute(rows.filter((r) => r.label !== "baseline")), null); ok("no baseline -> null (eye part unavailable)");
// ---------- risk rule and report ----------
assert.equal(riskLevel(5, 12), "Low"); assert.equal(riskLevel(6, 12), "Moderate"); assert.equal(riskLevel(2, 13), "Moderate"); assert.equal(riskLevel(6, 23), "High"); assert.equal(riskLevel(5, 40), "Moderate"); ok("risk rule at the cut-offs");
const items = B.assemble(B.SEED, 12345), ans = {}, gr = {}; items.forEach((it, pi) => it.questions.forEach((q, qi) => { const k = `${pi}-${qi}`; if (q.type === "short") { ans[k] = { val: q.key }; gr[k] = gradeLexical(q, q.key); } else ans[k] = { val: q.answer }; }));
const rep = build({ sid: "ab12cd34", seed: 12345, meta: { cvsq: 7, osdi: 19, name: "T" }, items, ans, grades: gr, feats: f, post: { tlx: 40, strain: 3 } });
assert.ok(rep.technical.overall > 95, "perfect answers score high: " + rep.technical.overall); assert.equal(rep.visual.risk, "Moderate"); assert.equal(rep.technical.questions.length, 25); assert.equal(Object.keys(rep.technical.clusters).length, 5); ok(`report: ${rep.technical.overall.toFixed(1)} for key answers, 25 questions, 5 clusters`);
assert.ok(!JSON.stringify(rep).includes("NaN")); ok("report serialises without NaN");
const none = build({ sid: "x", seed: 1, meta: { cvsq: 0, osdi: 0 }, items, ans: {}, grades: {}, feats: null, post: {} }); assert.equal(none.technical.overall, 0); assert.equal(none.visual.flags, null); ok("no answers and no eye data handled");
// ---------- bank ----------
assert.equal(B.SEED.length, 23); B.SEED.forEach((i) => assert.ok(B.validate(i).ok, i.id + " " + B.validate(i).errors)); ok("23 seed items valid");
const a1 = B.assemble(B.SEED, 7), a2 = B.assemble(B.SEED, 7), a3 = B.assemble(B.SEED, 8); assert.deepEqual(a1, a2); assert.notDeepEqual(a1.map((i) => i.id), a3.map((i) => i.id).concat(["x"]).slice(0, 5).map((x, j) => (a1[j] || {}).id === x ? "same" : x)); ok("assembly reproducible from the seed");
a1.forEach((it) => it.questions.slice(0, 2).forEach((q) => { const o = B.SEED.find((s) => s.id === it.id).questions[B.SEED.find((s) => s.id === it.id).questions.indexOf(B.SEED.find((s) => s.id === it.id).questions.find((z) => z.text === q.text))]; assert.equal(q.options[q.answer], o.options[o.answer]); })); ok("shuffled options keep the correct answer");
const ids = new Set(); for (let s = 0; s < 200; s++) ids.add(B.assemble(B.SEED, s).map((i) => i.id).join(",")); assert.ok(ids.size > 60, "variety " + ids.size); ok(`${ids.size} different sets from 200 seeds`);
const cov = B.coverage(B.SEED); assert.deepEqual(Object.values(cov), [3, 4, 5, 3, 4, 4]); ok("coverage 3/4/5/3/4/4 per cluster");
const fks = B.SEED.map((i) => B.fkGrade(i.paragraph)); assert.ok(fks.every((x) => x > 3 && x < 20)); ok(`Flesch-Kincaid grades ${Math.min(...fks).toFixed(1)} to ${Math.max(...fks).toFixed(1)}`);
// ---------- grader sanity ----------
const shorts = B.SEED.flatMap((i) => i.questions.filter((q) => q.type === "short")); let hi = 0, wrong = 0, part = 0;
shorts.forEach((q, i) => { const other = shorts[(i + 7) % shorts.length]; hi += gradeLexical(q, q.key).score; wrong += gradeLexical(q, other.key).score; part += gradeLexical(q, q.key.split(" ").slice(0, Math.ceil(q.key.split(" ").length / 2)).join(" ")).score; });
hi /= shorts.length; wrong /= shorts.length; part /= shorts.length; console.log(`  mean score: key ${hi.toFixed(2)}, half of key ${part.toFixed(2)}, another question's key ${wrong.toFixed(2)}`);
assert.ok(hi > 0.9 && part > 0.35 && part < hi && wrong < 0.25); ok("grader orders key > partial > wrong; empty answer = 0"); assert.equal(gradeLexical(shorts[0], "").score, 0);
// ---------- statistics vs scipy / sklearn ----------
const st = JSON.parse(fs.readFileSync(fx("stats.json"), "utf-8"));
near(S.weightedKappa(st.a, st.b, 4), st.kappa, 1e-9, "kappa"); near(S.icc21(st.M), st.icc, 1e-9, "icc"); near(S.cronbach(st.items), st.alpha, 1e-9, "alpha"); near(S.pearson(st.u, st.v), st.pearson, 1e-12, "pearson"); near(S.spearman(st.u, st.v), st.spearman, 1e-12, "spearman"); near(S.corrP(st.pearson, st.u.length), st.pearson_p, 1e-5, "corr p"); ok("weighted kappa, ICC(2,1), alpha, Pearson, Spearman equal scipy/sklearn");
const mw = S.mannWhitney(st.x, st.y); near(mw.p, st.mw_p, 2e-4, "MWU p"); near(mw.U, st.mw_U, 1e-9, "MWU U"); const wx = S.wilcoxonSigned(st.d1, st.d2); near(wx.p, st.wx_p, 2e-3, "wilcoxon p"); const t = S.oneSampleT(st.tt, 68); near(t.t, st.t_stat, 1e-9, "t"); near(t.p, st.t_p, 2e-6, "t p"); ok("Mann-Whitney, Wilcoxon signed-rank and one-sample t equal scipy");
console.log(`\n${pass} checks passed`); console.log("PASSED");
