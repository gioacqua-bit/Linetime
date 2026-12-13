/*
 * Linetime spelling worker: Hunspell (compiled to WebAssembly by hunspell-asm)
 * running off the main thread, so that typing is never blocked.
 * Copyright (C) 2026 The Linetime authors
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Messages in:  {t:"load", lang, aff, dic}   dictionaries as ArrayBuffers
 *               {t:"words", id, words}        the project's own words
 *               {t:"check", id, words}        words to check
 *               {t:"suggest", id, word}       suggestions for one word
 * Messages out: {t:"loaded", lang} {t:"done", id, ...} {t:"error", id, message}
 */
import { loadModule } from "hunspell-asm";

const ready = loadModule();
let factory = null, hs = null, mounted = [], added = new Set();
const norm = w => w.replace(/’/g, "'");
function ok(w){
  w = norm(w);
  if (hs.spell(w)) return true;
  if (w.includes("'")) {
    // elisions and possessives: l'isola, dell'acqua, Mara's
    const parts = w.split("'");
    if (parts.every((p, i) => !p || hs.spell(p) || (i < parts.length - 1 && hs.spell(p + "'")) || (i === parts.length - 1 && p.length === 1))) return true;
  }
  return false;
}
self.onmessage = async e => {
  const m = e.data;
  try {
    if (m.t === "load") {
      factory = factory || await ready;
      if (hs) { hs.dispose(); mounted.forEach(f => factory.unmount(f)); }
      const aff = factory.mountBuffer(new Uint8Array(m.aff), `${m.lang}-${Date.now()}.aff`);
      const dic = factory.mountBuffer(new Uint8Array(m.dic), `${m.lang}-${Date.now()}.dic`);
      mounted = [aff, dic]; hs = factory.create(aff, dic); added = new Set();
      self.postMessage({t: "loaded", lang: m.lang});
    } else if (!hs) {
      self.postMessage({t: "error", id: m.id, message: "No dictionary is loaded."});
    } else if (m.t === "words") {
      const next = new Set(m.words.map(norm));
      for (const w of added) if (!next.has(w)) hs.removeWord(w);
      for (const w of next) if (!added.has(w)) hs.addWord(w);
      added = next;
      self.postMessage({t: "done", id: m.id});
    } else if (m.t === "check") {
      self.postMessage({t: "done", id: m.id, bad: m.words.filter(w => !ok(w))});
    } else if (m.t === "suggest") {
      self.postMessage({t: "done", id: m.id, list: hs.suggest(norm(m.word)).slice(0, 5)});
    }
  } catch (err) {
    self.postMessage({t: "error", id: m.id, message: String((err && err.message) || err)});
  }
};
