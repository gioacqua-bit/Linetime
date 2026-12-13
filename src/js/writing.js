/*
 * Linetime — writing aids for the piece's text: the highlight of the current
 * paragraph, typewriter scrolling in focus mode, and the spelling and
 * vocabulary check.
 * Copyright (C) 2026 The Linetime authors
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * This program is free software: you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation, either version 3 of the License, or (at your option)
 * any later version. See the LICENSE file for details.
 *
 * A text box can't style parts of its text, so a "backdrop" behind it holds a
 * copy of the text, one element per paragraph, with the same font, size,
 * padding and width. The text in the copy is transparent; the copy draws only
 * the highlight band and the underlines, and gives the position of the
 * paragraph and of the cursor for typewriter scrolling. This file shares
 * app.js's globals.
 */
"use strict";

/* ---------- preferences (for every project, on this computer) ---------- */
const WPREF_KEY = "linetime-writing";
const wprefs = {highlight: true, typewriter: true, spell: true};
try { Object.assign(wprefs, JSON.parse(localStorage.getItem(WPREF_KEY) || "{}")); } catch (e) {}
function saveWprefs(){ try { localStorage.setItem(WPREF_KEY, JSON.stringify(wprefs)); } catch (e) {} applyWprefs(); }
function applyWprefs(){
  const ta = $("f-text");
  ta.spellcheck = !wprefs.spell;   // the system checker only when Linetime's own check is off
  document.body.classList.toggle("tw", wprefs.typewriter);
  if (!wprefs.spell) { known.clear(); }
  syncBackdrop(true); scheduleCheck(0);
}
const SPELL_LANGS = [["en", "English (US)"], ["it", "Italiano"], ["es", "Español"]];
const spellLang = () => (cur && SPELL_LANGS.some(l => l[0] === cur.meta.spellLang)) ? cur.meta.spellLang : "en";

