/*
 * Linetime — in-app smoke test.
 * Copyright (C) 2026 The Linetime authors
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Inert in normal use. When the desktop app is started with the environment
 * variable LINETIME_SMOKE_DIR pointing to a fixture project, this script
 * drives the real app inside the real system webview (WebKit on macOS and
 * Linux, WebView2 on Windows) against real files, then reports the result to
 * the native layer, which prints it and exits. See scripts/smoke.mjs.
 */
(function () {
  "use strict";
  if (!window.LinetimeDesktop) return;
  const D = window.LinetimeDesktop;

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function until(cond, what, ms = 8000) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { try { if (await cond()) return; } catch (e) { /* retry */ } await sleep(50); }
    throw new Error("Timed out waiting for " + what);
  }

  async function run(dir) {
    const log = [];
    const check = (ok, label) => { log.push((ok ? "ok   " : "FAIL ") + label); if (!ok) throw new Error(label); };
    const read = rel => D.invoke("fs_read", { path: dir + "/" + rel });
    try {
      await until(() => document.readyState === "complete", "page load");
      await document.fonts.ready;
      check(typeof FS !== "undefined" && FS === true && DESKTOP === true, "desktop bridge active");
      const faces = [];
      for (const f of ["16px Literata", "italic 16px Literata", "500 16px Literata", "16px Jost"]) faces.push(...(await document.fonts.load(f, "Aé")));
      check(faces.length >= 4 && faces.every(f => f.status === "loaded"), "bundled fonts load");
      check(getComputedStyle(document.body).fontFamily.includes("Jost"), "stylesheet applied");
      check(words("Café naïve well-known, 2,000 — ok") === 5, "Unicode word count");

      await openEntry({ key: "smoke", source: "folder", handle: new D.DirHandle(dir) });
      await until(() => cur && pieces.length === 3, "project to open");
      check(document.querySelectorAll("#inner .node").length === 3, "timeline shows three pieces");
      const dot = document.querySelector('#inner .node[data-id="beta.md"] .dot');
      const bg = dot && getComputedStyle(dot).backgroundColor;
      check(!!bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent", "inline styles allowed by the content security policy");

      await openSide("alpha.md");
      $("f-text").value += "\n\nSmoke edit with ümlaut.";
      onEdit();
      check(dirty(), "edit marks the piece as unsaved");
      check(await save(), "save succeeds");
      check((await read("pieces/alpha.md")).includes("Smoke edit with ümlaut."), "saved text reaches the file");
      await closeSide();

      await movePiece("gamma.md", 0);
      check(JSON.parse(await read("linetime.json")).order[0] === "gamma.md", "new order written to linetime.json");

      await addPieceAt(1);
      await until(() => pieces.length === 4 && draft, "new piece");
      check(pieces[1].id === draft.id, "new piece inserted at the chosen position");
      const newId = draft.id;
      await closeSide();

      const p = deletePiece(newId);
      await until(() => document.querySelector(".modal .btn.danger"), "delete confirmation");
      document.querySelector(".modal .btn.danger").click();
      await p;
      check(pieces.length === 3, "piece deleted");
      let gone = false; try { await read("pieces/" + newId); } catch (e) { gone = e.name === "NotFoundError"; }
      check(gone, "deleted piece's file removed");

      await openBible();
      check(bibleOpen && draft.text.includes("Theme:"), "story bible read from the project folder");
      $("f-text").value += "\n\n| a | b |\n|---|---|\n| 1 | 2 |";
      onEdit();
      check(await save(), "story bible saved");
      check((await read("story-bible.md")).includes("| 1 | 2 |"), "story bible written to the main folder");
      setMode("preview");
      check(!!document.querySelector("#preview table"), "Markdown table rendered");
      setMode("edit");
      await closeSide();

      openBook();
      check(document.querySelectorAll(".bk-art").length >= 2, "whole-work preview renders");
      closeBook();

      // writing aids: placeholder, paragraph highlight, and the Hunspell worker (WebAssembly) behind the app's security policy
      await openSide(pieces[0].id); setMode("edit");
      const ta = $("f-text"), saved = ta.value;
      check(ta.placeholder === "Click to write. Markdown-friendly.", "placeholder text in the writing area");
      ta.focus(); ta.value = "The keepr walked by the gray sea.\n\nA second paragraph."; ta.dispatchEvent(new Event("input", {bubbles: true}));
      ta.setSelectionRange(0, 0); syncBand();
      check(!$("bd-band").hidden && document.querySelectorAll("#bd-inner .bl").length === 3, "paragraph highlight drawn on the copy of the text");
      await until(() => document.querySelector("#bd-inner .sp-bad"), "spelling marks from the worker");
      check(document.querySelector("#bd-inner .sp-bad").textContent === "keepr", "unknown word marked by Hunspell");
      check((document.querySelector("#bd-inner .sp-voc") || {}).textContent === "gray", "form to avoid from vocabulary.md marked");
      setFocus(true); await new Promise(r => setTimeout(r, 300));
      check(parseFloat(getComputedStyle(ta).paddingBottom) > 100 && ta.scrollHeight > ta.clientHeight, "typewriter space below the text in focus mode");
      setFocus(false);
      ta.value = saved; ta.dispatchEvent(new Event("input", {bubbles: true})); loadDraft(byId(activeId)); shutSide();

      // threads: split after the first piece, then undo the split
      splitDialog(pieces[0].id);
      await until(() => document.querySelector(".modal #sp-title"), "split dialog");
      document.querySelector(".modal input[type=checkbox]").checked = true;
      document.querySelector(".modal [data-x=go]").click();
      await until(async () => JSON.parse(await read("linetime.json")).threads.length === 2, "split thread in linetime.json");
      check(threads().length === 2, "split thread written to linetime.json");
      check(document.querySelectorAll(".ltitle").length === 2, "thread titles shown");
      await undoTL(false);
      check(JSON.parse(await read("linetime.json")).threads.length === 1, "undo removes the split");

      // story time is saved in the piece's front matter
      await setWhen("beta.md", "Winter 1890");
      check((await read("pieces/beta.md")).includes('when: "Winter 1890"'), "story time written to the piece file");
      axis = "story"; layout();
      check(!!document.querySelector('#inner .node[data-id="beta.md"] .nread'), "story-time layout");
      axis = "reading"; layout();

      // characters are Markdown files; pictures are binary files
      check(ENT.characters.items.length === 1 && IDEAS.length === 2, "character and idea files read");
      setView("characters");
      document.querySelector('#v-characters [data-a=add]').click();
      await until(async () => (await read("characters/new-character.md")).includes('name: "New character"'), "new character file");
      check(true, "new character written to the characters folder");
      setView("timeline");
      const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="), c => c.charCodeAt(0));
      await cur.impl.saveBin("brainstorm/images/smoke.png", new Blob([png], { type: "image/png" }));
      const url = await cur.impl.readBin("brainstorm/images/smoke.png");
      check(url === "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "picture written and read back byte for byte");

      const zip = await projectZip();
      const head = new Uint8Array(await zip.slice(0, 2).arrayBuffer());
      check(zip.size > 200 && head[0] === 0x50 && head[1] === 0x4b, "project export builds a zip");
      const tex = buildLatex(cur.meta, pieces, cur.meta.latex);
      check(tex.size > 200, "LaTeX export builds a zip");

      const bodyBg = () => getComputedStyle(document.body).backgroundColor;
      setTheme("light");
      await until(() => bodyBg() === "rgb(245, 241, 232)", "light theme", 3000).catch(() => {});
      check(bodyBg() === "rgb(245, 241, 232)", "light theme (" + bodyBg() + ")");
      setTheme("dark");
      await until(() => bodyBg() === "rgb(0, 0, 0)", "dark theme", 3000).catch(() => {});
      check(bodyBg() === "rgb(0, 0, 0)", "dark theme (" + bodyBg() + ")");

      const original = window.__linetimeCloseRequested;
      let received = null;
      window.__linetimeCloseRequested = seq => { received = seq; D.invoke("close_ack", { seq }); };
      await D.invoke("smoke_request_close");
      await until(() => received !== null, "close request from the native layer", 3000);
      window.__linetimeCloseRequested = original;
      await sleep(2500);
      check(received >= 1, "close request reaches the interface; acknowledged requests keep the app open");

      return { ok: true, log };
    } catch (e) {
      log.push("error " + ((e && e.stack) || e));
      return { ok: false, log };
    }
  }

  window.addEventListener("load", async () => {
    let dir = null;
    try { dir = await D.invoke("smoke_info"); } catch (e) { return; }
    if (!dir) return;
    await sleep(300);
    const result = await run(dir);
    result.userAgent = navigator.userAgent;
    await D.invoke("smoke_report", { ok: result.ok, report: JSON.stringify(result) });
  });
})();
