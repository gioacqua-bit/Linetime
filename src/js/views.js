/*
 * Linetime — Characters, World-building and Brainstorm.
 * Copyright (C) 2026 The Linetime authors
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * This program is free software: you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation, either version 3 of the License, or (at your option)
 * any later version. See the LICENSE file for details.
 *
 * Each character, world-building entry and brainstorm idea is one Markdown
 * file in the project folder: characters/, world/ and brainstorm/. Their
 * fields are "## " sections, so the files read well in any editor. Pictures
 * of ideas are kept in brainstorm/images/. This file shares app.js's globals.
 */
"use strict";

const COLL = {
  characters: {dir: "characters", noun: "character", plural: "characters", fresh: "New character", sub: "Role",
    fields: [["Role","short"],["Age","short"],["Appearance","long"],["Personality","long"],["Goal","long"],["Fear","long"],["Arc","long"],["Relationships","long"],["Notes","long"]],
    refs: [["pieces","Appears in"]]},
  world: {dir: "world", noun: "entry", plural: "entries", fresh: "New entry", sub: "Kind",
    fields: [["Kind","short"],["Summary","long"],["Description","long"],["Era or date","short"],["Rules and customs","long"],["Notes","long"]],
    refs: [["characters","Characters"],["pieces","Appears in"]]}
};
const ENT = {characters: {items: [], sel: null, q: ""}, world: {items: [], sel: null, q: ""}};
let IDEAS = [], collSig = "", boardLink = false, linkFrom = null, selEdge = null;
const PIC = new Map();   // picture path → data URL