/* ---------- the backdrop ---------- */
const BD = {lines: [], els: [], styleKey: "", fence: [], active: -1};
const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function bdCopyStyle(){
  const ta = $("f-text"), cs = getComputedStyle(ta), inner = $("bd-inner"), bd = $("backdrop");
  const props = ["paddingTop","paddingRight","paddingBottom","paddingLeft","fontFamily","fontSize","fontWeight","fontStyle","lineHeight","letterSpacing","wordSpacing","tabSize","textIndent","fontFeatureSettings","fontVariantLigatures","fontKerning","textRendering","direction"];
  const key = props.map(p => cs[p]).join("|") + "|" + ta.clientWidth + "|" + ta.clientHeight + "|" + ta.offsetLeft + "|" + ta.offsetTop;
  if (key === BD.styleKey) return false;
  BD.styleKey = key;
  props.forEach(p => inner.style[p] = cs[p]);
  bd.style.left = ta.offsetLeft + "px"; bd.style.top = ta.offsetTop + "px";
  bd.style.width = ta.clientWidth + "px"; bd.style.height = ta.clientHeight + "px";
  inner.style.width = ta.clientWidth + "px";
  return true;
}
/* Code fences: words inside them are not checked. */
function fences(lines){
  const out = new Array(lines.length); let open = false;
  lines.forEach((l, i) => { const f = /^\s{0,3}(```|~~~)/.test(l); out[i] = open || f; if (f) open = !open; });
  return out;
}
function renderLine(el, i){
  const text = BD.lines[i];
  el.textContent = "";
  if (!text) { el.append(document.createElement("br")); el._marks = ""; return; }
  const marks = wprefs.spell && draft ? lineMarks(i) : [];
  el._marks = marks.map(m => m.s + ":" + m.e + m.kind).join(",");
  let pos = 0;
  for (const m of marks) {
    if (m.s > pos) el.append(document.createTextNode(text.slice(pos, m.s)));
    const sp = document.createElement("span"); sp.className = m.kind === "vocab" ? "sp-voc" : "sp-bad";
    sp.dataset.s = m.s; sp.dataset.e = m.e; sp.textContent = text.slice(m.s, m.e); el.append(sp); pos = m.e;
  }
  if (pos < text.length) el.append(document.createTextNode(text.slice(pos)));
}
/* Brings the copy up to date with the text box, re-rendering only the paragraphs that changed. */
function syncBackdrop(force){
  const ta = $("f-text"), inner = $("bd-inner");
  if (!draft || mode !== "edit") { $("backdrop").hidden = true; return; }
  $("backdrop").hidden = false;
  const restyled = bdCopyStyle();
  const lines = ta.value.split("\n");
  if (force || restyled) { BD.lines = []; BD.els = []; inner.querySelectorAll(".bl").forEach(e => e.remove()); }
  const prev = BD.lines;
  let a = 0; while (a < prev.length && a < lines.length && prev[a] === lines[a]) a++;
  let b = 0; while (b < prev.length - a && b < lines.length - a && prev[prev.length - 1 - b] === lines[lines.length - 1 - b]) b++;
  const removed = BD.els.splice(a, prev.length - a - b), next = BD.els[a] || $("bd-band");
  removed.forEach(e => e.remove());
  BD.lines = lines; BD.fence = fences(lines);
  const added = [];
  for (let i = a; i < lines.length - b; i++) { const el = document.createElement("div"); el.className = "bl"; added.push(el); }
  BD.els.splice(a, 0, ...added);
  added.forEach((el, k) => { inner.insertBefore(el, next); renderLine(el, a + k); });
  syncScroll(); syncBand();
}
function syncScroll(){ $("bd-inner").style.transform = `translateY(${-$("f-text").scrollTop}px)`; }
function caretLine(ta){ const v = ta.value, s = ta.selectionStart; let n = 0; for (let i = v.indexOf("\n"); i !== -1 && i < s; i = v.indexOf("\n", i + 1)) n++; return n; }
function lineStart(i){ let o = 0; for (let k = 0; k < i; k++) o += BD.lines[k].length + 1; return o; }
function syncBand(){
  const ta = $("f-text"), band = $("bd-band");
  if (!draft || mode !== "edit" || !BD.els.length) { band.hidden = true; return; }
  const li = caretLine(ta); BD.active = li;
  const multi = ta.selectionEnd > ta.selectionStart && ta.value.slice(ta.selectionStart, ta.selectionEnd).includes("\n");
  const show = wprefs.highlight && document.activeElement === ta && !multi;
  band.hidden = !show;
  if (!show) return;
  const el = BD.els[li]; if (!el) { band.hidden = true; return; }
  const cs = getComputedStyle($("bd-inner")), pl = parseFloat(cs.paddingLeft), pr = parseFloat(cs.paddingRight);
  band.style.top = (el.offsetTop - 3) + "px"; band.style.height = (el.offsetHeight + 6) + "px";
  band.style.left = Math.max(pl - 12, 2) + "px"; band.style.width = ($("bd-inner").clientWidth - pl - pr + 24) + "px";
}
/* The cursor's position from the top of the text, measured on the copy. */
function caretY(ta){
  const li = caretLine(ta), el = BD.els[li]; if (!el) return null;
  let off = ta.selectionStart - lineStart(li);
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let node;
  while ((node = walker.nextNode())) {
    if (off <= node.length) { const r = document.createRange(); r.setStart(node, off); r.setEnd(node, off); const rects = r.getClientRects(), rect = rects[rects.length - 1] || r.getBoundingClientRect();
      if (rect && rect.height) return rect.top - $("bd-inner").getBoundingClientRect().top + rect.height / 2; break; }
    off -= node.length;
  }
  return el.offsetTop + el.offsetHeight / 2;
}

/* ---------- typewriter scrolling (focus mode) ---------- */
let twPaused = false, mouseSel = false;
const typewriterOn = () => wprefs.typewriter && document.body.classList.contains("focus") && mode === "edit" && !!draft;
function typewriter(smooth){
  if (!typewriterOn() || twPaused || mouseSel) return;
  const ta = $("f-text"); if (document.activeElement !== ta) return;
  const y = caretY(ta); if (y == null) return;
  const top = Math.max(0, Math.round(y - ta.clientHeight * 0.42));
  if (Math.abs(top - ta.scrollTop) < 2) return;
  if (smooth && !reduceMotion()) ta.scrollTo({top, behavior: "smooth"}); else ta.scrollTop = top;
}

/* ---------- spelling: the worker ---------- */
let spellWorker = null, spellLoaded = null, spellReady = false, spellFailed = "", reqId = 0;
const reqs = new Map(), known = new Map();
function workerURL(){
  const inl = document.getElementById("lt-spell-worker");
  if (inl) return URL.createObjectURL(new Blob([inl.textContent], {type: "text/javascript"}));
  return "js/spell-worker.js";
}
async function dictBytes(lang, ext){
  const inl = document.getElementById(`lt-dict-${lang}-${ext}`);
  if (inl) {   // the single-file browser build carries the dictionaries gzipped, as base64
    const bin = Uint8Array.from(atob(inl.textContent.trim()), c => c.charCodeAt(0));
    if (typeof DecompressionStream !== "function") throw new Error("this browser can’t unpack the dictionaries");
    return await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  }
  const r = await fetch(`dict/${lang}/index.${ext}`); if (!r.ok) throw new Error(`dict/${lang}/index.${ext} is missing`);
  return await r.arrayBuffer();
}
function ask_(msg){
  return new Promise((res, rej) => { const id = ++reqId; reqs.set(id, {res, rej}); spellWorker.postMessage({...msg, id}); });
}
function loadSpell(lang){
  spellReady = false; known.clear(); wordsSig = "";
  spellLoaded = (async () => {
    try {
      if (!spellWorker) {
        spellWorker = new Worker(workerURL());
        spellWorker.onmessage = e => {
          const m = e.data;
          if (m.t === "loaded") { const r = reqs.get("load"); reqs.delete("load"); r && r.res(); return; }
          const r = reqs.get(m.id); if (!r) { if (m.t === "error" && reqs.has("load")) { reqs.get("load").rej(new Error(m.message)); reqs.delete("load"); } return; }
          reqs.delete(m.id); if (m.t === "error") r.rej(new Error(m.message)); else r.res(m);
        };
        spellWorker.onerror = e => { spellFailed = e.message || "the spelling worker stopped"; };
      }
      const [aff, dic] = await Promise.all([dictBytes(lang, "aff"), dictBytes(lang, "dic")]);
      await new Promise((res, rej) => { reqs.set("load", {res, rej}); spellWorker.postMessage({t: "load", lang, aff, dic}, [aff, dic]); });
      spellReady = true; spellFailed = ""; BD.loadedLang = lang;
      await pushWords();
      return true;
    } catch (err) {
      spellFailed = err.message || String(err);
      toast(`The spelling check isn’t available: ${spellFailed}.`);
      return false;
    }
  })();
  return spellLoaded;
}

/* ---------- spelling: the project's words ---------- */
let projDict = [], vocab = [], wordsSig = "", spellFiles = {dict: null, vocab: null};
const SPELL_WORD_RE = /[\p{L}\p{M}](?:[\p{L}\p{M}]|['’](?=[\p{L}\p{M}]))*/gu;
function parseVocab(text){
  const out = [];
  for (let line of (text || "").split("\n")) {
    line = line.replace(/^\s*(?:[-*+]|\d+\.)\s+/, "").trim();
    if (!line || line.startsWith("#")) continue;
    const m = line.split(/\s*(?:←|<-)\s*/); if (m.length < 2 || !m[0]) continue;
    const prefer = m[0].trim();
    m.slice(1).join(",").split(",").map(s => s.trim()).filter(Boolean).forEach(avoid => { if (avoid !== prefer) out.push({avoid, prefer}); });
  }
  return out.sort((a, b) => b.avoid.length - a.avoid.length);
}
function personalWords(){
  const set = new Set(projDict);
  const add = s => { for (const w of (s || "").match(SPELL_WORD_RE) || []) set.add(w.replace(/’/g, "'")); };
  if (typeof ENT !== "undefined") for (const k of ["characters", "world"]) ENT[k].items.forEach(i => add(i.name));
  vocab.forEach(v => add(v.prefer));
  threads().forEach(t => add(t.title));
  return [...set].filter(w => w.length > 1).sort();
}
async function pushWords(){
  if (!spellReady) return;
  const ws = personalWords(), s = ws.join("\n");
  if (s === wordsSig) return;
  wordsSig = s; known.clear();
  await ask_({t: "words", words: ws});
}
async function readSpellFiles(){
  if (!cur) return;
  let d = null, v = null;
  try { d = await cur.impl.readRoot("dictionary.txt"); } catch (e) {}
  try { v = await cur.impl.readRoot("vocabulary.md"); } catch (e) {}
  if (d === spellFiles.dict && v === spellFiles.vocab) return false;
  spellFiles = {dict: d, vocab: v};
  projDict = (d || "").split("\n").map(s => s.trim()).filter(s => s && !s.startsWith("#"));
  vocab = parseVocab(v);
  return true;
}
const ignoreKey = () => bibleOpen ? "@bible" : activeId;
const ignored = () => new Set(((cur && cur.meta.spellIgnore) || {})[ignoreKey()] || []);

/* ---------- spelling: marks ---------- */
function skipRanges(text){
  const r = [], add = re => { for (const m of text.matchAll(re)) r.push([m.index, m.index + m[0].length]); };
  add(/`[^`]*`/g); add(/https?:\/\/\S+|www\.\S+/g); add(/\]\([^)]*\)/g); add(/<[^>\n]+>/g); add(/\S+@\S+\.\S+/g); add(/\{[^}\n]*\}/g);
  return r;
}
function tokens(text, i){
  if (BD.fence[i]) return [];
  const skip = skipRanges(text), out = [];
  for (const m of text.matchAll(SPELL_WORD_RE)) {
    const s = m.index, e = s + m[0].length, w = m[0];
    if (skip.some(([a, b]) => s < b && e > a)) continue;
    if (/[\d_]/.test(text[s - 1] || "") || /[\d_]/.test(text[e] || "")) continue;
    if (w.length < 2) continue;
    if (w.length <= 4 && w === w.toUpperCase() && w !== w.toLowerCase()) continue;   // short abbreviations
    out.push({s, e, w: w.replace(/’/g, "'")});
  }
  return out;
}
const isWordChar = c => !!c && /[\p{L}\p{M}\d]/u.test(c);
function vocabMarks(text){
  const out = [];
  for (const v of vocab) {
    let from = 0, k;
    while ((k = text.indexOf(v.avoid, from)) !== -1) {
      const e = k + v.avoid.length;
      if (!isWordChar(text[k - 1]) && !isWordChar(text[e]) && !out.some(o => k < o.e && e > o.s)) out.push({s: k, e, kind: "vocab", prefer: v.prefer, word: v.avoid});
      from = e;
    }
  }
  return out;
}
let lastInput = 0;
function lineMarks(i, all){
  const text = BD.lines[i]; if (!text || !spellReady) return [];
  const vm = vocabMarks(text), ig = ignored(), ta = $("f-text");
  // the word being typed is not marked until the typing stops
  const typing = !all && document.activeElement === ta && i === BD.active && Date.now() - lastInput < 1500 ? ta.selectionStart - lineStart(i) : -1;
  const sm = tokens(text, i).filter(t => known.get(t.w) === false && !ig.has(t.w) && !(typing >= t.s && typing <= t.e)
    && !vm.some(v => t.s < v.e && t.e > v.s)).map(t => ({s: t.s, e: t.e, kind: "spell", word: t.w}));
  return [...vm, ...sm].sort((a, b) => a.s - b.s);
}
function visibleLines(){
  const ta = $("f-text"), top = ta.scrollTop - 300, bot = ta.scrollTop + ta.clientHeight + 300, out = [];
  let lo = 0, hi = BD.els.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1, el = BD.els[mid]; if (el.offsetTop + el.offsetHeight < top) lo = mid + 1; else hi = mid; }
  for (let i = lo; i < BD.els.length; i++) { const el = BD.els[i]; if (el.offsetTop > bot) break; out.push(i); }
  if (BD.active >= 0 && !out.includes(BD.active)) out.push(BD.active);
  return out;
}
let checkTimer = null, checking = false;
function scheduleCheck(delay = 250){ clearTimeout(checkTimer); checkTimer = setTimeout(runCheck, delay); }
async function runCheck(){
  if (!draft || mode !== "edit" || !wprefs.spell) return;
  if (!spellLoaded || BD.loadedLang !== spellLang()) { if (!spellLoaded || (spellReady && BD.loadedLang !== spellLang())) loadSpell(spellLang()); }
  if (!(await spellLoaded) || checking) return;
  checking = true;
  try {
    await pushWords();
    const vis = visibleLines(), need = new Set();
    vis.forEach(i => tokens(BD.lines[i] || "", i).forEach(t => { if (!known.has(t.w)) need.add(t.w); }));
    if (need.size) {
      const list = [...need], r = await ask_({t: "check", words: list}), bad = new Set(r.bad);
      list.forEach(w => known.set(w, !bad.has(w)));
    }
    for (const i of vis) { const el = BD.els[i]; if (!el) continue; const sig = lineMarks(i).map(m => m.s + ":" + m.e + m.kind).join(","); if (sig !== el._marks) renderLine(el, i); }
  } catch (e) { /* the next edit tries again */ }
  finally { checking = false; }
}

/* ---------- the menu on a marked word ---------- */
function closeSpellMenu(){ const m = $("spmenu"); if (m) m.remove(); }
async function openSpellMenu(li, mark){
  closeSpellMenu();
  const el = BD.els[li], sp = el && el.querySelector(`span[data-s="${mark.s}"]`); if (!sp) return;
  const r = sp.getBoundingClientRect(), side = $("side").getBoundingClientRect();
  const menu = document.createElement("div"); menu.id = "spmenu"; menu.className = "spmenu"; menu.setAttribute("role", "menu");
  menu.style.left = Math.min(Math.max(r.left - side.left, 8), side.width - 268) + "px"; menu.style.top = (r.bottom - side.top + 6) + "px";
  if (mark.kind === "vocab") menu.innerHTML = `<div class="sph">The project prefers “${esc(mark.prefer)}”.</div><button role="menuitem" data-rep="${esc(mark.prefer)}">Use “${esc(mark.prefer)}”</button>`;
  else menu.innerHTML = `<div class="sph">Not in the ${esc((SPELL_LANGS.find(l => l[0] === spellLang()) || [, ""])[1])} dictionary</div><div class="sugs"><span class="hint">Looking for suggestions…</span></div><hr>
    <button role="menuitem" data-spa="add">Add to the project dictionary</button><button role="menuitem" data-spa="ignore">Ignore in this ${bibleOpen ? "story bible" : "piece"}</button>`;
  menu._mark = mark; menu._line = li;
  $("side").append(menu);
  if (mark.kind === "spell") {
    try {
      const res = await ask_({t: "suggest", word: mark.word});
      const box = menu.querySelector(".sugs"); if (!box || !menu.isConnected) return;
      box.innerHTML = res.list.length ? res.list.map(s => `<button role="menuitem" data-rep="${esc(s)}">${esc(s)}</button>`).join("") : `<span class="hint">No suggestions</span>`;
    } catch (e) { const box = menu.querySelector(".sugs"); if (box) box.innerHTML = `<span class="hint">No suggestions</span>`; }
  }
}
function markAtCaret(){
  const ta = $("f-text"); if (ta.selectionEnd !== ta.selectionStart) return null;
  const li = caretLine(ta), off = ta.selectionStart - lineStart(li), el = BD.els[li]; if (!el) return null;
  for (const sp of el.querySelectorAll("span[data-s]")) {
    const s = +sp.dataset.s, e = +sp.dataset.e;
    if (off >= s && off <= e) { const m = lineMarks(li, true).find(x => x.s === s && x.e === e); if (m) return {li, m}; }
  }
  return null;
}
async function addToDictionary(word){
  const text = (spellFiles.dict || "").replace(/\s*$/, "");
  const next = (text ? text + "\n" : "") + word + "\n";
  try { await cur.impl.saveRoot("dictionary.txt", next); } catch (e) { toast(errText(e)); return; }
  spellFiles.dict = next; projDict.push(word); await pushWords(); syncBackdrop(true); scheduleCheck(0);
  toast(`“${word}” added to dictionary.txt`);
}
async function ignoreHere(word){
  const m = cur.meta; m.spellIgnore = m.spellIgnore || {};
  const k = ignoreKey(), list = new Set(m.spellIgnore[k] || []); list.add(word); m.spellIgnore[k] = [...list].sort();
  await saveMeta(); syncBackdrop(true);
}
function replaceRange(s, e, text){
  const ta = $("f-text"); ta.focus(); ta.setSelectionRange(s, e);
  if (!document.execCommand || !document.execCommand("insertText", false, text)) { ta.setRangeText(text, s, e, "end"); ta.dispatchEvent(new Event("input", {bubbles: true})); }
}