/* ---------- files ---------- */
const fmLine = (k, v) => Array.isArray(v) ? `${k}: ${JSON.stringify(v)}` : typeof v === "number" ? `${k}: ${Math.round(v)}` : `${k}: ${JSON.stringify(String(v ?? ""))}`;
const strList = v => Array.isArray(v) ? v.filter(x => typeof x === "string") : [];
function parseEntity(kind, id, src){
  const C = COLL[kind], {meta, text} = parseMd(src), sections = [];
  let pre = [], curSec = null;
  for (const line of text.split("\n")) {
    const h = line.match(/^##\s+(.+?)\s*#*\s*$/);
    if (h) { curSec = {label: h[1].trim(), lines: []}; sections.push(curSec); }
    else (curSec ? curSec.lines : pre).push(line);
  }
  const val = s => s.lines.join("\n").replace(/^\n+|\s+$/g, "");
  const fields = C.fields.map(([label, size]) => ({label, size, value: ""}));
  for (const s of sections) {
    const f = fields.find(x => !x.extra && x.label.toLowerCase() === s.label.toLowerCase() && !x.taken);
    if (f) { f.value = val(s); f.taken = true; } else fields.push({label: s.label, size: "long", value: val(s), extra: true});
  }
  fields.forEach(f => delete f.taken);
  const loose = pre.join("\n").replace(/^\n+|\s+$/g, "").replace(/^#\s+.*\n*/, "");
  if (loose) { const n = fields.find(f => f.label === "Notes"); n.value = n.value ? loose + "\n\n" + n.value : loose; }
  return {id, name: String(meta.name || meta.title || id.replace(/\.md$/i, "")), folder: String(meta.folder || ""),
    pieces: strList(meta.pieces), characters: strList(meta.characters), fields};
}
function serializeEntity(kind, it){
  const fm = ["---", fmLine("name", it.name)];
  if (it.folder) fm.push(fmLine("folder", it.folder));
  if (kind === "world" && it.characters.length) fm.push(fmLine("characters", it.characters));
  if (it.pieces.length) fm.push(fmLine("pieces", it.pieces));
  fm.push("---", "");
  const body = it.fields.filter(f => f.value.trim() || f.extra).map(f => `## ${f.label.replace(/\n/g, " ")}\n\n${f.value.replace(/\s+$/, "")}${f.value.trim() ? "\n" : ""}`).join("\n");
  return fm.join("\n") + "\n" + body;
}
function parseIdea(id, src){
  const {meta, text} = parseMd(src);
  return {id, title: String(meta.title || id.replace(/\.md$/i, "")), x: Number.isFinite(+meta.x) ? +meta.x : 60, y: Number.isFinite(+meta.y) ? +meta.y : 80,
    links: strList(meta.links), pieces: strList(meta.pieces), pictures: strList(meta.pictures), body: text.replace(/\s+$/, "")};
}
function serializeIdea(d){
  const fm = ["---", fmLine("title", d.title), fmLine("x", d.x), fmLine("y", d.y)];
  if (d.links.length) fm.push(fmLine("links", d.links));
  if (d.pieces.length) fm.push(fmLine("pieces", d.pieces));
  if (d.pictures.length) fm.push(fmLine("pictures", d.pictures));
  fm.push("---", "");
  return fm.join("\n") + "\n" + (d.body ? d.body.replace(/\s+$/, "") + "\n" : "");
}
const dirOf = kind => kind === "brainstorm" ? "brainstorm" : COLL[kind].dir;
const listOf = kind => kind === "brainstorm" ? IDEAS : ENT[kind].items;
const textOf = (kind, it) => kind === "brainstorm" ? serializeIdea(it) : serializeEntity(kind, it);
function uniqueCollId(kind, base, except){
  const b = slug(base); let n = b + ".md", i = 2;
  while (listOf(kind).some(x => x.id !== except && x.id.toLowerCase() === n)) n = `${b}-${i++}.md`;
  return n;
}

/* Edits are saved shortly after typing stops; writeNow saves at once. */
const timers = new Map(); let inflight = 0, saveState = "";
function pendingWrites(){ return timers.size > 0 || inflight > 0; }
function setSaveState(s){ saveState = s; document.querySelectorAll(".savestate").forEach(e => { e.textContent = s; e.classList.toggle("err", /^Not saved/.test(s)); }); }
async function writeNow(kind, it){
  const key = kind + "/" + it.id; clearTimeout(timers.get(key)); timers.delete(key);
  inflight++; setSaveState("Saving…");
  try { await cur.impl.saveIn(dirOf(kind), it.id, textOf(kind, it)); setSaveState("Saved"); return true; }
  catch (e) { setSaveState(errText(e)); toast(errText(e)); return false; }
  finally { inflight--; }
}
function queueSave(kind, it){
  const key = kind + "/" + it.id; clearTimeout(timers.get(key)); setSaveState("Unsaved changes");
  timers.set(key, setTimeout(() => { timers.delete(key); writeNow(kind, it); }, 500));
}
async function flushSaves(){
  const keys = [...timers.keys()];
  for (const key of keys) { const [kind, ...rest] = key.split("/"), id = rest.join("/"), it = listOf(kind).find(x => x.id === id); if (it) await writeNow(kind, it); else { clearTimeout(timers.get(key)); timers.delete(key); } }
}
async function removeItem(kind, it){
  try { await cur.impl.removeIn(dirOf(kind), it.id); return true; } catch (e) { toast(errText(e)); return false; }
}

/* ---------- loading ---------- */
async function readAll(){
  const out = {};
  for (const k of ["characters", "world", "brainstorm"]) { try { out[k] = await cur.impl.listIn(dirOf(k)); } catch (e) { out[k] = []; } }
  return out;
}
function adopt(files){
  collSig = JSON.stringify(files);
  for (const k of ["characters", "world"]) {
    const E = ENT[k], sel = E.sel;
    E.items = files[k].map(f => parseEntity(k, f.id, f.text));
    E.sel = E.items.some(i => i.id === sel) ? sel : (E.items[0] || {}).id || null;
    const F = cur.meta.folders[k];
    let added = false; E.items.forEach(i => { if (i.folder && !F.some(f => f.name === i.folder)) { F.push({name: i.folder, open: true}); added = true; } });
    if (added) saveMeta();
  }
  IDEAS = files.brainstorm.map(f => parseIdea(f.id, f.text));
}
async function loadCollections(){
  for (const k of ["characters", "world"]) Object.assign(ENT[k], {items: [], sel: null, q: ""}); IDEAS = []; PIC.clear();
  boardLink = false; linkFrom = null; selEdge = null;
  if (!cur || !cur.impl.listIn) return;
  const c = cur; const files = await readAll();
  if (cur !== c) return;
  adopt(files); refreshAfterLoad();
}
async function reloadCollections(){
  if (!cur || pendingWrites()) return;
  const ae = document.activeElement;
  if (ae && ae.closest && ae.closest(".ent,.idea-m,#v-brainstorm")) return;
  const c = cur; const files = await readAll();
  if (cur !== c || pendingWrites() || JSON.stringify(files) === collSig) return;
  adopt(files); refreshAfterLoad();
}
function refreshAfterLoad(){
  if (view === "timeline") layout(); else if (view !== "preview") drawView(view);
}

/* ---------- used by the timeline ---------- */
function characterList(){ return ENT.characters.items.map(c => ({id: c.id, name: c.name})).sort((a, b) => a.name.localeCompare(b.name)); }
function piecesOfChar(id){ const c = ENT.characters.items.find(x => x.id === id); return c ? c.pieces : []; }
function charsOfPiece(pid){ return ENT.characters.items.filter(c => c.pieces.includes(pid)).map(c => ({id: c.id, name: c.name})); }
function ideasOfPiece(pid){ return IDEAS.filter(d => d.pieces.includes(pid)).map(d => ({id: d.id, title: d.title})); }
async function renamePieceRefs(o, n){
  await flushSaves();
  for (const k of ["characters", "world", "brainstorm"]) for (const it of listOf(k)) {
    if (it.pieces.includes(o)) { it.pieces = it.pieces.map(x => x === o ? n : x); await writeNow(k, it); }
  }
}
function drawView(v){ if (v === "characters" || v === "world") drawEnt(v); else if (v === "brainstorm") drawBoard(); }
function escapeView(){
  if (view === "brainstorm" && (boardLink || selEdge != null)) { boardLink = false; linkFrom = null; selEdge = null; drawBoard(); }
}
function showIdea(id){
  setView("brainstorm");
  requestAnimationFrame(() => { const n = document.querySelector(`.idea[data-n="${CSS.escape(id)}"]`); if (!n) return;
    n.scrollIntoView({block: "center", inline: "center", behavior: "smooth"}); n.classList.add("flash"); setTimeout(() => n.classList.remove("flash"), 2600); });
}

/* ---------- characters and world-building ---------- */
const initials = n => (n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(w => [...w][0]).join("").toUpperCase() || "?";
const subOf = (kind, it) => (it.fields.find(f => f.label === COLL[kind].sub) || {}).value || "";
function selectAllIn(el){ el.focus(); const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
function drawEnt(kind){
  const C = COLL[kind], E = ENT[kind], root = $("v-" + kind), F = cur.meta.folders[kind], qq = E.q.toLowerCase();
  const match = it => !qq || it.name.toLowerCase().includes(qq) || it.fields.some(f => f.value.toLowerCase().includes(qq));
  const row = it => `<button class="item${it.id === E.sel ? " sel" : ""}" data-item="${esc(it.id)}" draggable="true"><span class="av">${esc(initials(it.name))}</span><span class="nm">${esc(it.name)}</span><span class="rl">${esc(subOf(kind, it).split("\n")[0])}</span></button>`;
  const groups = [...F.map(f => ({f, its: E.items.filter(i => i.folder === f.name && match(i))})),
    {f: {name: "", open: true}, its: E.items.filter(i => (!i.folder || !F.some(f => f.name === i.folder)) && match(i))}];
  const tree = groups.filter(g => g.f.name || g.its.length).map(g => `<div class="fold" data-fold="${esc(g.f.name)}">
    <div class="fhead">${g.f.name ? `<button class="caret" data-tog="${esc(g.f.name)}" aria-expanded="${!!g.f.open}" aria-label="${g.f.open ? "Collapse" : "Expand"} ${esc(g.f.name)}"><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" style="transform:rotate(${g.f.open ? 90 : 0}deg)"><path d="M3 1.5 7 5l-4 3.5" fill="none" stroke="currentColor" stroke-width="1.4"/></svg></button>` : `<span class="caret"></span>`}
      <span class="fn" ${g.f.name ? `contenteditable="plaintext-only" data-fname="${esc(g.f.name)}" spellcheck="false" role="textbox" aria-label="Folder name"` : ""}>${esc(g.f.name || "No folder")}</span><span class="cnt">${g.its.length}</span>
      ${g.f.name ? `<button class="fx" data-fdel="${esc(g.f.name)}" aria-label="Delete folder ${esc(g.f.name)}">Delete</button>` : ""}</div>
    ${g.f.open || !g.f.name || qq ? g.its.map(row).join("") : ""}</div>`).join("");
  const it = E.items.find(i => i.id === E.sel);
  let det;
  if (!it) det = `<div class="ent-empty"><div><p>${E.items.length ? `No ${C.noun} selected.` : `No ${C.plural} yet.`}</p><p class="hint">Each ${C.noun} is a Markdown file in the project’s ${C.dir} folder.</p><button class="btn primary" data-a="add">New ${C.noun}</button></div></div>`;
  else {
    const ordered = pieces.slice();
    const refCell = k => k === "pieces"
      ? (ordered.length ? `<div class="chips">${ordered.map(p => `<button class="chip${it.pieces.includes(p.id) ? " on" : ""}" data-tg="pieces" data-id="${esc(p.id)}" aria-pressed="${it.pieces.includes(p.id)}" style="--c:var(--${typeOf(p.kind).color || "c1"})"><i></i>${esc(p.title || "Untitled")}</button>`).join("")}</div>` : `<div class="hint">The project has no pieces yet.</div>`)
      : (ENT.characters.items.length ? `<div class="chips">${ENT.characters.items.map(c => `<button class="chip${it.characters.includes(c.id) ? " on" : ""}" data-tg="characters" data-id="${esc(c.id)}" aria-pressed="${it.characters.includes(c.id)}">${esc(c.name)}</button>`).join("")}</div>` : `<div class="hint">No characters yet.</div>`);
    det = `<div class="dhead"><span class="av big">${esc(initials(it.name))}</span><div class="dname"><h2 contenteditable="plaintext-only" data-name spellcheck="false" role="textbox" aria-label="Name">${esc(it.name)}</h2>
        <div class="meta"><label>Folder <select data-move><option value="">No folder</option>${F.map(f => `<option value="${esc(f.name)}"${it.folder === f.name ? " selected" : ""}>${esc(f.name)}</option>`).join("")}</select></label>
        <span class="file">${esc(C.dir + "/" + it.id)}</span><span class="savestate">${esc(saveState === "Saving…" || saveState === "Unsaved changes" ? saveState : "")}</span></div></div>
        <div class="acts">${kind === "characters" ? `<button class="btn" data-a="onTL" ${it.pieces.length ? "" : `disabled title="Mark the pieces this character appears in first"`}>Show on timeline</button>` : ""}<button class="btn danger" data-a="del">Delete ${C.noun}</button></div></div>
      <table class="esheet"><tbody>
        ${it.fields.map((f, i) => `<tr><th>${f.extra ? `<span class="lab" contenteditable="plaintext-only" data-fl="${i}" spellcheck="false" role="textbox" aria-label="Field name">${esc(f.label)}</span><button class="rmf" data-rmf="${i}" aria-label="Remove the field ${esc(f.label)}" title="Remove this field">×</button>` : esc(f.label)}</th>
          <td><div class="cell${f.size === "short" ? " short" : ""}" contenteditable="plaintext-only" data-fv="${i}" role="textbox" aria-multiline="${f.size !== "short"}" aria-label="${esc(f.label)}">${esc(f.value)}</div></td></tr>`).join("")}
        ${C.refs.map(([k, label]) => `<tr><th>${esc(label)}</th><td>${refCell(k)}</td></tr>`).join("")}
      </tbody></table>
      <button class="btn addrow" data-a="field">+ Add a field</button>`;
  }
  root.innerHTML = `<div class="ent"><div class="elist"><div class="etools"><button class="btn primary" data-a="add">+ New ${C.noun}</button><button class="btn" data-a="folder">+ Folder</button></div>
    <input class="esearch in" type="search" placeholder="Filter ${C.plural}" aria-label="Filter ${C.plural}" value="${esc(E.q)}">
    <div class="tree">${tree || `<p class="hint" style="padding:8px 10px">${E.q ? "Nothing matches." : `No ${C.plural} yet.`}</p>`}</div></div><div class="edetail">${det}</div></div>`;
}
async function renameEntityFile(kind, it){
  const want = uniqueCollId(kind, it.name || COLL[kind].fresh, it.id);
  if (want === it.id || slug(it.name) === it.id.replace(/(-\d+)?\.md$/i, "")) return;
  await flushSaves();
  const old = it.id; it.id = want;
  if (!(await writeNow(kind, it))) { it.id = old; return; }
  try { await cur.impl.removeIn(COLL[kind].dir, old); } catch (e) {}
  if (ENT[kind].sel === old) ENT[kind].sel = want;
  if (kind === "characters") {
    if (hlChar === old) hlChar = want;
    for (const w of ENT.world.items) if (w.characters.includes(old)) { w.characters = w.characters.map(x => x === old ? want : x); await writeNow("world", w); }
  }
}
function entHandlers(kind){
  const root = $("v-" + kind), E = ENT[kind], C = COLL[kind], cur_ = () => E.items.find(i => i.id === E.sel);
  root.addEventListener("click", async e => {
    const t = e.target, a = t.closest("[data-a]")?.dataset.a;
    const item = t.closest("[data-item]"); if (item) { await flushSaves(); E.sel = item.dataset.item; drawEnt(kind); return; }
    const tog = t.closest("[data-tog]"); if (tog) { const f = cur.meta.folders[kind].find(f => f.name === tog.dataset.tog); if (f) { f.open = !f.open; drawEnt(kind); saveMeta(); } return; }
    const fd = t.closest("[data-fdel]"); if (fd) {
      const name = fd.dataset.fdel, n = E.items.filter(i => i.folder === name).length;
      const c = await ask(`Delete the folder “${name}”?${n ? ` Its ${n} ${n > 1 ? C.plural : C.noun} move to “No folder”. No file is deleted.` : ""}`, [["ok", "Delete folder", "danger"], ["cancel", "Cancel"]]);
      if (c !== "ok") return;
      for (const i of E.items) if (i.folder === name) { i.folder = ""; await writeNow(kind, i); }
      cur.meta.folders[kind] = cur.meta.folders[kind].filter(f => f.name !== name); await saveMeta(); drawEnt(kind); return;
    }
    const tg = t.closest("[data-tg]"); if (tg) {
      const it = cur_(), arr = it[tg.dataset.tg], i = arr.indexOf(tg.dataset.id);
      if (i < 0) arr.push(tg.dataset.id); else arr.splice(i, 1);
      tg.classList.toggle("on", i < 0); tg.setAttribute("aria-pressed", String(i < 0));
      await writeNow(kind, it);
      const tl = root.querySelector("[data-a=onTL]"); if (tl) { tl.disabled = !it.pieces.length; tl.title = it.pieces.length ? "" : "Mark the pieces this character appears in first"; }
      return;
    }
    const rmf = t.closest("[data-rmf]"); if (rmf) {
      const it = cur_(), f = it.fields[+rmf.dataset.rmf];
      if (f.value.trim()) { const c = await ask(`Remove the field “${f.label}” and its text?`, [["ok", "Remove field", "danger"], ["cancel", "Cancel"]]); if (c !== "ok") return; }
      it.fields.splice(+rmf.dataset.rmf, 1); await writeNow(kind, it); drawEnt(kind); return;
    }
    if (a === "add") {
      await flushSaves();
      const it = {id: uniqueCollId(kind, C.fresh), name: C.fresh, folder: (cur.meta.folders[kind][0] || {}).name || "", pieces: [], characters: [], fields: C.fields.map(([label, size]) => ({label, size, value: ""}))};
      E.items.push(it); E.sel = it.id; E.q = "";
      if (!(await writeNow(kind, it))) { E.items.pop(); E.sel = (E.items[0] || {}).id || null; drawEnt(kind); return; }
      drawEnt(kind); selectAllIn(root.querySelector("[data-name]"));
    }
    if (a === "folder") {
      const F = cur.meta.folders[kind]; let name = "New folder", n = 2; while (F.some(f => f.name === name)) name = `New folder ${n++}`;
      F.push({name, open: true}); await saveMeta(); drawEnt(kind);
      selectAllIn(root.querySelector(`[data-fname="${CSS.escape(name)}"]`));
    }
    if (a === "onTL") { hlChar = E.sel; setView("timeline"); return; }
    if (a === "del") {
      const it = cur_();
      const c = await ask(`Delete “${it.name}”?${cur.source === "folder" ? ` The file ${C.dir}/${it.id} will be deleted from the folder.` : ""} This can’t be undone.`, [["del", `Delete ${C.noun}`, "danger"], ["cancel", "Cancel"]]);
      if (c !== "del") return;
      clearTimeout(timers.get(kind + "/" + it.id)); timers.delete(kind + "/" + it.id);
      if (!(await removeItem(kind, it))) return;
      E.items = E.items.filter(x => x !== it); E.sel = (E.items[0] || {}).id || null;
      if (kind === "characters") { if (hlChar === it.id) hlChar = null; for (const w of ENT.world.items) if (w.characters.includes(it.id)) { w.characters = w.characters.filter(x => x !== it.id); await writeNow("world", w); } }
      drawEnt(kind); toast(`Deleted “${it.name}”`);
    }
    if (a === "field") {
      const it = cur_(); it.fields.push({label: "New field", size: "long", value: "", extra: true}); await writeNow(kind, it); drawEnt(kind);
      selectAllIn(root.querySelector(`[data-fl="${it.fields.length - 1}"]`));
    }
  });
  root.addEventListener("input", e => {
    const t = e.target, it = cur_();
    if (t.classList.contains("esearch")) { E.q = t.value; const pos = t.selectionStart; drawEnt(kind); const s = root.querySelector(".esearch"); s.focus(); s.setSelectionRange(pos, pos); return; }
    if (!it) return;
    if (t.dataset.fv !== undefined) it.fields[+t.dataset.fv].value = t.innerText.replace(/\n$/, "");
    else if (t.dataset.fl !== undefined) it.fields[+t.dataset.fl].label = t.textContent.replace(/\s+/g, " ").trim() || "Field";
    else if (t.hasAttribute("data-name")) { it.name = t.textContent.replace(/\s+/g, " ").trim(); const r = root.querySelector(`[data-item="${CSS.escape(it.id)}"] .nm`); if (r) r.textContent = it.name; }
    else return;
    if (t.dataset.fv !== undefined && it.fields[+t.dataset.fv].label === C.sub) { const r = root.querySelector(`[data-item="${CSS.escape(it.id)}"] .rl`); if (r) r.textContent = it.fields[+t.dataset.fv].value.split("\n")[0]; }
    queueSave(kind, it);
  });
  root.addEventListener("focusout", async e => {
    const t = e.target, it = cur_();
    if (t.hasAttribute && t.hasAttribute("data-name") && it) {
      if (!it.name) { it.name = C.fresh; t.textContent = it.name; }
      await renameEntityFile(kind, it); drawEnt(kind); if (kind === "characters" && view === "timeline") layout();
    }
    if (t.dataset && t.dataset.fname !== undefined) {
      const old = t.dataset.fname, name = t.textContent.replace(/\s+/g, " ").trim(), F = cur.meta.folders[kind];
      if (!name || name === old) { t.textContent = old; return; }
      if (F.some(f => f.name === name)) { toast(`There is already a folder named “${name}”.`); t.textContent = old; return; }
      F.find(f => f.name === old).name = name;
      for (const i of E.items) if (i.folder === old) { i.folder = name; await writeNow(kind, i); }
      await saveMeta(); drawEnt(kind);
    }
  });
  root.addEventListener("change", async e => { if (e.target.matches("[data-move]")) { const it = cur_(); it.folder = e.target.value; await writeNow(kind, it); drawEnt(kind); } });
  root.addEventListener("keydown", e => {
    const t = e.target;
    if (e.key === "Enter" && (t.dataset.fname !== undefined || t.hasAttribute("data-name") || t.dataset.fl !== undefined || (t.classList.contains("cell") && t.classList.contains("short")))) { e.preventDefault(); t.blur(); }
    if (e.key === "Escape" && t.isContentEditable) { e.stopPropagation(); t.blur(); }
  });
  let dragId = null;
  root.addEventListener("dragstart", e => { const i = e.target.closest("[data-item]"); if (i) { dragId = i.dataset.item; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", dragId); } });
  root.addEventListener("dragover", e => { const f = e.target.closest("[data-fold]"); if (f && dragId) { e.preventDefault(); root.querySelectorAll(".fold.drop").forEach(x => x.classList.remove("drop")); f.classList.add("drop"); } });
  root.addEventListener("drop", async e => { const f = e.target.closest("[data-fold]"); if (f && dragId) { e.preventDefault(); const it = E.items.find(i => i.id === dragId); dragId = null; if (it && it.folder !== f.dataset.fold) { it.folder = f.dataset.fold; await writeNow(kind, it); } drawEnt(kind); } });
  root.addEventListener("dragend", () => { dragId = null; root.querySelectorAll(".fold.drop").forEach(x => x.classList.remove("drop")); });
}
entHandlers("characters"); entHandlers("world");

/* ---------- brainstorm ---------- */
const NW = 200;
function anchor(a, b){   // where the line from a's centre towards b's centre leaves box a
  const ax = a.x + a.w / 2, ay = a.y + a.h / 2, dx = b.x + b.w / 2 - ax, dy = b.y + b.h / 2 - ay;
  if (!dx && !dy) return [ax, ay];
  const t = Math.min(dx ? (a.w / 2) / Math.abs(dx) : Infinity, dy ? (a.h / 2) / Math.abs(dy) : Infinity);
  return [ax + dx * t, ay + dy * t];
}
function edges(){
  const ids = new Set(IDEAS.map(d => d.id)), seen = new Set(), out = [];
  for (const d of IDEAS) for (const o of d.links) {
    if (!ids.has(o) || o === d.id) continue;
    const k = [d.id, o].sort().join("\u0000"); if (seen.has(k)) continue; seen.add(k); out.push([d.id, o]);
  }
  return out;
}
function boxes(){ const m = {}; document.querySelectorAll("#v-brainstorm .idea").forEach(n => { const d = IDEAS.find(i => i.id === n.dataset.n); if (d) m[d.id] = {x: d.x, y: d.y, w: n.offsetWidth, h: n.offsetHeight}; }); return m; }
function drawEdges(){
  const B = boxes(), E = edges(); let g = "";
  E.forEach(([a, b], i) => { if (!B[a] || !B[b]) return; const [x1, y1] = anchor(B[a], B[b]), [x2, y2] = anchor(B[b], B[a]);
    g += `<line class="edge${selEdge === i ? " sel" : ""}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/><circle class="end" cx="${x1}" cy="${y1}" r="3.5"/><circle class="end" cx="${x2}" cy="${y2}" r="3.5"/><line class="ehit" data-e="${i}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`; });
  const svg = $("edges"); if (svg) svg.innerHTML = g;
  const x = $("xlink"); if (!x) return;
  if (selEdge != null && E[selEdge] && B[E[selEdge][0]] && B[E[selEdge][1]]) { const [a, b] = E[selEdge], [x1, y1] = anchor(B[a], B[b]), [x2, y2] = anchor(B[b], B[a]); x.hidden = false; x.style.left = (x1 + x2) / 2 + "px"; x.style.top = (y1 + y2) / 2 + "px"; }
  else x.hidden = true;
}
function drawBoard(){
  const v = $("v-brainstorm"), sl = v.scrollLeft, st = v.scrollTop;
  const W = Math.max(1600, ...IDEAS.map(d => d.x + NW + 400)), H = Math.max(1000, ...IDEAS.map(d => d.y + 400));
  v.innerHTML = `<div class="btools"><button class="btn primary" data-b="add">+ Idea</button><button class="btn" data-b="link" aria-pressed="${boardLink}">Connect</button>
    <span class="hint">${boardLink ? (linkFrom ? "Now click the idea to connect it to. Esc stops." : "Click the first idea. Esc stops.") : IDEAS.length ? "Drag boxes to arrange them. Click a box to open it, or a link to remove it." : "Add an idea to start. Each idea is a Markdown file in the project’s brainstorm folder."}</span></div>
    <div class="board" style="width:${W}px;height:${H}px"><svg aria-hidden="true"><g id="edges"></g></svg>
    ${IDEAS.map(d => { const ps = d.pieces.map(byId).filter(Boolean); return `<div class="idea${linkFrom === d.id ? " src" : ""}" data-n="${esc(d.id)}" style="left:${d.x}px;top:${d.y}px;width:${NW}px" tabindex="0" role="button" aria-label="Idea: ${esc(d.title)}">
      <div class="s">${esc(d.title)}</div><div class="f">${ps.slice(0, 3).map(p => `<i style="--c:var(--${typeOf(p.kind).color || "c1"})" title="${esc(p.title)}"></i>`).join("")}<span>${ps.length ? ps.length + (ps.length > 1 ? " pieces" : " piece") : "No piece yet"}</span>
      ${d.pictures.length ? `<span class="img"><svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="11" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="m3 12 4-4 3 3 2-2 2 3" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>${d.pictures.length}</span>` : ""}</div></div>`; }).join("")}
    <button class="xlink" id="xlink" hidden aria-label="Remove this link" title="Remove this link">×</button></div>`;
  v.scrollLeft = sl; v.scrollTop = st;
  drawEdges();
}
async function loadPic(rel){
  if (PIC.has(rel)) return PIC.get(rel);
  try { const u = await cur.impl.readBin("brainstorm/" + rel); PIC.set(rel, u); return u; } catch (e) { return null; }
}
async function renameIdeaFile(d){
  const want = uniqueCollId("brainstorm", d.title || "idea", d.id);
  if (want === d.id || slug(d.title) === d.id.replace(/(-\d+)?\.md$/i, "")) return;
  await flushSaves();
  const old = d.id; d.id = want;
  if (!(await writeNow("brainstorm", d))) { d.id = old; return; }
  try { await cur.impl.removeIn("brainstorm", old); } catch (e) {}
  for (const o of IDEAS) if (o !== d && o.links.includes(old)) { o.links = o.links.map(x => x === old ? want : x); await writeNow("brainstorm", o); }
}
function ideaModal(id){
  const d = IDEAS.find(n => n.id === id); if (!d) return;
  const m = openModal(`<div class="idea-m"><label class="f">Summary, shown on the box<input class="in sum" id="i-sum" maxlength="120"></label>
    <label class="f">Notes (Markdown)<textarea class="in" id="i-body" rows="7"></textarea></label>
    <div class="sect">Pictures</div><div class="pics" id="i-pics"></div>
    <div class="sect">Appears in</div><div class="chips" id="i-pieces"></div>
    <div class="hint" id="i-file"></div>
    <div class="row"><button class="btn danger left" data-x="del">Delete idea</button><button class="btn primary" data-x="done">Done</button></div></div>`, true);
  const el = m.el, q = s => el.querySelector(s);
  q("#i-sum").value = d.title; q("#i-body").value = d.body;
  q("#i-file").textContent = cur.source === "folder" ? `Saved as brainstorm/${d.id}` : "";
  const drawPics = async () => {
    q("#i-pics").innerHTML = d.pictures.map((p, i) => `<div class="pic"><button class="pview" data-view-pic="${i}" aria-label="View picture ${i + 1}"><img alt="Picture ${i + 1} for this idea" data-src="${esc(p)}"></button><button class="prm" data-rmpic="${i}" aria-label="Remove picture ${i + 1}">×</button></div>`).join("")
      + `<label class="addpic">+ Add picture<input type="file" accept="image/*" multiple hidden data-addpic></label>`;
    for (const img of q("#i-pics").querySelectorAll("img[data-src]")) { const u = await loadPic(img.dataset.src); if (u) img.src = u; else img.alt = "Picture not found: " + img.dataset.src; }
  };
  const drawPieces = () => {
    q("#i-pieces").innerHTML = pieces.length ? pieces.map(p => `<button class="chip${d.pieces.includes(p.id) ? " on" : ""}" data-ip="${esc(p.id)}" aria-pressed="${d.pieces.includes(p.id)}" style="--c:var(--${typeOf(p.kind).color || "c1"})"><i></i>${esc(p.title || "Untitled")}</button>`).join("") : `<span class="hint">The project has no pieces yet.</span>`;
  };
  drawPics(); drawPieces(); setTimeout(() => q("#i-sum").select(), 0);
  q("#i-sum").addEventListener("input", e => { d.title = e.target.value; queueSave("brainstorm", d); });
  q("#i-body").addEventListener("input", e => { d.body = e.target.value; queueSave("brainstorm", d); });
  el.addEventListener("change", async e => {
    if (!e.target.hasAttribute("data-addpic")) return;
    const base = d.id.replace(/\.md$/i, "");
    for (const f of e.target.files) {
      const ext = ((f.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "")) || "png";
      if (!IMG_TYPES[ext]) { toast(`“${f.name}” isn’t a picture Linetime can show.`); continue; }
      let n = 1, rel; do rel = `images/${base}-${n++}.${ext}`; while (d.pictures.includes(rel));
      try { await cur.impl.saveBin("brainstorm/" + rel, f); } catch (err) { toast(errText(err)); continue; }
      PIC.set(rel, await blobToDataURL(f)); d.pictures.push(rel);
    }
    e.target.value = ""; await writeNow("brainstorm", d); drawPics();
  });
  el.addEventListener("click", async e => {
    const t = e.target, x = t.closest("[data-x]")?.dataset.x;
    const ip = t.closest("[data-ip]"); if (ip) { const i = d.pieces.indexOf(ip.dataset.ip); if (i < 0) d.pieces.push(ip.dataset.ip); else d.pieces.splice(i, 1); ip.classList.toggle("on", i < 0); ip.setAttribute("aria-pressed", String(i < 0)); queueSave("brainstorm", d); return; }
    const rp = t.closest("[data-rmpic]"); if (rp) {
      const rel = d.pictures[+rp.dataset.rmpic]; d.pictures.splice(+rp.dataset.rmpic, 1); await writeNow("brainstorm", d);
      if (!IDEAS.some(o => o.pictures.includes(rel))) { try { await cur.impl.removeBin("brainstorm/" + rel); } catch (err) {} PIC.delete(rel); }
      drawPics(); return;
    }
    const vp = t.closest("[data-view-pic]"); if (vp) { const u = PIC.get(d.pictures[+vp.dataset.viewPic]); if (u) { const v = openModal(`<img class="bigpic" alt="Picture for the idea “${esc(d.title)}”"><div class="row"><button class="btn" data-x="close">Close</button></div>`, true); v.el.querySelector("img").src = u; v.el.querySelector("[data-x=close]").onclick = () => v.close(); } return; }
    if (x === "done") m.close();
    if (x === "del") {
      d._deleting = true; m.close();
      const c = await ask(`Delete the idea “${d.title}”, its links${d.pictures.length ? " and its pictures" : ""}? This can’t be undone.`, [["del", "Delete idea", "danger"], ["cancel", "Cancel"]]);
      if (c !== "del") { delete d._deleting; await flushSaves(); await renameIdeaFile(d); drawBoard(); return; }
      clearTimeout(timers.get("brainstorm/" + d.id)); timers.delete("brainstorm/" + d.id);
      if (!(await removeItem("brainstorm", d))) return;
      for (const rel of d.pictures) if (!IDEAS.some(o => o !== d && o.pictures.includes(rel))) { try { await cur.impl.removeBin("brainstorm/" + rel); } catch (err) {} PIC.delete(rel); }
      IDEAS = IDEAS.filter(o => o !== d);
      for (const o of IDEAS) if (o.links.includes(d.id)) { o.links = o.links.filter(l => l !== d.id); await writeNow("brainstorm", o); }
      selEdge = null; drawBoard(); if (view === "timeline") layout();
    }
  });
  // closing the dialog by any route saves, then renames the file if the summary changed
  const obs = new MutationObserver(async () => {
    if (el.isConnected) return; obs.disconnect();
    if (!IDEAS.includes(d) || d._deleting) return;
    if (!d.title.trim()) d.title = "Untitled idea";
    await flushSaves(); await renameIdeaFile(d); drawBoard();
  });
  obs.observe(document.body, {childList: true});
}
{
  const v = $("v-brainstorm"); let bd = null;
  v.addEventListener("pointerdown", e => {
    const n = e.target.closest(".idea"); if (!n || e.button !== 0) return;
    const d = IDEAS.find(i => i.id === n.dataset.n); if (!d) return;
    bd = {d, n, x0: e.clientX, y0: e.clientY, ox: d.x, oy: d.y, moved: false}; n.setPointerCapture(e.pointerId);
  });
  v.addEventListener("pointermove", e => {
    if (!bd) return; const dx = e.clientX - bd.x0, dy = e.clientY - bd.y0;
    if (!bd.moved && Math.hypot(dx, dy) < 5) return; bd.moved = true; bd.n.classList.add("drag");
    bd.d.x = Math.max(0, Math.round(bd.ox + dx)); bd.d.y = Math.max(0, Math.round(bd.oy + dy));
    bd.n.style.left = bd.d.x + "px"; bd.n.style.top = bd.d.y + "px"; drawEdges();
  });
  const up = async () => {
    if (!bd) return; const {d, n, moved} = bd; bd = null; n.classList.remove("drag");
    if (moved) { await writeNow("brainstorm", d); const b = v.querySelector(".board"); if (b && (d.x + NW + 400 > b.offsetWidth || d.y + 400 > b.offsetHeight)) drawBoard(); return; }
    if (boardLink) {
      if (!linkFrom) { linkFrom = d.id; drawBoard(); }
      else if (linkFrom !== d.id) {
        const a = IDEAS.find(i => i.id === linkFrom);
        if (a && !edges().some(([x, y]) => (x === a.id && y === d.id) || (x === d.id && y === a.id))) { a.links.push(d.id); await writeNow("brainstorm", a); }
        linkFrom = null; drawBoard();
      }
      return;
    }
    ideaModal(d.id);
  };
  v.addEventListener("pointerup", up);
  v.addEventListener("pointercancel", () => { if (bd) { bd.n.classList.remove("drag"); bd = null; } });
  v.addEventListener("click", async e => {
    const b = e.target.closest("[data-b]")?.dataset.b;
    if (b === "add") {
      const d = {id: uniqueCollId("brainstorm", "New idea"), title: "New idea", x: Math.round(v.scrollLeft + Math.max(40, v.clientWidth / 2 - NW / 2)), y: Math.round(v.scrollTop + Math.max(90, v.clientHeight / 2 - 40)), links: [], pieces: [], pictures: [], body: ""};
      IDEAS.push(d); if (!(await writeNow("brainstorm", d))) { IDEAS.pop(); return; }
      drawBoard(); ideaModal(d.id); return;
    }
    if (b === "link") { boardLink = !boardLink; linkFrom = null; selEdge = null; drawBoard(); return; }
    const h = e.target.closest("[data-e]"); if (h) { selEdge = +h.dataset.e; drawEdges(); return; }
    if (e.target.closest("#xlink")) {
      const E = edges()[selEdge]; selEdge = null; if (!E) return;
      for (const d of IDEAS) if ((d.id === E[0] && d.links.includes(E[1])) || (d.id === E[1] && d.links.includes(E[0]))) { d.links = d.links.filter(l => l !== E[0] && l !== E[1]); await writeNow("brainstorm", d); }
      drawEdges(); return;
    }
    if (!e.target.closest(".idea") && selEdge != null) { selEdge = null; drawEdges(); }
  });
  v.addEventListener("keydown", e => { const n = e.target.closest(".idea"); if (n && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); ideaModal(n.dataset.n); } });
}

init();