/* ---------- whole-project check ---------- */
async function checkProject(){
  if (!cur) return;
  if (!(await spellLoaded) && !(await loadSpell(spellLang()))) return;
  await readSpellFiles(); await pushWords();
  const live = p => (draft && !bibleOpen && p.id === activeId) ? {...p, ...draft} : p;
  const list = pieces.map(live), per = [], all = new Set();
  const ig = (cur.meta.spellIgnore || {});
  for (const p of list) {
    const lines = (p.text || "").split("\n"), fz = fences(lines), items = new Map(); let off = 0;
    const saveF = BD.fence; BD.fence = fz;
    lines.forEach((t, i) => {
      for (const v of vocabMarks(t)) { const k = "v:" + v.word; if (!items.has(k)) items.set(k, {kind: "vocab", word: v.word, prefer: v.prefer, at: off + v.s, end: off + v.e, n: 0}); items.get(k).n++; }
      for (const tk of tokens(t, i)) { all.add(tk.w); const k = "s:" + tk.w; if (!items.has(k)) items.set(k, {kind: "spell", word: tk.w, at: off + tk.s, end: off + tk.e, n: 0, vs: vocabMarks(t).some(v => tk.s < v.e && tk.e > v.s)}); items.get(k).n++; }
      off += t.length + 1;
    });
    BD.fence = saveF;
    per.push({p, items: [...items.values()]});
  }
  const need = [...all].filter(w => !known.has(w));
  for (let i = 0; i < need.length; i += 4000) { const chunk = need.slice(i, i + 4000), r = await ask_({t: "check", words: chunk}), bad = new Set(r.bad); chunk.forEach(w => known.set(w, !bad.has(w))); }
  const rows = per.map(({p, items}) => ({p, items: items.filter(it => it.kind === "vocab" || (!it.vs && known.get(it.word) === false && !(ig[p.id] || []).includes(it.word)))})).filter(x => x.items.length);
  const total = rows.reduce((a, r) => a + r.items.length, 0), lang = (SPELL_LANGS.find(l => l[0] === spellLang()) || [, ""])[1];
  const m = openModal(`<h3>Spelling and vocabulary</h3>
    <p class="hint" style="margin-top:-4px">${total ? `${total} word${total > 1 ? "s" : ""} to look at in ${rows.length} piece${rows.length > 1 ? "s" : ""}.` : "Nothing to correct."} Dictionary: ${esc(lang)}${projDict.length ? `, plus ${projDict.length} word${projDict.length > 1 ? "s" : ""} in dictionary.txt` : ""}${vocab.length ? `; ${vocab.length} form${vocab.length > 1 ? "s" : ""} to avoid in vocabulary.md` : ""}.</p>
    <div class="spreport">${rows.map(({p, items}) => `<div class="sprow"><div class="spt">${esc(p.title || "Untitled")}</div><div class="spw">${items.map(it => `<button class="chip ${it.kind === "vocab" ? "voc" : "bad"}" data-go="${esc(p.id)}" data-at="${it.at}" data-end="${it.end}" title="${it.kind === "vocab" ? esc(`Prefer “${it.prefer}”`) : "Not in the dictionary"}">${esc(it.word)}${it.n > 1 ? ` <small>×${it.n}</small>` : ""}</button>`).join("")}</div></div>`).join("")}</div>
    <div class="row"><button class="btn primary" data-x="close">Close</button></div>`, true);
  m.el.querySelector("[data-x=close]").onclick = () => m.close();
  m.el.addEventListener("click", async e => {
    const b = e.target.closest("[data-go]"); if (!b) return;
    m.close();
    if (activeId !== b.dataset.go || bibleOpen) await openSide(b.dataset.go);
    if (activeId !== b.dataset.go) return;
    if (mode !== "edit") setMode("edit");
    const ta = $("f-text"); ta.focus(); ta.setSelectionRange(+b.dataset.at, +b.dataset.end);
    syncBackdrop(); const y = caretY(ta); if (y != null) ta.scrollTop = Math.max(0, y - ta.clientHeight * 0.4);
    syncScroll(); scheduleCheck(0);
  });
}

/* ---------- hooks used by app.js ---------- */
function writingLoaded(){ closeSpellMenu(); syncBackdrop(true); scheduleCheck(60); }        // a piece or the bible was loaded
function writingModeChanged(){ closeSpellMenu(); syncBackdrop(true); scheduleCheck(60); }
async function writingProjectOpened(){
  known.clear(); spellFiles = {dict: null, vocab: null}; projDict = []; vocab = []; wordsSig = "";
  if (!cur) return;
  await readSpellFiles();
  if (wprefs.spell && (!spellLoaded || BD.loadedLang !== spellLang())) loadSpell(spellLang());
  else pushWords();
}
async function writingRescan(){ if (cur && await readSpellFiles()) { await pushWords(); syncBackdrop(true); scheduleCheck(0); } }
function writingLangChanged(){ if (wprefs.spell) loadSpell(spellLang()).then(() => { syncBackdrop(true); scheduleCheck(0); }); }

/* ---------- events ---------- */
{
  const ta = $("f-text");
  ta.placeholder = "Click to write. Markdown-friendly.";
  ta.addEventListener("input", () => { closeSpellMenu(); twPaused = false; lastInput = Date.now(); setTimeout(() => scheduleCheck(0), 1600); syncBackdrop(); typewriter(false); scheduleCheck(); });
  ta.addEventListener("scroll", () => { syncScroll(); scheduleCheck(150); });
  ta.addEventListener("focus", () => { syncBand(); });
  ta.addEventListener("blur", () => { syncBand(); });
  ta.addEventListener("keydown", e => {
    if (e.key === "Escape" && $("spmenu")) { e.stopPropagation(); e.preventDefault(); closeSpellMenu(); return; }
    if (/^(Arrow|Page|Home|End)/.test(e.key) || e.key === "Enter") twPaused = false;
  });
  ta.addEventListener("wheel", () => { if (typewriterOn()) twPaused = true; }, {passive: true});
  ta.addEventListener("pointerdown", () => { mouseSel = true; closeSpellMenu(); });
  window.addEventListener("pointerup", () => {
    if (!mouseSel) return; mouseSel = false;
    if (document.activeElement !== ta) return;
    twPaused = false; syncBand(); typewriter(true);
    const hit = wprefs.spell && markAtCaret(); if (hit) openSpellMenu(hit.li, hit.m);
  });
  document.addEventListener("selectionchange", () => { if (document.activeElement === ta) { const li = caretLine(ta); if (li !== BD.active) { const was = BD.active; BD.active = li; if (BD.els[was]) renderLine(BD.els[was], was); scheduleCheck(120); } syncBand(); if (!mouseSel) typewriter(false); } });
  new ResizeObserver(() => { if (draft && mode === "edit") { syncBackdrop(); typewriter(false); } }).observe(ta);
  $("side").addEventListener("click", e => {
    const menu = $("spmenu"); if (!menu || !menu.contains(e.target)) return;
    const mk = menu._mark, li = menu._line, base = lineStart(li), rep = e.target.closest("[data-rep]"), act = e.target.closest("[data-spa]");
    if (rep) { closeSpellMenu(); replaceRange(base + mk.s, base + mk.e, rep.dataset.rep); }
    else if (act && act.dataset.spa === "add") { closeSpellMenu(); addToDictionary(mk.word); }
    else if (act && act.dataset.spa === "ignore") { closeSpellMenu(); ignoreHere(mk.word); }
  });
  document.addEventListener("mousedown", e => { const m = $("spmenu"); if (m && !m.contains(e.target) && e.target !== ta) closeSpellMenu(); });
  applyWprefs();
}
