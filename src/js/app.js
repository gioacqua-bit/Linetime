/*
 * Linetime — the interface.
 * Copyright (C) 2026 The Linetime authors
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * This program is free software: you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation, either version 3 of the License, or (at your option)
 * any later version. See the LICENSE file for details.
 */
"use strict";
const $ = id => document.getElementById(id);
const FIELDS = ["title","kind","status","when","summary","notes","text"];
const STATUS_LABEL = {idea:"Idea", draft:"Draft", revision:"Revision", final:"Final"};
const COLORS = [["c1","Indigo"],["c2","Amber"],["c3","Stone"],["c4","Green"],["c5","Rose"],["c6","Teal"]];
const SHAPES = [["disc","Disc"],["ring","Ring"],["diamond","Diamond"],["square","Square"]];
const TEMPLATES = {
  single: {label:"Chapters", note:"One type of piece.", types:[{id:"chapter",name:"Chapter",shape:"disc",color:"c1",emph:false}]},
  interludes: {label:"Chapters and interludes", note:"A main sequence with shorter pieces in between.", types:[
    {id:"chapter",name:"Chapter",shape:"disc",color:"c1",emph:false},{id:"interlude",name:"Interlude",shape:"ring",color:"c2",emph:true}]},
  threads: {label:"Two threads and a frame", note:"Alternating storylines, plus prologue, epilogue or essays.", types:[
    {id:"thread-a",name:"Thread A",shape:"ring",color:"c2",emph:false},{id:"thread-b",name:"Thread B",shape:"disc",color:"c1",emph:true},
    {id:"frame",name:"Frame",shape:"diamond",color:"c3",emph:false}]}
};
const DESKTOP = !!window.LinetimeDesktop;
const FS = typeof window.showDirectoryPicker === "function";

let recents = [], cur = null;               // cur: {key, source, meta, impl, name}
let pieces = [], activeId = null, popupId = null;
let draft = null, savedSig = "", savedTitle = "", hist = [], hi = -1, snapTimer = null, saving = false;
let spacing = "even", query = "", mode = "edit";
let bibleOpen = false, bibleExists = false, savedWords = 0, bookOpen = false, bookIdeas = false;
let inserting = false, drag = null, suppressClick = false;
const bibleFile = () => (cur && cur.meta.bibleFile) || "story-bible.md";

/* ---------- helpers ---------- */
const plainText = t => (t||"").replace(/^\s*([-*_])(\s*\1){2,}\s*$/gm," ").replace(/^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/gm," ").replace(/\]\([^)\s]*\)/g,"]").replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+[.)])\s+/gm,"").replace(/[*_`~|#\[\]]/g,"");
const WORD_RE = /\p{N}+(?:[.,:]\p{N}+)*|[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu;
const words = t => (plainText(t).match(WORD_RE)||[]).length;
const fmtN = n => n.toLocaleString("en");
const readMin = n => n<1 ? "0 min" : n<230*60 ? `about ${Math.max(1,Math.round(n/230))} min` : `about ${(n/230/60).toFixed(1)} h`;
const esc = s => String(s ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const sig = d => JSON.stringify(FIELDS.map(f => d[f] ?? ""));
const byId = id => pieces.find(p => p.id === id);
const newId = p => (p||"p") + Date.now().toString(36) + Math.random().toString(36).slice(2,6);
const slug = s => (s||"untitled").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,60)||"untitled";
const project = () => cur ? cur.meta : null;
const types = () => { const t = project()?.types; return Array.isArray(t) && t.length ? t : TEMPLATES.single.types; };
const typeOf = id => types().find(t => t.id === id) || types()[0];
function toast(msg){ const t=$("toast"); t.textContent=msg; t.classList.add("show"); clearTimeout(toast.t); toast.t=setTimeout(()=>t.classList.remove("show"),3000); }
function countMatches(text, q){ if(!q) return 0; const h=(text||"").toLowerCase(), n=q.toLowerCase(); let c=0,i=0; while((i=h.indexOf(n,i))!==-1){ c++; i+=n.length; } return c; }
function errText(e){
  if(e&&e.name==="NotAllowedError") return "Linetime doesn’t have permission to write to this folder.";
  if(e&&e.name==="QuotaExceededError") return "The browser’s storage is full.";
  if(e&&e.name==="NotFoundError") return "The file or folder no longer exists.";
  return "Not saved: "+((e&&e.message)||"unknown error");
}
function dotHTML(t){ return `<span class="node sh-${t.shape||"disc"}${t.emph?" emph":""}" style="--c:var(--${t.color||"c1"})"><span class="dot"></span></span>`; }
async function download(filename, data){
  if(DESKTOP){
    try{ const saved=await LinetimeDesktop.saveFile(filename, data); if(saved) toast("Exported to "+saved); }
    catch(e){ toast("Not exported: "+((e&&e.message)||"unknown error")); }
    return;
  }
  const blob=data instanceof Blob?data:new Blob([data],{type:"text/plain;charset=utf-8"});
  const a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download=filename; document.body.append(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}

/* ---------- markdown → HTML ---------- */
function inline(s){
  const keep=[]; const stash=h=>"\u0000"+(keep.push(h)-1)+"\u0001";
  s = s.replace(/`([^`\n]+)`/g,(m,c)=>stash("<code>"+esc(c)+"</code>"));
  s = s.replace(/\\([\\`*_{}\[\]()#+.!|>~-])/g,(m,c)=>stash(esc(c)));
  s = esc(s);
  s = s.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g,(m,t,u)=>/^\s*(javascript|data|vbscript):/i.test(u)?m:stash(`<a href="${u}" target="_blank" rel="noopener">`)+t+stash("</a>"));
  s = s.replace(/\*\*([^*\n]+)\*\*/g,"<strong>$1</strong>");
  s = s.replace(/__([^_\n]+)__/g,"<strong>$1</strong>");
  s = s.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g,"$1<em>$2</em>");
  s = s.replace(/(^|[\s(“"\u0001])_([^_\n]+)_(?=[\s.,;:!?)”"\u0000]|$)/g,"$1<em>$2</em>");
  s = s.replace(/~~([^~\n]+)~~/g,"<del>$1</del>");
  s = s.replace(/\[([^\]\n]*)\](?!\()/g,'<span class="draft">[$1]</span>');
  for(let k=0;k<3&&s.includes("\u0000");k++) s = s.replace(/\u0000(\d+)\u0001/g,(m,n)=>keep[+n]);
  return s;
}
function blocksOf(src){ return (src||"").replace(/\r/g,"").split(/\n[ \t]*\n+/).map(b=>b.replace(/^\n+|\s+$/g,"")).filter(b=>b.trim()); }

/* Markdown → HTML, line based: headings, rules, block quotes, fenced code, nested lists, pipe tables, paragraphs */
const MD = {
  blank: l => !l.trim(),
  hr: l => /^ {0,3}([-*_])( *\1){2,} *$/.test(l),
  head: l => /^ {0,3}#{1,6}( |\t|$)/.test(l),
  fence: l => /^ {0,3}(```|~~~)/.test(l),
  quote: l => /^ {0,3}>/.test(l),
  item: l => /^( *)([-*+]|\d{1,9}[.)])( +|\t|$)/.exec(l),
  ind: l => l.match(/^ */)[0].length,
  cells(l){
    let s=l.trim(); if(s.startsWith("|")) s=s.slice(1); if(s.endsWith("|")&&!s.endsWith("\\|")) s=s.slice(0,-1);
    const out=[]; let cur="", code=false;
    for(let k=0;k<s.length;k++){
      const c=s[k];
      if(c==="\\"&&s[k+1]==="|"){ cur+=code?"\\|":"\\|"; k++; continue; }
      if(c==="`") code=!code;
      if(c==="|"&&!code){ out.push(cur.trim()); cur=""; continue; }
      cur+=c;
    }
    out.push(cur.trim()); return out;
  },
  sep: l => l.includes("-") && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(l) && (l.includes("|") || false),
  tableAt(L,i){ return i+1<L.length && L[i].includes("|") && MD.sep(L[i+1]) && MD.cells(L[i]).length===MD.cells(L[i+1]).length; }
};
function startsBlock(L,i){ const l=L[i]; return MD.hr(l)||MD.head(l)||MD.fence(l)||MD.quote(l)||MD.tableAt(L,i)||(MD.item(l)&&MD.ind(l)<4); }
function md(src){
  const L=(src||"").replace(/\r/g,"").replace(/\t/g,"    ").split("\n"), n=L.length;
  let i=0, out="";
  while(i<n){
    const l=L[i];
    if(MD.blank(l)){ i++; continue; }
    if(MD.fence(l)){
      const f=l.trim().slice(0,3), buf=[]; i++;
      while(i<n && !L[i].trim().startsWith(f)) buf.push(L[i++]);
      i++; out+=`<pre><code>${esc(buf.join("\n"))}</code></pre>`; continue;
    }
    if(MD.hr(l)){ out+="<hr>"; i++; continue; }
    const h=l.match(/^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/);
    if(h){ out+=`<h${h[1].length}>${inline(h[2]||"")}</h${h[1].length}>`; i++; continue; }
    if(MD.tableAt(L,i)){
      const head=MD.cells(L[i]), al=MD.cells(L[i+1]).map(c=>/^:-+:$/.test(c)?"center":/-:$/.test(c)?"right":/^:/.test(c)?"left":"");
      const st=k=>al[k]?` style="text-align:${al[k]}"`:"";
      let t="<thead><tr>"+head.map((c,k)=>`<th${st(k)}>${inline(c)}</th>`).join("")+"</tr></thead><tbody>";
      i+=2;
      while(i<n && !MD.blank(L[i]) && (L[i].includes("|")) && !MD.quote(L[i]) && !MD.fence(L[i]) && !MD.head(L[i])){
        const r=MD.cells(L[i]); t+="<tr>"+head.map((_,k)=>`<td${st(k)}>${inline(r[k]??"")}</td>`).join("")+"</tr>"; i++;
      }
      out+=`<div class="tbl"><table>${t}</tbody></table></div>`; continue;
    }
    if(MD.quote(l)){
      const buf=[];
      while(i<n && !MD.blank(L[i])){ buf.push(L[i].replace(/^ {0,3}> ?/,"")); i++; }
      out+="<blockquote>"+md(buf.join("\n"))+"</blockquote>"; continue;
    }
    const m=MD.item(l);
    if(m && MD.ind(l)<4){
      const base=m[1].length, ordered=/\d/.test(m[2]), items=[];
      const start=ordered?parseInt(m[2],10):1;
      let loose=false;
      while(i<n){
        const li=L[i], mi=MD.item(li);
        if(mi && Math.abs(mi[1].length-base)<2 && /\d/.test(mi[2])===ordered){
          const w=mi[0].length===mi[1].length+mi[2].length ? mi[0].length+1 : mi[0].length;
          items.push({w, lines:[li.slice(mi[0].length)]}); i++; continue;
        }
        if(!items.length) break;
        const it=items[items.length-1];
        if(MD.blank(li)){
          let j=i; while(j<n && MD.blank(L[j])) j++;
          if(j<n && (MD.ind(L[j])>=it.w || (MD.item(L[j]) && Math.abs(MD.ind(L[j])-base)<2 && /\d/.test(MD.item(L[j])[2])===ordered))){
            if(MD.ind(L[j])>=it.w) it.lines.push(""); else loose=true;
            i=j; continue;
          }
          break;
        }
        if(MD.ind(li)>=it.w || (MD.ind(li)>base && MD.item(li))){ it.lines.push(li.slice(Math.min(MD.ind(li),it.w))); i++; continue; }
        if(!startsBlock(L,i) && !MD.blank(L[i-1]||"")){ it.lines.push(li.trim()); i++; continue; }  // lazy continuation
        break;
      }
      const body=it=>{
        const c=it.lines;
        if(!loose && !c.some(x=>!x.trim())){
          let k=0; while(k<c.length && !(k>0 && startsBlock(c,k))) k++;
          const txt=c.slice(0,k).map((x,q)=>inline(x.trim())+(q<k-1?(/ {2,}$/.test(x)?"<br>":" "):"")).join("");
          return txt+(k<c.length?md(c.slice(k).join("\n")):"");
        }
        return md(c.join("\n"));
      };
      const tag=ordered?"ol":"ul";
      out+=`<${tag}${ordered&&start!==1?` start="${start}"`:""}>`+items.map(it=>"<li>"+body(it)+"</li>").join("")+`</${tag}>`;
      continue;
    }
    const buf=[l]; i++;
    while(i<n && !MD.blank(L[i]) && !startsBlock(L,i)) buf.push(L[i++]);
    out+="<p>"+buf.map((x,q)=>inline(x.trim())+(q<buf.length-1?(/ {2,}$/.test(x)?"<br>":" "):"")).join("")+"</p>";
  }
  return out;
}
function highlight(root, q){
  if(!q) return;
  const w=document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes=[]; while(w.nextNode()) nodes.push(w.currentNode);
  const n=q.toLowerCase();
  for(const tn of nodes){
    const s=tn.nodeValue, low=s.toLowerCase(); if(low.indexOf(n)===-1) continue;
    const frag=document.createDocumentFragment(); let i=0,j;
    while((j=low.indexOf(n,i))!==-1){ frag.append(s.slice(i,j)); const m=document.createElement("mark"); m.textContent=s.slice(j,j+n.length); frag.append(m); i=j+n.length; }
    frag.append(s.slice(i)); tn.replaceWith(frag);
  }
}

/* ---------- markdown → LaTeX ---------- */
const TEXMAP = {"\\":"\\textbackslash{}","#":"\\#","$":"\\$","%":"\\%","&":"\\&","_":"\\_","{":"\\{","}":"\\}","~":"\\textasciitilde{}","^":"\\textasciicircum{}"};
const texText = s => s.replace(/[\\#$%&_{}~^]/g, c=>TEXMAP[c]).replace(/"([^"\n]*)"/g,"``$1''");
function texInline(s){
  const re=/\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|`([^`\n]+)`|_([^_\n]+)_/g;
  let out="", last=0;
  for(const m of s.matchAll(re)){
    if(m[4]!==undefined){ const pre=s[m.index-1], post=s[m.index+m[0].length]; if((pre&&/\w/.test(pre))||(post&&/\w/.test(post))) continue; }
    out += texText(s.slice(last,m.index));
    if(m[1]!==undefined) out += "\\textbf{"+texInline(m[1])+"}";
    else if(m[3]!==undefined) out += "\\texttt{"+texText(m[3])+"}";
    else out += "\\emph{"+texInline(m[2]??m[4])+"}";
    last = m.index+m[0].length;
  }
  return out + texText(s.slice(last));
}
function tex(src, headCmds){
  const out=[]; let afterBreak=false;
  for(const t of blocksOf(src)){
    const lines=t.split("\n");
    if(/^\s*([-*_])(\s*\1){2,}\s*$/.test(t)){ out.push("\\scenebreak"); afterBreak=true; continue; }
    const h=lines[0].match(/^(#{1,6})\s+(.*)$/);
    if(h){ const cmd=headCmds[Math.min(h[1].length,headCmds.length)-1]; out.push(`\\${cmd}{${texInline(h[2])}}`); if(lines.length>1) out.push(tex(lines.slice(1).join("\n"),headCmds)); afterBreak=false; continue; }
    if(lines.every(l=>/^>\s?/.test(l))){ out.push("\\begin{quote}\n"+tex(lines.map(l=>l.replace(/^>\s?/,"")).join("\n"),headCmds)+"\n\\end{quote}"); continue; }
    if(lines.every(l=>/^\d+[.)]\s+/.test(l))){ out.push("\\begin{enumerate}\n"+lines.map(l=>"  \\item "+texInline(l.replace(/^\d+[.)]\s+/,""))).join("\n")+"\n\\end{enumerate}"); continue; }
    if(lines.every(l=>/^[-*+]\s+/.test(l))){ out.push("\\begin{itemize}\n"+lines.map(l=>"  \\item "+texInline(l.replace(/^[-*+]\s+/,""))).join("\n")+"\n\\end{itemize}"); continue; }
    out.push((afterBreak?"\\noindent ":"")+lines.map((l,i)=>texInline(l.trim())+(i<lines.length-1&&/ {2,}$/.test(l)?" \\\\":"")).join("\n"));
    afterBreak=false;
  }
  return out.join("\n\n");
}

/* ---------- zip (stored, no compression) ---------- */
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
function crc32(b){ let c=0xFFFFFFFF; for(let i=0;i<b.length;i++) c=CRC[(c^b[i])&255]^(c>>>8); return (c^0xFFFFFFFF)>>>0; }
function makeZip(files){
  const enc=new TextEncoder(), parts=[], central=[]; let offset=0;
  const d=new Date(), time=(d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1), date=((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate();
  for(const f of files){
    const name=enc.encode(f.name), data=f.bytes?f.bytes:enc.encode(f.text), crc=crc32(data);
    const lh=new DataView(new ArrayBuffer(30));
    lh.setUint32(0,0x04034b50,true); lh.setUint16(4,20,true); lh.setUint16(6,0x0800,true); lh.setUint16(10,time,true); lh.setUint16(12,date,true);
    lh.setUint32(14,crc,true); lh.setUint32(18,data.length,true); lh.setUint32(22,data.length,true); lh.setUint16(26,name.length,true);
    parts.push(new Uint8Array(lh.buffer),name,data);
    const ch=new DataView(new ArrayBuffer(46));
    ch.setUint32(0,0x02014b50,true); ch.setUint16(4,20,true); ch.setUint16(6,20,true); ch.setUint16(8,0x0800,true); ch.setUint16(12,time,true); ch.setUint16(14,date,true);
    ch.setUint32(16,crc,true); ch.setUint32(20,data.length,true); ch.setUint32(24,data.length,true); ch.setUint16(28,name.length,true); ch.setUint32(42,offset,true);
    central.push(new Uint8Array(ch.buffer),name);
    offset+=30+name.length+data.length;
  }
  const csize=central.reduce((a,b)=>a+b.length,0), end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true); end.setUint16(8,files.length,true); end.setUint16(10,files.length,true); end.setUint32(12,csize,true); end.setUint32(16,offset,true);
  return new Blob([...parts,...central,new Uint8Array(end.buffer)],{type:"application/zip"});
}

/* ---------- piece files (Markdown with front matter) ---------- */
function parseMd(src){
  src=src.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n");
  const m=src.match(/^---\n([\s\S]*?)\n---[ \t]*(\n|$)/);
  if(!m) return {meta:{}, text:src};
  const meta={}, lines=m[1].split("\n");
  for(let i=0;i<lines.length;i++){
    const mm=lines[i].match(/^([A-Za-z_][\w-]*):[ \t]*(.*)$/); if(!mm) continue;
    let k=mm[1], v=mm[2].trim();
    if(/^[|>][-+]?$/.test(v)){
      const block=[]; while(i+1<lines.length && (/^\s/.test(lines[i+1])||lines[i+1]==="")) block.push(lines[++i]);
      const ind=Math.min(...block.filter(l=>l.trim()).map(l=>l.match(/^ */)[0].length));
      v=block.map(l=>l.slice(Number.isFinite(ind)?ind:0)).join("\n").replace(/\n+$/,"");
    } else if(/^".*"$/.test(v)){ try{ v=JSON.parse(v); }catch(e){ v=v.slice(1,-1); } }
    else if(/^'.*'$/.test(v)) v=v.slice(1,-1).replace(/''/g,"'");
    else if(/^\[.*\]$/.test(v)){ try{ v=JSON.parse(v); }catch(e){} }
    else if(/^-?\d+(\.\d+)?$/.test(v)) v=Number(v);
    meta[k]=v;
  }
  return {meta, text:src.slice(m[0].length).replace(/^\n+/,"")};
}
function parsePiece(src, id){
  const {meta, text} = parseMd(src);
  let title=meta.title, body=text;
  if(!title){ const h=body.match(/^#\s+(.+)\n?/); if(h){ title=h[1].trim(); body=body.slice(h[0].length).replace(/^\n+/,""); } }
  return {id, title:title||id.replace(/\.(md|markdown|txt)$/i,""), kind:meta.type||"", status:STATUS_LABEL[meta.status]?meta.status:"draft",
    when:meta.when||"", summary:meta.summary||"", notes:meta.notes||"", text:body.replace(/\s+$/,"")};
}
function serializePiece(p){
  const fm=(k,v)=>{ v=String(v??""); return v.includes("\n") ? `${k}: |-\n`+v.split("\n").map(l=>l?"  "+l:"").join("\n") : `${k}: ${JSON.stringify(v)}`; };
  return ["---", fm("title",p.title), `type: ${JSON.stringify(p.kind||"")}`, `status: ${p.status||"draft"}`, ...(p.when?[fm("when",p.when)]:[]), fm("summary",p.summary), fm("notes",p.notes), "---", "", (p.text||"").replace(/\s+$/,""), ""].join("\n");
}
function uniqueId(title, except){
  const base=slug(title); let n=base+".md", i=2;
  while(pieces.some(p=>p.id!==except && p.id.toLowerCase()===n)) n=`${base}-${i++}.md`;
  return n;
}
function defaultMeta(title, tpl){
  return {format:"linetime", version:2, title:title||"Untitled project", subtitle:"", author:"",
    types:(TEMPLATES[tpl]||TEMPLATES.single).types.map(t=>({...t})),
    latex:{pieceAs:"chapter",engine:"pdflatex",preamble:"",skipIdeas:true}, order:[],
    threads:[{id:"main",title:"Main thread",color:"gold",from:null,into:null}], placement:{}, storyOrder:[], folders:{characters:[],world:[]}};
}
function normalizeMeta(m, title){
  const d=defaultMeta(title);
  m={...d,...(m||{})}; m.latex={...d.latex,...(m.latex||{})};
  if(!Array.isArray(m.types)||!m.types.length) m.types=d.types;
  if(!Array.isArray(m.order)) m.order=[];
  if(!Array.isArray(m.threads)||!m.threads.length) m.threads=d.threads;
  m.threads=m.threads.filter(t=>t&&t.id).map(t=>({id:String(t.id),title:String(t.title||"Untitled thread"),color:t.color||"gold",from:t.from||null,into:t.into||null}));
  if(!m.threads.length) m.threads=d.threads;
  if(!m.placement||typeof m.placement!=="object"||Array.isArray(m.placement)) m.placement={};
  if(!Array.isArray(m.storyOrder)) m.storyOrder=[];
  if(!m.folders||typeof m.folders!=="object") m.folders={};
  for(const k of ["characters","world"]) if(!Array.isArray(m.folders[k])) m.folders[k]=[];
  m.version=2;
  return m;
}
function ordered(list, order){
  const map=new Map(list.map(p=>[p.id,p])), out=[];
  for(const id of order) if(map.has(id)){ out.push(map.get(id)); map.delete(id); }
  return out.concat([...map.values()].sort((a,b)=>a.id.localeCompare(b.id)));
}

/* ---------- storage: IndexedDB (settings, folder handles, browser projects) ---------- */
const idb = DESKTOP ? LinetimeDesktop.kv : (()=>{
  let dbp=null, mem=null;
  const open=()=>dbp||(dbp=new Promise((res,rej)=>{ try{ const r=indexedDB.open("linetime",1);
    r.onupgradeneeded=()=>r.result.createObjectStore("kv"); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); }catch(e){ rej(e); } }));
  const run=async(mode,fn)=>{
    if(mem) return fn(null);
    let db; try{ db=await open(); }catch(e){ mem=new Map(); idb.ok=false; return fn(null); }
    return new Promise((res,rej)=>{ const t=db.transaction("kv",mode), r=fn(t.objectStore("kv")); t.oncomplete=()=>res(r&&r.result); t.onerror=()=>rej(t.error); t.onabort=()=>rej(t.error); });
  };
  return { ok:true,
    get:k=>run("readonly",s=>s?s.get(k):mem.get(k)),
    set:(k,v)=>run("readwrite",s=>s?s.put(v,k):(mem.set(k,v),null)),
    del:k=>run("readwrite",s=>s?s.delete(k):(mem.delete(k),null)) };
})();
async function saveRecents(){
  try{ await idb.set("recents", recents.map(r=>(DESKTOP
    ? {key:r.key,source:r.source,title:r.title,path:r.handle&&r.handle.path,lastOpened:r.lastOpened}
    : {key:r.key,source:r.source,title:r.title,handle:r.handle,lastOpened:r.lastOpened}))); }catch(e){}
}
function upsertRecent(e){ const i=recents.findIndex(r=>r.key===e.key); if(i<0) recents.push(e); else recents[i]=e; saveRecents(); }

/* ---------- storage backends ---------- */
async function writeText(dir, name, text){ const fh=await dir.getFileHandle(name,{create:true}); const w=await fh.createWritable(); await w.write(text); await w.close(); }
async function subDir(dir, rel, create){ let d=dir; for(const part of rel.split("/").filter(Boolean)) d=await d.getDirectoryHandle(part,{create:!!create}); return d; }
const notFound=e=>e&&(e.name==="NotFoundError"||e.name==="TypeMismatchError");
const blobToDataURL=b=>new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>res(r.result); r.onerror=()=>rej(r.error); r.readAsDataURL(b); });
const IMG_TYPES={png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",gif:"image/gif",webp:"image/webp",svg:"image/svg+xml",avif:"image/avif"};
function dataURLBytes(u){ const b=atob(u.slice(u.indexOf(",")+1)), out=new Uint8Array(b.length); for(let i=0;i<b.length;i++) out[i]=b.charCodeAt(i); return out; }
async function scanFolder(dir){
  let meta=null, exists=false;
  try{ const f=await (await dir.getFileHandle("linetime.json")).getFile(); exists=true; meta=JSON.parse(await f.text()); }
  catch(e){ if(exists) throw new Error("linetime.json in this folder can’t be read. Fix or remove it, then open the folder again."); }
  meta=normalizeMeta(meta, dir.name);
  const pd=await dir.getDirectoryHandle("pieces",{create:true});
  const list=[];
  for await (const [name,h] of pd.entries()){
    if(h.kind!=="file"||!/\.(md|markdown|txt)$/i.test(name)||name.startsWith(".")) continue;
    const f=await h.getFile(); list.push(parsePiece(await f.text(), name));
  }
  return {meta, exists, list:ordered(list, meta.order), pd};
}
function folderImpl(dir, pd){
  return {
    savePiece:p=>writeText(pd, p.id, serializePiece(p)),
    removePiece:id=>pd.removeEntry(id),
    saveMeta:m=>writeText(dir, "linetime.json", JSON.stringify(m,null,2)+"\n"),
    rescan:()=>scanFolder(dir),
    async readRoot(name){ try{ return await (await (await dir.getFileHandle(name)).getFile()).text(); }catch(e){ if(e&&(e.name==="NotFoundError"||e.name==="TypeMismatchError")) return null; throw e; } },
    saveRoot:(name,text)=>writeText(dir, name, text),
    async rootMd(){ const out=[]; for await (const [n,h] of dir.entries()) if(h.kind==="file"&&/\.md$/i.test(n)) out.push(n); return out; },
    async listIn(sub){
      let d; try{ d=await subDir(dir,sub); }catch(e){ if(notFound(e)) return []; throw e; }
      const out=[]; for await (const [n,h] of d.entries()) if(h.kind==="file"&&/\.md$/i.test(n)&&!n.startsWith(".")) out.push({id:n,text:await (await h.getFile()).text()});
      return out.sort((a,b)=>a.id.localeCompare(b.id));
    },
    saveIn:async(sub,id,text)=>writeText(await subDir(dir,sub,true),id,text),
    async removeIn(sub,id){ try{ await (await subDir(dir,sub)).removeEntry(id); }catch(e){ if(!notFound(e)) throw e; } },
    async saveBin(rel,blob){ const parts=rel.split("/"), name=parts.pop(), d=await subDir(dir,parts.join("/"),true); const fh=await d.getFileHandle(name,{create:true}); const w=await fh.createWritable(); await w.write(blob); await w.close(); },
    async readBin(rel){ const parts=rel.split("/"), name=parts.pop(); const f=await (await (await subDir(dir,parts.join("/"))).getFileHandle(name)).getFile();
      const ext=(name.split(".").pop()||"").toLowerCase(); return blobToDataURL(new Blob([await f.arrayBuffer()],{type:IMG_TYPES[ext]||"application/octet-stream"})); },
    async removeBin(rel){ const parts=rel.split("/"), name=parts.pop(); try{ await (await subDir(dir,parts.join("/"))).removeEntry(name); }catch(e){ if(!notFound(e)) throw e; } },
    async listBin(sub){
      let d; try{ d=await subDir(dir,sub); }catch(e){ if(notFound(e)) return []; throw e; }
      const out=[]; for await (const [n,h] of d.entries()) if(h.kind==="file"&&!n.startsWith(".")) out.push({name:n,bytes:new Uint8Array(await (await h.getFile()).arrayBuffer())});
      return out;
    }
  };
}
function browserImpl(key, rec){
  const put=()=>idb.set("proj:"+key, rec);
  const body=p=>{ const o={}; FIELDS.forEach(f=>o[f]=p[f]??""); return o; };
  return {
    savePiece:async p=>{ rec.pieces[p.id]=body(p); await put(); },
    removePiece:async id=>{ delete rec.pieces[id]; await put(); },
    saveMeta:async m=>{ rec.meta=m; await put(); },
    readRoot:async name=>name===bibleFile()?(typeof rec.bible==="string"?rec.bible:null):(rec.root&&typeof rec.root[name]==="string"?rec.root[name]:null),
    saveRoot:async(name,text)=>{ if(name===bibleFile()) rec.bible=text; else (rec.root=rec.root||{})[name]=text; await put(); },
    rootMd:async()=>[],
    listIn:async sub=>Object.entries((rec.coll||{})[sub]||{}).map(([id,text])=>({id,text})).sort((a,b)=>a.id.localeCompare(b.id)),
    saveIn:async(sub,id,text)=>{ rec.coll=rec.coll||{}; (rec.coll[sub]=rec.coll[sub]||{})[id]=text; await put(); },
    removeIn:async(sub,id)=>{ if(rec.coll&&rec.coll[sub]) delete rec.coll[sub][id]; await put(); },
    saveBin:async(rel,blob)=>{ rec.bin=rec.bin||{}; rec.bin[rel]=await blobToDataURL(blob); await put(); },
    readBin:async rel=>{ const u=(rec.bin||{})[rel]; if(!u) throw new DOMException(rel+" was not found","NotFoundError"); return u; },
    removeBin:async rel=>{ if(rec.bin) delete rec.bin[rel]; await put(); },
    listBin:async sub=>Object.entries(rec.bin||{}).filter(([k])=>k.startsWith(sub+"/")&&!k.slice(sub.length+1).includes("/")).map(([k,u])=>({name:k.slice(sub.length+1),bytes:dataURLBytes(u)}))
  };
}

/* ---------- projects ---------- */
function storeNoteText(){
  if(!cur) return "";
  if(cur.source==="folder") return `Saved to the folder “${cur.name}”`;
  return idb.ok ? "Saved in this browser" : "This browser blocks storage here: changes last only until you close the tab";
}
async function setCurrent(c, list){
  cur=c; pieces=list; popupId=null; activeId=null; draft=null; bibleOpen=false;
  UNDO=[]; REDO=[]; hlChar=null; solo=null; lmenu=null; bookThread=""; axis="reading";
  document.body.classList.remove("side-open","focus","bible"); $("b-bible").setAttribute("aria-pressed","false");
  renderBrand(); setView("timeline"); $("storeNote").textContent=storeNoteText();
  if(typeof loadCollections==="function") await loadCollections();
  await writingProjectOpened();
}
async function ensurePerm(h){
  try{ if(await h.queryPermission({mode:"readwrite"})==="granted") return true; return (await h.requestPermission({mode:"readwrite"}))==="granted"; }
  catch(e){ return false; }
}
async function leaveCurrent(){
  if(draft && !(await closeSide())) return false;
  return true;
}
async function openEntry(entry){
  if(cur && cur.key===entry.key) return;
  if(!(await leaveCurrent())) return;
  if(entry.source==="folder"){
    if(!(await ensurePerm(entry.handle))){ toast("Linetime needs permission to read and write this folder."); return; }
    let s; try{ s=await scanFolder(entry.handle); }catch(e){ toast(e.message||"This folder can’t be read."); return; }
    const impl=folderImpl(entry.handle, s.pd);
    let metaChanged=!s.exists;
    if(!s.exists) s.meta.order=s.list.map(p=>p.id);
    if(!s.meta.bibleFile){
      try{ const md=await impl.rootMd(); const cand=md.filter(n=>/bible/i.test(n));
        if(!md.includes("story-bible.md") && cand.length===1){ s.meta.bibleFile=cand[0]; metaChanged=true; } }catch(e){}
    }
    if(metaChanged){ try{ await impl.saveMeta(s.meta); }catch(e){ toast(errText(e)); } }
    entry.title=s.meta.title; entry.lastOpened=Date.now(); upsertRecent(entry);
    await setCurrent({key:entry.key, source:"folder", meta:s.meta, impl, name:entry.handle.name}, s.list);
  } else {
    let rec=null; try{ rec=await idb.get("proj:"+entry.key); }catch(e){}
    if(!rec){ toast("This project is no longer stored in this browser."); recents=recents.filter(r=>r.key!==entry.key); saveRecents(); renderBrand(); layout(); return; }
    rec.meta=normalizeMeta(rec.meta, entry.title);
    const list=ordered(Object.entries(rec.pieces||{}).map(([id,b])=>({id,...b})), rec.meta.order);
    entry.title=rec.meta.title; entry.lastOpened=Date.now(); upsertRecent(entry);
    await setCurrent({key:entry.key, source:"browser", meta:rec.meta, impl:browserImpl(entry.key, rec), name:""}, list);
  }
}
async function pickFolder(){
  let h; try{ h=await window.showDirectoryPicker({mode:"readwrite", id:"linetime"}); }catch(e){ return; }
  for(const r of recents) if(r.source==="folder" && r.handle){ try{ if(await r.handle.isSameEntry(h)){ await openEntry(r); return; } }catch(e){} }
  let isProject=false; try{ await h.getFileHandle("linetime.json"); isProject=true; }catch(e){}
  if(!isProject){
    const c=await ask(`“${h.name}” isn’t a Linetime project yet. Make it one? Linetime will add a linetime.json file and a pieces folder. Markdown files already in a pieces folder become pieces.`,[["ok","Make it a project","primary"],["cancel","Cancel"]]);
    if(c!=="ok") return;
  }
  await openEntry({key:newId("f"), source:"folder", handle:h, title:h.name});
}
async function saveMeta(){
  try{ await cur.impl.saveMeta(cur.meta); return true; }catch(e){ toast(errText(e)); return false; }
}
async function rescan(){
  if(!cur || cur.source!=="folder" || saving || rescan.busy) return;
  if(Date.now()-(rescan.last||0)<1500) return;
  rescan.busy=true; rescan.last=Date.now();
  try{
    const s=await cur.impl.rescan();
    if(JSON.stringify(s.meta)!==JSON.stringify(cur.meta)){ cur.meta=s.meta; renderBrand(); }
    onPieces(s.list);
    if(typeof reloadCollections==="function") await reloadCollections();
    await writingRescan();
    if(bibleOpen && !saving){
      const t=await cur.impl.readRoot(bibleFile());
      if(t!==null && !dirty() && t.replace(/\s+$/,"")!==draft.text.replace(/\s+$/,"")){ loadBibleText(t); toast("Reloaded: the story bible changed outside Linetime"); }
    }
  }catch(e){}
  rescan.busy=false;
}

/* ---------- header: project menu, legend ---------- */
function renderBrand(){
  const p=project();
  $("ptitle").textContent=p?(p.title||"Untitled project"):"Linetime";
  $("psub").textContent=p?(p.subtitle||""):"";
  document.title=(p?(p.title||"Untitled project")+" – ":"")+"Linetime";
  $("f-kind").innerHTML=types().map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join("");
  if(draft) $("f-kind").value=typeOf(draft.kind).id;
  $("legend").innerHTML=p&&types().length>1?types().map(t=>`<span>${dotHTML(t)}${esc(t.name)}</span>`).join(""):"";
  ["b-add","b-import","b-export","b-bible"].forEach(id=>$(id).disabled=!cur);
  document.querySelectorAll(".tab[data-view]").forEach(b=>{ if(b.dataset.view!=="timeline") b.disabled=!cur; });
}
function renderMenu(){
  const list=[...recents].sort((a,b)=>(a.title||"").localeCompare(b.title||""));
  $("pmenu").innerHTML=list.map(r=>`<button role="menuitem" data-key="${esc(r.key)}" class="${cur&&r.key===cur.key?"cur":""}"><span class="chk">${cur&&r.key===cur.key?"✓":""}</span><span>${esc(r.title||"Untitled project")} <small class="src">${r.source==="folder"?"folder":"browser"}</small></span></button>`).join("")
    +(list.length?"<hr>":"")+`<button role="menuitem" data-mact="new"><span class="chk"></span>New project…</button>`
    +(FS?`<button role="menuitem" data-mact="open"><span class="chk"></span>Open project folder…</button>`:`<button role="menuitem" data-mact="importdir"><span class="chk"></span>Import project folder…</button>`)
    +(cur?`<button role="menuitem" data-mact="spell"><span class="chk"></span>Check spelling…</button><button role="menuitem" data-mact="settings"><span class="chk"></span>Project settings…</button>`:"");
}
function toggleMenu(open){
  const m=$("pmenu"); open=open??m.hidden; if(open) renderMenu();
  m.hidden=!open; $("brand").setAttribute("aria-expanded",String(open));
  if(open) m.querySelector("button")?.focus();
}

/* ---------- threads, story time and undo: model ---------- */
const PAD = 100, MINW = 165, LANE_H = 172, TOP = 118, TITLES_W = 230;
const THREAD_COLORS = ["gold","c6","c5","c4","c1","c2","c3"];
const threads = () => (cur && cur.meta.threads) || [];
const threadById = id => threads().find(t => t.id === id);
const threadOf = p => { const id = cur && cur.meta.placement[p.id]; return threadById(id) ? id : (threads()[0] || {}).id; };
const tcol = t => t && t.color && t.color !== "gold" ? `var(--${t.color})` : "var(--gold)";
const clone = o => JSON.parse(JSON.stringify(o));
const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ({1:"st",2:"nd",3:"rd"}[n % 10] || "th"));
/* Keeps the order of `base` for the ids it holds; every other id of `all` follows its predecessor in `all`. */
function mergeOrder(base, all){
  const ok = new Set(all), out = [], have = new Set();
  for (const id of base || []) if (ok.has(id) && !have.has(id)) { out.push(id); have.add(id); }
  all.forEach((id, i) => {
    if (have.has(id)) return;
    let j = -1; for (let k = i - 1; k >= 0; k--) { const q = out.indexOf(all[k]); if (q >= 0) { j = q; break; } }
    out.splice(j + 1, 0, id); have.add(id);
  });
  return out;
}
const storyIds = () => mergeOrder(cur.meta.storyOrder, pieces.map(p => p.id));
const axisIds = () => axis === "story" ? storyIds() : pieces.map(p => p.id);
function setPlacement(id, tid){ const first = threads()[0]; if (!first || tid === first.id) delete cur.meta.placement[id]; else cur.meta.placement[id] = tid; }
const piecesIn = (tid, ids) => (ids || axisIds()).map(byId).filter(p => p && threadOf(p) === tid);
function splitOrigin(t, ids){
  if (!t.from) return null; const o = byId(t.from), ps = piecesIn(t.id, ids);
  return o && ps.length && threadOf(o) !== t.id && ids.indexOf(o.id) < ids.indexOf(ps[0].id) ? o : null;
}
function joinPoint(t, ids){
  if (!t.into) return null; const j = byId(t.into), ps = piecesIn(t.id, ids);
  return j && ps.length && threadOf(j) !== t.id && ids.indexOf(j.id) > ids.indexOf(ps[ps.length - 1].id) ? j : null;
}

/* Story time is free text ("March 1891", "1891-03-14", "Winter 1890", "Day 3"); this turns it into a sortable key. */
const MONTHS = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"], SEASONS = {winter:1,spring:4,summer:7,autumn:10,fall:10};
function whenKey(w){
  if (!w) return null;
  const s = w.toLowerCase(), y = s.match(/(-?\d{3,4})\b/);
  if (!y) { const d = s.match(/\bday\s+(\d+)/); return d ? +d[1] : null; }
  let m = 0, d = 0; const iso = s.match(/\b(\d{4})-(\d{1,2})(?:-(\d{1,2}))?\b/);
  if (iso) { m = +iso[2]; d = +(iso[3] || 0); }
  else {
    MONTHS.forEach((n, i) => { if (new RegExp("\\b" + n).test(s)) m = i + 1; });
    for (const k in SEASONS) if (!m && s.includes(k)) m = SEASONS[k];
    const dm = s.replace(y[0], "").match(/\b(\d{1,2})(st|nd|rd|th)?\b/); if (dm && +dm[1] >= 1 && +dm[1] <= 31) d = +dm[1];
  }
  return 1e6 + (+y[1]) * 10000 + m * 100 + d;
}
/* Pieces with a date take the dated slots in date order; pieces without a date keep their slots. */
function arrangedByDates(ids){
  const slots = [], dated = [];
  ids.forEach((id, i) => { const k = whenKey(byId(id).when); if (k != null) { slots.push(i); dated.push({id, k, i}); } });
  dated.sort((a, b) => a.k - b.k || a.i - b.i);
  const out = ids.slice(); slots.forEach((s, j) => { out[s] = dated[j].id; });
  return out;
}

/* Undo and redo cover the timeline's structure: order, story order, threads, placement, story-time labels and deleted pieces. */
let UNDO = [], REDO = [];
const pieceCopy = p => { const o = {id:p.id}; FIELDS.forEach(f => o[f] = p[f] ?? ""); return o; };
function snapTL(){
  const m = cur.meta;
  return {order: pieces.map(p => p.id), storyOrder: (m.storyOrder || []).slice(), threads: clone(m.threads), placement: {...m.placement},
    whens: Object.fromEntries(pieces.map(p => [p.id, p.when || ""]))};
}
async function change(label, fn){
  if (!cur) return false;
  const before = snapTL(), copies = new Map(pieces.map(p => [p.id, p]));
  if ((await fn()) === false) return false;
  const after = snapTL();
  if (JSON.stringify(before) === JSON.stringify(after)) return false;
  const deleted = {}; before.order.forEach(id => { if (!after.order.includes(id)) deleted[id] = pieceCopy(copies.get(id)); });
  UNDO.push({label, before, after, deleted}); if (UNDO.length > 200) UNDO.shift(); REDO = [];
  renderTbar(); return true;
}
function patchDraft(id, field, v){
  if (!draft || bibleOpen || activeId !== id) return;
  draft[field] = v; if (field === "when") $("f-when").value = v;
  const vals = JSON.parse(savedSig); vals[FIELDS.indexOf(field)] = v; savedSig = JSON.stringify(vals);
  pushHist(); refreshState();
}
async function savePieceFile(p){ try { await cur.impl.savePiece(p); return true; } catch (e) { toast(errText(e)); return false; } }
async function applySnap(e, target, redo){
  const now = new Set(pieces.map(p => p.id));
  if (redo) {
    for (const id of e.before.order) if (!target.order.includes(id) && now.has(id)) {
      const p = byId(id); e.deleted[id] = pieceCopy(p);
      if (activeId === id && !bibleOpen) shutSide();
      try { await cur.impl.removePiece(id); } catch (err) { toast(errText(err)); return false; }
      pieces = pieces.filter(x => x.id !== id); if (popupId === id) popupId = null;
    }
  } else {
    for (const id of target.order) if (!now.has(id) && e.deleted[id]) {
      const p = pieceCopy(e.deleted[id]); if (!(await savePieceFile(p))) return false; pieces.push(p);
    }
  }
  for (const p of pieces) {
    const w = target.whens[p.id];
    if (w !== undefined && (p.when || "") !== w) { p.when = w; await savePieceFile(p); patchDraft(p.id, "when", w); }
  }
  const ids = mergeOrder(target.order, pieces.map(p => p.id));
  pieces = ids.map(byId);
  const m = cur.meta; m.order = ids; m.storyOrder = target.storyOrder.slice(); m.threads = clone(target.threads);
  m.placement = {...target.placement}; for (const id of Object.keys(m.placement)) if (!threadById(m.placement[id])) delete m.placement[id];
  await saveMeta();
  return true;
}
let undoBusy = false;
async function undoTL(redo){
  const from = redo ? REDO : UNDO, to = redo ? UNDO : REDO;
  if (!cur || undoBusy || !from.length) return;
  undoBusy = true;
  const e = from.pop();
  const ok = await applySnap(e, redo ? e.after : e.before, redo);
  undoBusy = false;
  if (ok) to.push(e); else from.push(e);
  lmenu = null; layout(); if (draft) refreshState(); if (bookOpen) renderBook();
  if (ok) toast((redo ? "Redone: " : "Undone: ") + e.label);
}
function deepRename(x, o, n){
  if (x === o) return n;
  if (Array.isArray(x)) return x.map(v => deepRename(v, o, n));
  if (x && typeof x === "object") { const r = {}; for (const k of Object.keys(x)) r[k === o ? n : k] = deepRename(x[k], o, n); return r; }
  return x;
}
/* A piece's file name changes with its title: every reference to it follows. */
function renamePieceInMeta(o, n){
  const m = cur.meta;
  m.storyOrder = (m.storyOrder || []).map(x => x === o ? n : x);
  if (m.placement[o]) { m.placement[n] = m.placement[o]; delete m.placement[o]; }
  m.threads.forEach(t => { if (t.from === o) t.from = n; if (t.into === o) t.into = n; });
  if (m.spellIgnore && m.spellIgnore[o]) { m.spellIgnore[n] = m.spellIgnore[o]; delete m.spellIgnore[o]; }
  UNDO = deepRename(UNDO, o, n); REDO = deepRename(REDO, o, n);
}

/* ---------- views and tabs ---------- */
let view = "timeline", axis = "reading", hlChar = null, solo = null, lmenu = null, panned = false;
function setView(v){
  if (!cur && v !== "timeline") return;
  view = v; bookOpen = v === "preview";
  document.querySelectorAll(".tab[data-view]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.view === v)));
  document.querySelectorAll("main > .view").forEach(s => s.hidden = s.dataset.view !== v);
  document.body.dataset.view = v;
  if (v !== "timeline") { hidePopup(); lmenu = null; if (inserting) setInserting(false); }
  if (v === "timeline") layout();
  else if (v === "preview") { renderBook(); $("book-main").scrollTop = 0; }
  else if (typeof drawView === "function") drawView(v);
}
function openBook(){ if (!cur) return; setView(bookOpen ? "timeline" : "preview"); }
function closeBook(){ if (bookOpen) setView("timeline"); }

/* ---------- timeline ---------- */
let tbarHTML = "";
function renderTbar(){
  const bar = $("tbar-dyn");
  $("tbar").hidden = !cur;
  if (!cur) { bar.innerHTML = ""; tbarHTML = ""; return; }
  const story = axis === "story", chars = typeof characterList === "function" ? characterList() : [];
  if (hlChar && !chars.some(c => c.id === hlChar)) hlChar = null;
  const u = UNDO[UNDO.length - 1], r = REDO[REDO.length - 1];
  const html = `<button class="btn" data-ta="newthread" title="Add a parallel thread, for example a story that follows other characters">+ New thread</button>
    <span class="ur"><button class="icon" data-ta="undo" ${u ? "" : "disabled"} title="${u ? esc("Undo: " + u.label) : "Nothing to undo"} (Ctrl+Z)" aria-label="Undo"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 5 3.5 9l4 4" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M4 9h7.5a4.5 4.5 0 0 1 0 9H9" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></button>
      <button class="icon" data-ta="redo" ${r ? "" : "disabled"} title="${r ? esc("Redo: " + r.label) : "Nothing to redo"} (Ctrl+Shift+Z)" aria-label="Redo"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12.5 5 4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M16 9H8.5a4.5 4.5 0 0 0 0 9H11" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></button></span>
    <span class="seg2" role="group" aria-label="Layout"><button data-ax="reading" aria-pressed="${!story}" title="Lay the pieces out in the order they are read">Reading order</button><button data-ax="story" aria-pressed="${story}" title="Lay the pieces out in the order the events happen">Story time</button></span>
    ${story ? `<button class="btn" data-ta="arrange" title="Sort the pieces that have a story-time date into date order">Arrange by dates</button>` : ""}
    ${chars.length ? `<label class="hlsel">Highlight <select id="hl-sel"><option value="">No character</option>${chars.map(c => `<option value="${esc(c.id)}"${hlChar === c.id ? " selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>` : ""}
    <span class="sp"></span>
    <span class="seg2" role="group" aria-label="Spacing"><button id="sp-even" aria-pressed="${spacing === "even"}" title="Equal spacing between pieces">Even</button><button id="sp-len" aria-pressed="${spacing === "length"}" title="Spacing proportional to word count">By length</button></span>`;
  if (html !== tbarHTML) { bar.innerHTML = html; tbarHTML = html; }
}
function layout(){
  const track = $("track"), canvas = $("canvas"), titles = $("titles");
  canvas.querySelectorAll(".node,.popup,.empty,.gap,.dropind,.tnote").forEach(e => e.remove());
  renderTbar();
  const T = threads(), multi = T.length > 1, n = pieces.length;
  $("inner").classList.toggle("multi", !!cur && multi); $("v-timeline").classList.toggle("multi", !!cur && multi);
  titles.innerHTML = ""; $("lanes").innerHTML = "";
  if (!cur || (!n && !multi)) {
    canvas.style.width = "100%"; canvas.style.height = "100%";
    const e = document.createElement("div"); e.className = "empty";
    if (cur) e.innerHTML = `<div>This project has no pieces yet.</div><div><button class="btn" data-act="add">Add piece</button> <button class="btn" data-act="import">Import .md files</button></div>`;
    else {
      const last = [...recents].sort((a, b) => (b.lastOpened || 0) - (a.lastOpened || 0))[0];
      e.innerHTML = (last ? `<div>Pick up where you left off.</div><div><button class="btn primary" data-act="reopen" data-key="${esc(last.key)}">Reopen “${esc(last.title || "Untitled project")}”</button></div>`
        : FS ? `<div style="max-width:46ch;line-height:1.5">Linetime keeps each project in a folder on your computer: one Markdown file per piece, plus a linetime.json file for the order and settings.</div>`
             : `<div style="max-width:46ch;line-height:1.5">This browser can’t write to folders, so projects are stored inside the browser. Use Export to keep a copy as files.</div>`)
        + `<div><button class="btn${last ? "" : " primary"}" data-act="newproj">New project</button> `
        + (FS ? `<button class="btn" data-act="open">Open project folder</button>` : `<button class="btn" data-act="importdir">Import project folder</button>`) + `</div>`;
    }
    canvas.append(e); return;
  }
  const ids = axisIds(), story = axis === "story";
  const tw = multi ? TITLES_W : 0, H = Math.max(track.clientHeight, 420);
  const avail = Math.max(track.clientWidth - tw - 2 * PAD, Math.max(n, 1) * MINW);
  let widths;
  if (spacing === "length" && n) {
    const ws = ids.map(id => Math.max(words(byId(id).text), 1)), sum = ws.reduce((a, b) => a + b, 0), base = 150, extra = Math.max(avail - n * base, 0) + n * 40;
    widths = ws.map(w => base + extra * w / sum);
  } else widths = ids.map(() => avail / Math.max(n, 1));
  const total = n ? widths.reduce((a, b) => a + b, 0) : avail;
  const laneY = {}; T.forEach((t, k) => laneY[t.id] = multi ? TOP + k * LANE_H : Math.round(H * 0.42));
  const CH = multi ? Math.max(H, TOP + (T.length - 1) * LANE_H + 290) : H;
  canvas.style.width = (total + 2 * PAD) + "px"; canvas.style.height = CH + "px"; titles.style.height = CH + "px";
  $("inner").style.setProperty("--ly", (multi ? -999 : laneY[T[0].id]) + "px");
  const colX = {}, bound = [PAD]; let x = PAD;
  ids.forEach((id, i) => { colX[id] = x + widths[i] / 2; x += widths[i]; bound.push(x); });
  const hl = hlChar && typeof piecesOfChar === "function" ? new Set(piecesOfChar(hlChar)) : null;
  const hlName = hl ? ((characterList().find(c => c.id === hlChar) || {}).name || "") : "";
  document.body.classList.toggle("searching", !!query);
  // lanes
  let svg = "<defs>";
  T.forEach(t => { svg += `<linearGradient id="lg-${esc(t.id)}" x1="0" x2="1" y1="0" y2="0"><stop offset="0" style="stop-color:${tcol(t)};stop-opacity:0"/><stop offset=".08" style="stop-color:${tcol(t)};stop-opacity:.55"/><stop offset=".5" style="stop-color:${tcol(t)};stop-opacity:.95"/><stop offset=".92" style="stop-color:${tcol(t)};stop-opacity:.55"/><stop offset="1" style="stop-color:${tcol(t)};stop-opacity:0"/></linearGradient>`; });
  svg += "</defs>";
  const curve = (x1, y1, x2, y2) => { const k = Math.min(140, (x2 - x1) / 2); return `M${x1} ${y1} C${x1 + k} ${y1},${x2 - k} ${y2},${x2} ${y2}`; };
  T.forEach(t => {
    const ps = piecesIn(t.id, ids), y = laneY[t.id], dim = solo && solo !== t.id ? " solo-dim" : "";
    if (!ps.length) { svg += `<line class="lane empty-lane${dim}" x1="${PAD - 30}" y1="${y}" x2="${total + PAD + 30}" y2="${y}" style="stroke:${tcol(t)}"/>`; return; }
    const o = splitOrigin(t, ids), j = joinPoint(t, ids), f = colX[ps[0].id], l = colX[ps[ps.length - 1].id];
    const x1 = o ? f : (multi ? f - 70 : PAD - 30), x2 = j ? l : (multi ? l + 70 : total + PAD + 30);
    svg += `<g class="${dim}"><rect class="lane" x="${x1}" y="${y - 0.6}" width="${Math.max(x2 - x1, 1)}" height="1.2" fill="url(#lg-${esc(t.id)})"/>`;
    if (o) svg += `<path class="lane-x" d="${curve(colX[o.id], laneY[threadOf(o)], f, y)}" style="stroke:${tcol(t)}"/>`;
    if (j) svg += `<path class="lane-x" d="${curve(l, y, colX[j.id], laneY[threadOf(j)])}" style="stroke:${tcol(t)}"/>`;
    svg += "</g>";
  });
  $("lanes").innerHTML = svg;
  // nodes
  pieces.forEach((p, ri) => {
    const cx = colX[p.id], y = laneY[threadOf(p)]; p._x = cx; p._y = y;
    const t = typeOf(p.kind), c = countMatches(p.title + "\n" + p.summary + "\n" + p.text, query), wc = words(p.text);
    const el = document.createElement("div");
    el.className = `node sh-${t.shape || "disc"} status-${p.status || "draft"}` + (t.emph ? " emph" : "") + (p.id === activeId && !bibleOpen ? " active" : "") + (query && !c ? " miss" : "")
      + (solo && solo !== threadOf(p) ? " solo-dim" : "") + (hl ? (hl.has(p.id) ? " hl" : " nohl") : "");
    el.style.cssText = `left:${cx}px;top:${y}px;--c:var(--${t.color || "c1"})`; el.dataset.id = p.id;
    el.innerHTML = `<div class="ntitle">${esc(p.title || "Untitled")}</div><span class="dot"></span>
      <div class="nmeta"><span>${wc ? wc.toLocaleString("en") + " words" : STATUS_LABEL[p.status] || ""}${c ? `<span class="badge">${c}</span>` : ""}</span>${p.when ? `<span class="nwhen">${esc(p.when)}</span>` : ""}${story ? `<span class="nread">read ${nth(ri + 1)}</span>` : ""}</div>
      <button class="hitbox" aria-label="${esc(p.title || "Untitled")}: show summary"></button>`;
    canvas.append(el);
  });
  // insertion points, on every thread
  T.forEach(t => {
    const y = laneY[t.id];
    bound.forEach((gx, k) => {
      if (!n && k > 0) return;
      const g = document.createElement("button"); g.className = "gap"; g.dataset.at = k; g.dataset.thread = t.id;
      g.style.cssText = `left:${n ? gx : PAD + 40}px;top:${y}px`;
      const before = byId(ids[k]), after = byId(ids[k - 1]), where = multi ? ` in “${t.title}”` : "";
      g.title = before && after ? `Add a piece${where} between “${after.title || "Untitled"}” and “${before.title || "Untitled"}”` : before ? `Add a piece${where} at the start` : `Add a piece${where} at the end`;
      g.setAttribute("aria-label", g.title); g.innerHTML = "<span>+</span>";
      canvas.append(g);
    });
  });
  // thread titles
  if (multi) T.forEach(t => {
    const ps = piecesIn(t.id, ids), y = laneY[t.id], wsum = ps.reduce((a, p) => a + words(p.text), 0);
    const dim = solo && solo !== t.id ? " solo-dim" : "", inHl = hl ? ps.filter(p => hl.has(p.id)).length : 0;
    const d = document.createElement("div"); d.className = "ltitle" + dim; d.style.top = y + "px";
    d.innerHTML = `<span class="tdot" style="background:${tcol(t)}"></span><div class="tx">
      <div class="lt" contenteditable="plaintext-only" spellcheck="false" data-lt="${esc(t.id)}" role="textbox" aria-label="Thread title">${esc(t.title)}</div>
      <div class="lm">${ps.length} piece${ps.length === 1 ? "" : "s"}${ps.length ? `, ${fmtN(wsum)} words` : ""}${hl ? `<br><span class="hlc" title="${esc(hlName)} appears in ${inHl} of the ${ps.length} pieces of this thread">${esc(hlName)}: ${inHl} of ${ps.length}</span>` : ""}</div></div>
      <button class="lb" data-lmenu="${esc(t.id)}" aria-haspopup="menu" aria-expanded="${lmenu === t.id}" aria-label="Thread options for ${esc(t.title)}" title="Thread options">⋯</button>`;
    titles.append(d);
    if (lmenu === t.id) titles.append(threadMenu(t, ids, y));
  });
  if (!multi && lmenu) lmenu = null;
  if (popupId && byId(popupId)) showPopup(popupId, false);
}
function threadMenu(t, ids, y){
  const o = splitOrigin(t, ids), j = joinPoint(t, ids), T = threads();
  const rel = [o ? `splits from “${esc(threadById(threadOf(o)).title)}” after “${esc(o.title)}”` : "", j ? `joins “${esc(threadById(threadOf(j)).title)}” at “${esc(j.title)}”` : ""].filter(Boolean).join(", and ");
  const m = document.createElement("div"); m.className = "lmenu"; m.setAttribute("role", "menu"); m.style.top = (y + 22) + "px";
  m.innerHTML = (rel ? `<div class="lrel">This thread ${rel}.</div><hr>` : "")
    + `<button role="menuitem" data-la="rename">Rename thread</button>
      <div class="swatches" role="group" aria-label="Thread color">${THREAD_COLORS.map(c => `<button data-color="${c}" aria-pressed="${(t.color || "gold") === c}" aria-label="Color ${c === "gold" ? "gold" : (COLORS.find(x => x[0] === c) || [, c])[1]}" style="background:${c === "gold" ? "var(--gold)" : `var(--${c})`}"></button>`).join("")}</div>
      <button role="menuitem" data-la="solo">${solo === t.id ? "Show all threads" : "Show only this thread"}</button>
      <button role="menuitem" data-la="read">Read this thread in Preview</button>
      ${o ? `<button role="menuitem" data-la="unfrom">Detach from “${esc(threadById(threadOf(o)).title)}”</button>` : ""}
      ${j ? `<button role="menuitem" data-la="uninto">Stop joining “${esc(threadById(threadOf(j)).title)}”</button>` : ""}
      <button role="menuitem" data-la="up" ${T[0] === t ? "disabled" : ""}>Move thread up</button>
      <button role="menuitem" data-la="down" ${T[T.length - 1] === t ? "disabled" : ""}>Move thread down</button>
      <hr><button role="menuitem" class="danger" data-la="remove">Remove thread (keep its pieces)</button>`;
  m.dataset.thread = t.id;
  return m;
}
function showPopup(id, scroll = true){
  popupId = id; const p = byId(id); if (!p) return;
  $("canvas").querySelectorAll(".popup").forEach(e => e.remove());
  const ids = axisIds(), k = ids.indexOf(id), T = threads(), multi = T.length > 1, story = axis === "story";
  const wc = words(p.text), meta = [types().length > 1 ? typeOf(p.kind).name : "", (STATUS_LABEL[p.status] || "").toLowerCase(), wc ? wc.toLocaleString("en") + " words" : ""].filter(Boolean);
  if (meta.length) meta[0] = meta[0][0].toUpperCase() + meta[0].slice(1);
  const ri = pieces.indexOf(p), si = storyIds().indexOf(id);
  const order = `${nth(ri + 1)} in reading order` + (p.when || (cur.meta.storyOrder || []).length ? `, ${nth(si + 1)} in story time` : "");
  const chars = typeof charsOfPiece === "function" ? charsOfPiece(id) : [], ideas = typeof ideasOfPiece === "function" ? ideasOfPiece(id) : [];
  const tid = threadOf(p), later = piecesIn(tid, ids).filter(q => ids.indexOf(q.id) > k);
  const joinable = T.filter(t => t.id !== tid && piecesIn(t.id, ids).some(q => ids.indexOf(q.id) < k));
  const el = document.createElement("div"); el.className = "popup"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", p.title || "Untitled");
  el.innerHTML = `<h2>${esc(p.title || "Untitled")}</h2><div class="k">${esc(meta.join(", "))}${meta.length ? ". " : ""}${order}.</div>
    <p>${esc(p.summary || "No summary yet.")}</p>
    ${chars.length ? `<div class="rel"><span>Characters</span>${chars.map(c => `<button class="chip${hlChar === c.id ? " on" : ""}" data-hlc="${esc(c.id)}" title="Highlight every piece with ${esc(c.name)}">${esc(c.name)}</button>`).join("")}</div>` : ""}
    ${ideas.length ? `<div class="rel"><span>Ideas</span>${ideas.map(d => `<button class="chip" data-idea="${esc(d.id)}" title="Show this idea in the brainstorm">${esc(d.title)}</button>`).join("")}</div>` : ""}
    <div class="prow"><label>Story time <input class="when" data-when="${esc(id)}" value="${esc(p.when || "")}" placeholder="March 1891, Day 3…" spellcheck="false"></label>
      ${multi ? `<label>Thread <select data-pthread="${esc(id)}">${T.map(t => `<option value="${esc(t.id)}"${t.id === tid ? " selected" : ""}>${esc(t.title)}</option>`).join("")}</select></label>` : ""}</div>
    <div class="prow"><button class="sbtn" data-split="${esc(id)}" ${later.length ? "" : `disabled title="No later pieces in this thread"`}>Split thread here</button>
      ${multi ? `<button class="sbtn" data-join="${esc(id)}" ${joinable.length ? "" : `disabled title="No other thread reaches this point"`}>Join a thread here</button>` : ""}</div>
    <div class="pact"><button data-pa="open" class="go">Open the full text</button><span class="sp"></span>
      <button data-pa="left" ${k === 0 ? "disabled" : ""} title="Earlier in ${story ? "story time" : "reading order"} (Alt+←)" aria-label="Move earlier"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.4"/></svg></button>
      <button data-pa="right" ${k === ids.length - 1 ? "disabled" : ""} title="Later in ${story ? "story time" : "reading order"} (Alt+→)" aria-label="Move later"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.4"/></svg></button>
      <button data-pa="del" class="del" title="Delete this piece (Delete)" aria-label="Delete this piece"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 8.5h5.6l.7-8.5" fill="none" stroke="currentColor" stroke-width="1.3"/></svg></button></div>`;
  const canvas = $("canvas"), w = 350, left = Math.min(Math.max(p._x - w / 2, 12), canvas.offsetWidth - w - 12);
  el.style.left = left + "px"; el.style.top = (p._y + 64) + "px"; el.style.setProperty("--tip", (p._x - left - 1) + "px"); canvas.append(el);
  if (scroll) {
    const tr = $("track"), tw = threads().length > 1 ? TITLES_W : 0, vis = tr.clientWidth - tw;
    if (left < tr.scrollLeft || left + w > tr.scrollLeft + vis) tr.scrollTo({left: Math.max(p._x - vis / 2, 0), behavior: "smooth"});
    const bottom = p._y + 64 + el.offsetHeight + 20;
    if (bottom > tr.scrollTop + tr.clientHeight) tr.scrollTo({top: bottom - tr.clientHeight, behavior: "smooth"});
  }
}
function hidePopup(){ popupId = null; $("canvas").querySelectorAll(".popup").forEach(e => e.remove()); }
function focusThreadTitle(id){
  const el = $("titles").querySelector(`[data-lt="${CSS.escape(id)}"]`); if (!el) return;
  el.focus(); const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
}

/* ---------- sidebar & editor ---------- */
const dirty = () => !!draft && sig(draft)!==savedSig;
function fillFields(){
  $("f-title").value=draft.title||""; $("f-kind").value=typeOf(draft.kind).id; $("f-status").value=draft.status||"draft"; $("f-when").value=draft.when||"";
  $("f-summary").value=draft.summary||""; $("f-notes").value=draft.notes||""; $("f-text").value=draft.text||"";
  $("f-title").readOnly=bibleOpen;
  writingLoaded();
}
function readFields(){
  draft.title=$("f-title").value; draft.kind=$("f-kind").value; draft.status=$("f-status").value; draft.when=$("f-when").value;
  draft.summary=$("f-summary").value; draft.notes=$("f-notes").value; draft.text=$("f-text").value;
}
function refreshState(msg, cls){
  if(!draft) return;
  const d=$("dirty");
  if(msg){ d.textContent=msg; d.className=cls||""; }
  else if(dirty()){ d.textContent="Unsaved changes"; d.className="unsaved"; }
  else { d.textContent="Saved"; d.className=""; }
  $("b-save").disabled=!dirty()||saving;
  $("b-undo").disabled=hi<=0; $("b-redo").disabled=hi>=hist.length-1;
  updateWc();
  const ids=cur?axisIds():[], i=ids.indexOf(activeId);
  $("b-left").disabled=i<=0; $("b-right").disabled=i<0||i>=ids.length-1;
  $("b-left").textContent=axis==="story"?"Earlier in story time":"Move earlier"; $("b-right").textContent=axis==="story"?"Later in story time":"Move later";
  $("f-file").textContent=cur&&cur.source==="folder"&&!bibleOpen?`File: pieces/${draft.id}`:"";
  $("f-src").textContent=bibleOpen?(cur.source==="folder"?bibleFile()+(bibleExists?"":" (created when you save)"):""):"";
}
function updateWc(){
  if(!draft) return;
  const n=words(draft.text), ta=$("f-text");
  let sel="";
  if(mode==="edit" && document.activeElement===ta && ta.selectionEnd>ta.selectionStart) sel=` <span>(${fmtN(words(ta.value.slice(ta.selectionStart,ta.selectionEnd)))} selected)</span>`;
  const d=n-savedWords;
  $("wc").innerHTML=`<b>${fmtN(n)}</b> words${sel}${d&&dirty()?`<span class="delta">${d>0?"+":"−"}${fmtN(Math.abs(d))}</span>`:""}`;
  $("wc").title=`${fmtN(plainText(draft.text).replace(/\s+/g," ").trim().length)} characters, ${readMin(n)} reading`+(d&&dirty()?`\n${d>0?"+":"−"}${fmtN(Math.abs(d))} words since the last save`:"");
}
function pushHist(){
  clearTimeout(snapTimer); snapTimer=null; if(!draft) return;
  const s=JSON.stringify(FIELDS.map(f=>draft[f]??""));
  if(hist[hi]===s) return;
  hist=hist.slice(0,hi+1); hist.push(s); if(hist.length>300) hist.shift(); hi=hist.length-1;
}
function applyHist(){
  const vals=JSON.parse(hist[hi]), oldText=$("f-text").value;
  FIELDS.forEach((f,i)=>draft[f]=vals[i]); fillFields();
  if(mode==="edit" && oldText!==draft.text){
    let k=0; while(k<oldText.length&&k<draft.text.length&&oldText[k]===draft.text[k]) k++;
    const ta=$("f-text"); ta.focus(); ta.setSelectionRange(k,k);
  }
  if(mode==="preview") renderPreview();
  refreshState();
}
function undo(){ if(snapTimer) pushHist(); if(hi>0){ hi--; applyHist(); } }
function redo(){ if(snapTimer) pushHist(); if(hi<hist.length-1){ hi++; applyHist(); } }
function onEdit(){ readFields(); clearTimeout(snapTimer); snapTimer=setTimeout(()=>{pushHist();refreshState();},600); refreshState(); }
function loadDraft(p){
  draft={id:p.id}; FIELDS.forEach(f=>draft[f]=p[f]??""); draft.kind=typeOf(draft.kind).id;
  savedSig=sig(draft); savedTitle=draft.title; savedWords=words(draft.text); hist=[]; hi=-1; pushHist(); fillFields();
  if(mode==="preview") renderPreview();
  refreshState();
}
async function confirmLeave(action){
  if(!dirty()) return true;
  const what=bibleOpen?"the story bible":`“${draft.title||"Untitled"}”`;
  const c=await ask(`${action}? Your changes to ${what} aren’t saved yet.`,[["save","Save first","primary"],["discard","Discard changes"],["cancel","Cancel"]]);
  if(c==="cancel") return false; if(c==="save") return await save(); return true;
}
async function openSide(id){
  if(draft && (bibleOpen || activeId!==id) && !(await confirmLeave(bibleOpen?"Open this piece":"Open another piece"))) return;
  const p=byId(id); if(!p) return;
  if(bibleOpen) shutSide();
  hidePopup(); activeId=id; loadDraft(p);
  document.body.classList.add("side-open"); layout();
  if(view==="timeline") requestAnimationFrame(()=>{ const tr=$("track"); tr.scrollTo({left:Math.max(p._x-tr.clientWidth/2,0),behavior:"smooth"}); });
  if(bookOpen) renderBook();
}
function shutSide(){ activeId=null; draft=null; bibleOpen=false; setFocus(false); document.body.classList.remove("side-open","bible"); $("b-bible").setAttribute("aria-pressed","false"); }
async function closeSide(){
  if(!(await confirmLeave("Close the editor"))) return false;
  shutSide(); layout(); return true;
}
function loadBibleText(t){
  draft={id:"", title:"Story bible", kind:"", status:"", summary:"", notes:"", text:(t||"").replace(/\s+$/,"")};
  savedSig=sig(draft); savedTitle=draft.title; savedWords=words(draft.text); hist=[]; hi=-1; pushHist(); fillFields();
  if(mode==="preview") renderPreview();
  refreshState();
}
async function openBible(){
  if(!cur) return;
  if(bibleOpen){ await closeSide(); return; }
  if(draft && !(await confirmLeave("Open the story bible"))) return;
  let t; try{ t=await cur.impl.readRoot(bibleFile()); }catch(e){ toast(errText(e).replace(/^Not saved: /,"")); return; }
  shutSide(); hidePopup();
  bibleOpen=true; bibleExists=t!==null;
  document.body.classList.add("side-open","bible"); $("b-bible").setAttribute("aria-pressed","true");
  loadBibleText(t); layout();
  if(mode==="edit") $("f-text").focus();
}
let bookThread = "", bookAxis = "reading";
/* The pieces for Preview and export: the open piece's unsaved changes included, filtered by thread, in reading or story order. */
function bookList(thread, ax){
  const live = p => (draft && !bibleOpen && p.id === activeId) ? {...p, ...draft, id: p.id} : p;
  const ids = ax === "story" ? storyIds() : pieces.map(p => p.id);
  return ids.map(byId).filter(p => p && (!thread || threadOf(p) === thread)).map(live);
}
function threadLabel(p, withWhen){ const t = threadById(threadOf(p)); return [threads().length > 1 && t ? t.title : "", withWhen && p.when ? p.when : ""].filter(Boolean).join(", "); }
function renderBook(){
  if (!cur) return;
  if (bookThread && !threadById(bookThread)) bookThread = "";
  const T = threads(), multi = T.length > 1, story = bookAxis === "story";
  const all = bookList(bookThread, bookAxis), list = all.filter(p => bookIdeas || p.status !== "idea");
  const wc = list.map(p => words(p.text)), total = wc.reduce((a, b) => a + b, 0), max = Math.max(1, ...wc);
  const mt = types().length > 1;
  const byType = types().map(t => ({t, n: list.reduce((a, p, i) => a + (typeOf(p.kind).id === t.id ? wc[i] : 0), 0)}));
  const hidden = all.length - list.length, tsel = bookThread && threadById(bookThread);
  $("book-toc").innerHTML = `<div class="bk-sel">${multi ? `<label>Thread <select id="bk-thread"><option value="">All threads</option>${T.map(t => `<option value="${esc(t.id)}"${t.id === bookThread ? " selected" : ""}>${esc(t.title)}</option>`).join("")}</select></label>` : ""}
      <label>Order <select id="bk-axis"><option value="reading"${story ? "" : " selected"}>Reading order</option><option value="story"${story ? " selected" : ""}>Story time</option></select></label></div>`
    + `<div class="bk-total">${fmtN(total)}<small>words in ${list.length} piece${list.length === 1 ? "" : "s"}${tsel ? ` of “${esc(tsel.title)}”` : ""}, ${readMin(total)} reading</small></div>`
    + (mt ? `<div class="bk-types">${byType.map(x => `<div>${dotHTML(x.t)}<span>${esc(x.t.name)}</span><b>${fmtN(x.n)}</b></div>`).join("")}</div>` : "")
    + `<label class="bk-opt"><input type="checkbox" id="bk-ideas" ${bookIdeas ? "checked" : ""}> Include pieces with status Idea${hidden && !bookIdeas ? ` (${hidden})` : ""}</label>`
    + `<div class="bk-label">Contents</div>`
    + list.map((p, i) => { const t = typeOf(p.kind), th = threadById(threadOf(p)), lab = threadLabel(p, story);
        return `<button class="toc-i${t.emph ? " emph" : ""}${p.status === "idea" ? " idea" : ""}" data-bk="${i}" style="--c:var(--${t.color || "c1"})"><span class="n">${String(i + 1).padStart(2, "0")}</span><span class="t">${esc(p.title || "Untitled")}</span><span class="w">${fmtN(wc[i])}</span>`
          + (lab ? `<span class="th">${multi ? `<i style="background:${tcol(th)}"></i>` : ""}${esc(lab)}</span>` : "")
          + `<span class="bar"><i style="width:${(100 * wc[i] / max).toFixed(1)}%"></i></span></button>`; }).join("")
    + `<button class="btn bk-exp" id="bk-export">Export ${tsel ? "this thread" : "the project"}…</button>`;
  const unsaved = draft && !bibleOpen && dirty() && list.some(p => p.id === activeId);
  const main = $("book-main"), y = main.scrollTop;
  main.innerHTML = (unsaved ? `<div class="bk-note">Includes unsaved changes to “${esc(draft.title || "Untitled")}”.</div>` : "")
    + (list.length ? list.map((p, i) => { const t = typeOf(p.kind), th = threadById(threadOf(p)), lab = threadLabel(p, true);
        return (i ? `<div class="bk-orn" aria-hidden="true"><span></span></div>` : "")
        + `<article class="bk-art" id="bk-${i}" style="--c:var(--${t.color || "c1"})"><div class="bk-head">${mt || lab ? `<div class="bk-kind">${mt ? `<span>${esc(t.name)}</span>` : ""}${lab ? `<span class="bk-thr">${multi ? `<i style="background:${tcol(th)}"></i>` : ""}${esc(lab)}</span>` : ""}</div>` : ""}<h1>${esc(p.title || "Untitled")}</h1>`
        + `<div class="bk-meta">${fmtN(wc[i])} words, ${(STATUS_LABEL[p.status] || "").toLowerCase()}<button data-edit="${esc(p.id)}">Edit</button></div></div>`
        + (p.text && p.text.trim() ? `<div class="prose">${md(p.text)}</div>` : `<p class="bk-empty">No text yet.</p>`) + `</article>`; }).join("")
      : `<p class="bk-empty">${tsel ? "This thread has no pieces to show." : "No pieces to show."}</p>`);
  highlight(main, query);
  main.scrollTop = y;
}
function setMode(m){
  mode=m; $("m-edit").setAttribute("aria-pressed",m==="edit"); $("m-prev").setAttribute("aria-pressed",m==="preview");
  $("f-text").hidden=m!=="edit"; $("preview").hidden=m!=="preview";
  if(m==="preview") renderPreview(); else $("f-text").focus();
  writingModeChanged();
}
function setFocus(on){
  document.body.classList.toggle("focus",on);
  $("b-focus").textContent=on?"Exit focus":"Focus";
  if(on&&mode==="edit") $("f-text").focus();
  writingModeChanged();
}
function renderPreview(){ const pv=$("preview"); pv.innerHTML=draft?md(draft.text):""; highlight(pv, query); }

async function save(){
  if(!draft||saving) return false;
  if(snapTimer) pushHist();
  readFields(); saving=true; refreshState("Saving…");
  if(bibleOpen){
    try{ await cur.impl.saveRoot(bibleFile(), draft.text.replace(/\s+$/,"")+"\n"); bibleExists=true; savedSig=sig(draft); savedWords=words(draft.text); saving=false; refreshState(); rescan.last=Date.now(); return true; }
    catch(e){ saving=false; refreshState(errText(e),"err"); return false; }
  }
  const oldId=draft.id;
  const newIdv = draft.title!==savedTitle ? uniqueId(draft.title||"untitled", oldId) : oldId;
  const p={id:newIdv}; FIELDS.forEach(f=>p[f]=draft[f]);
  try{
    await cur.impl.savePiece(p);
    if(newIdv!==oldId){
      try{ await cur.impl.removePiece(oldId); }catch(e){}
      cur.meta.order=pieces.map(x=>x.id===oldId?newIdv:x.id);
      renamePieceInMeta(oldId,newIdv);
      await cur.impl.saveMeta(cur.meta);
      if(typeof renamePieceRefs==="function") await renamePieceRefs(oldId,newIdv);
      activeId=newIdv; draft.id=newIdv;
    }
    const i=pieces.findIndex(x=>x.id===oldId); if(i>=0) pieces[i]=p;
    savedSig=sig(draft); savedTitle=draft.title; savedWords=words(draft.text); saving=false; refreshState(); layout(); rescan.last=Date.now();
    if(bookOpen) renderBook();
    if(typeof drawView==="function"&&view!=="timeline"&&view!=="preview") drawView(view);
    return true;
  }catch(e){ saving=false; refreshState(errText(e),"err"); return false; }
}

/* ---------- piece operations ---------- */
function setInserting(on){
  inserting = on; document.body.classList.toggle("inserting", on); $("insbar").hidden = !on;
  $("b-add").setAttribute("aria-pressed", String(on));
  if (on) { if (view !== "timeline") setView("timeline"); hidePopup(); }
}
async function addPiece(){
  if (!cur) return;
  if (!pieces.length && threads().length < 2) { await addPieceAt(0); return; }
  setInserting(!inserting);
}
/* `at` is a position in the current layout (reading order or story time); `tid` is the thread. */
async function addPieceAt(at, tid){
  if (!cur) return;
  setInserting(false);
  if (draft && !(await confirmLeave("Add a piece"))) return;
  const ids = axisIds(); at = Math.max(0, Math.min(at, ids.length));
  tid = threadById(tid) ? tid : threads()[0].id;
  const a = byId(ids[at - 1]) || byId(ids[at]);
  const p = {id: uniqueId("untitled"), title: "Untitled", kind: a ? typeOf(a.kind).id : types()[0].id, status: "idea", when: "", summary: "", notes: "", text: ""};
  try { await cur.impl.savePiece(p); } catch (e) { toast(errText(e)); return; }
  if (axis === "story") {
    const prev = at > 0 ? pieces.indexOf(byId(ids[at - 1])) + 1 : 0;
    const so = ids.slice(); so.splice(at, 0, p.id); cur.meta.storyOrder = so;
    pieces.splice(prev, 0, p);
  } else {
    pieces.splice(at, 0, p);
    if ((cur.meta.storyOrder || []).length) cur.meta.storyOrder = mergeOrder(cur.meta.storyOrder, pieces.map(x => x.id));
  }
  setPlacement(p.id, tid);
  cur.meta.order = pieces.map(x => x.id); await saveMeta();
  if (bookOpen) renderBook();
  shutSide(); await openSide(p.id);
  $("details").hidden = false; $("b-details").setAttribute("aria-expanded", "true");
  $("f-title").select();
}
/* Moves a piece to position `to` of the current layout's order and, optionally, to another thread. */
async function movePiece(id, to, tid){
  const ids = axisIds(), from = ids.indexOf(id), p = byId(id); if (from < 0) return;
  const old = threadOf(p); tid = threadById(tid) ? tid : old;
  to = Math.max(0, Math.min(to, ids.length - 1));
  if (to === from && tid === old) { layout(); return; }
  await change(tid !== old ? `Move “${p.title || "Untitled"}” to “${threadById(tid).title}”` : `Move “${p.title || "Untitled"}”`, async () => {
    const rest = ids.filter(x => x !== id); rest.splice(to, 0, id);
    if (axis === "story") cur.meta.storyOrder = rest;
    else { pieces = rest.map(byId); cur.meta.order = rest; }
    setPlacement(id, tid);
    await saveMeta();
  });
  layout(); if (draft) refreshState(); if (bookOpen) renderBook();
}
async function move(dir){
  const i = axisIds().indexOf(activeId); if (i < 0) return;
  await movePiece(activeId, i + dir);
}
async function deletePiece(id){
  const p = byId(id); if (!p || !cur) return;
  const isOpen = !bibleOpen && activeId === id;
  const where = cur.source === "folder" ? ` The file pieces/${id} will be deleted from the folder.` : "";
  const unsaved = isOpen && dirty() ? " Its unsaved changes will be lost." : "";
  const c = await ask(`Delete “${(isOpen ? draft.title : p.title) || "Untitled"}” and its text?${where}${unsaved} You can undo this on the timeline (Ctrl+Z).`, [["del", "Delete piece", "danger"], ["cancel", "Cancel"]]);
  if (c !== "del") return;
  const ok = await change(`Delete “${p.title || "Untitled"}”`, async () => {
    try { await cur.impl.removePiece(id); } catch (e) { toast(errText(e)); return false; }
    pieces = pieces.filter(x => x.id !== id); cur.meta.order = pieces.map(x => x.id);
    cur.meta.storyOrder = (cur.meta.storyOrder || []).filter(x => x !== id); delete cur.meta.placement[id];
    await saveMeta();
  });
  if (!ok) return;
  if (isOpen) shutSide();
  if (popupId === id) popupId = null;
  layout(); if (bookOpen) renderBook(); toast("Piece deleted. Ctrl+Z on the timeline brings it back.");
}
async function delPiece(){ if (activeId) await deletePiece(activeId); }
async function setWhen(id, v){
  const p = byId(id); if (!p) return; v = v.trim();
  if ((p.when || "") === v) return;
  await change(`Story time of “${p.title || "Untitled"}”`, async () => {
    p.when = v; if (!(await savePieceFile(p))) return false;
    patchDraft(id, "when", v);
  });
  layout(); if (bookOpen) renderBook();
}

/* ---------- threads ---------- */
async function newThread(){
  if (!cur) return;
  const T = threads(), used = new Set(T.map(t => t.color));
  const t = {id: newId("t"), title: "New thread", color: THREAD_COLORS.find(c => !used.has(c)) || THREAD_COLORS[T.length % THREAD_COLORS.length], from: null, into: null};
  if (T.length === 1 && T[0].title === "Main thread") T[0].title = cur.meta.title || "Main thread";
  await change("New thread", async () => { cur.meta.threads.push(t); await saveMeta(); });
  layout(); if (bookOpen) renderBook();
  focusThreadTitle(t.id);
  toast("New thread added. Click a + on its line to add a piece, or drag pieces onto it.");
}
async function threadAction(a, tid){
  const t = threadById(tid); if (!t) return;
  const T = threads(), k = T.indexOf(t), title = t.title;
  lmenu = null;
  if (a === "rename") { layout(); focusThreadTitle(tid); return; }
  if (a === "solo") { solo = solo === tid ? null : tid; layout(); return; }
  if (a === "read") { bookThread = tid; setView("preview"); return; }
  if (a === "unfrom") await change(`Detach “${title}”`, async () => { t.from = null; await saveMeta(); });
  if (a === "uninto") await change(`Stop joining “${title}”`, async () => { t.into = null; await saveMeta(); });
  if (a === "up" || a === "down") {
    const j = a === "up" ? k - 1 : k + 1; if (j < 0 || j >= T.length) return;
    await change(`Move “${title}” ${a}`, async () => {
      const first = T[0].id;
      pieces.forEach(p => { if (!cur.meta.placement[p.id]) cur.meta.placement[p.id] = first; });
      [T[k], T[j]] = [T[j], T[k]];
      pieces.forEach(p => setPlacement(p.id, cur.meta.placement[p.id]));
      await saveMeta();
    });
  }
  if (a === "remove") {
    const to = T[k > 0 ? k - 1 : 1], n = piecesIn(tid).length;
    const c = await ask(`Remove the thread “${title}”?${n ? ` Its ${n} piece${n > 1 ? "s" : ""} move to “${to.title}”.` : ""} No file is deleted, and you can undo this.`, [["ok", "Remove thread", "danger"], ["cancel", "Cancel"]]);
    if (c !== "ok") return;
    await change(`Remove thread “${title}”`, async () => {
      const first = T[0].id;
      pieces.forEach(p => { if (!cur.meta.placement[p.id]) cur.meta.placement[p.id] = first; });
      pieces.forEach(p => { if (cur.meta.placement[p.id] === tid) cur.meta.placement[p.id] = to.id; });
      T.splice(k, 1);
      T.forEach(x => { if (x.from && !byId(x.from)) x.from = null; });
      pieces.forEach(p => setPlacement(p.id, cur.meta.placement[p.id]));
      if (solo === tid) solo = null;
      await saveMeta();
    });
  }
  layout(); if (bookOpen) renderBook();
}
async function setThreadColor(tid, color){
  const t = threadById(tid); if (!t || t.color === color) return;
  await change(`Color of “${t.title}”`, async () => { t.color = color; await saveMeta(); });
  layout();
}
async function renameThread(tid, title){
  const t = threadById(tid); title = title.replace(/\s+/g, " ").trim();
  if (!t || !title || title === t.title) { layout(); return; }
  await change(`Rename “${t.title}”`, async () => { t.title = title; await saveMeta(); });
  layout(); if (bookOpen) renderBook();
}
function splitDialog(id){
  const p = byId(id), ids = axisIds(), k = ids.indexOf(id), tid = threadOf(p), from = threadById(tid);
  const later = piecesIn(tid, ids).filter(q => ids.indexOf(q.id) > k);
  const m = openModal(`<h3>Split the thread</h3>
    <label class="f">Title of the new thread, which splits after “${esc(p.title || "Untitled")}”<input class="in" id="sp-title" value="New thread" maxlength="80"></label>
    <div class="sect">Pieces that follow the new thread</div>
    <fieldset class="checks">${later.map(q => `<label class="opt"><input type="checkbox" value="${esc(q.id)}"> <span>${esc(q.title || "Untitled")}</span></label>`).join("")}</fieldset>
    <div class="merr" id="sp-err" role="alert"></div>
    <div class="row"><button class="btn" data-x="cancel">Cancel</button><button class="btn primary" data-x="go">Split thread</button></div>`);
  const el = m.el; setTimeout(() => el.querySelector("#sp-title").select(), 0);
  el.addEventListener("change", () => { el.querySelector("#sp-err").textContent = ""; });
  el.querySelector("[data-x=cancel]").onclick = () => m.close();
  el.querySelector("[data-x=go]").onclick = async () => {
    const chosen = [...el.querySelectorAll("input[type=checkbox]:checked")].map(c => c.value);
    if (!chosen.length) { el.querySelector("#sp-err").textContent = "Choose at least one piece for the new thread."; return; }
    const title = el.querySelector("#sp-title").value.trim() || "New thread";
    m.close();
    const T = threads(), used = new Set(T.map(t => t.color));
    if (T.length === 1 && T[0].title === "Main thread") T[0].title = cur.meta.title || "Main thread";
    await change(`Split “${title}” from “${from.title}”`, async () => {
      const t = {id: newId("t"), title, color: THREAD_COLORS.find(c => !used.has(c)) || "c1", from: id, into: null};
      T.splice(T.indexOf(from) + 1, 0, t); chosen.forEach(q => setPlacement(q, t.id)); await saveMeta();
    });
    popupId = null; layout(); if (bookOpen) renderBook();
  };
}
function joinDialog(id){
  const p = byId(id), ids = axisIds(), k = ids.indexOf(id), tid = threadOf(p), into = threadById(tid);
  const cands = threads().filter(t => t.id !== tid && piecesIn(t.id, ids).some(q => ids.indexOf(q.id) < k));
  const m = openModal(`<h3>Join a thread</h3>
    <p>Which thread joins “${esc(into.title)}” at “${esc(p.title || "Untitled")}”?</p>
    <fieldset class="checks">${cands.map((t, i) => { const after = piecesIn(t.id, ids).filter(q => ids.indexOf(q.id) > k).length;
      return `<label class="opt"><input type="radio" name="jt" value="${esc(t.id)}"${i === 0 ? " checked" : ""}> <span><span style="color:${tcol(t)}">●</span> ${esc(t.title)}${after ? `<small>Its ${after} later piece${after > 1 ? "s" : ""} move into “${esc(into.title)}”.</small>` : ""}</span></label>`; }).join("")}</fieldset>
    <div class="row"><button class="btn" data-x="cancel">Cancel</button><button class="btn primary" data-x="go">Join threads</button></div>`);
  const el = m.el;
  el.querySelector("[data-x=cancel]").onclick = () => m.close();
  el.querySelector("[data-x=go]").onclick = async () => {
    const t = threadById(el.querySelector("input[name=jt]:checked").value); m.close();
    await change(`Join “${t.title}” into “${into.title}”`, async () => {
      piecesIn(t.id, ids).filter(q => ids.indexOf(q.id) > k).forEach(q => setPlacement(q.id, tid));
      t.into = id; await saveMeta();
    });
    popupId = null; layout(); if (bookOpen) renderBook();
  };
}
async function arrangeByDates(){
  const ids = storyIds(), next = arrangedByDates(ids);
  if (!pieces.some(p => whenKey(p.when) != null)) { toast("No piece has a story-time date yet. Add one in a piece’s pop-up."); return; }
  if (JSON.stringify(next) === JSON.stringify(ids)) { toast("The pieces with a date are already in date order"); return; }
  const done = await change("Arrange by dates", async () => { cur.meta.storyOrder = next; await saveMeta(); });
  layout(); toast(done ? "Pieces with a date are now in date order" : "The pieces are already in date order");
}

/* ---------- dragging: pieces to reorder or move between threads, the background to scroll ---------- */
function laneNear(y){
  const T = threads(); if (T.length < 2) return T[0].id;
  let best = T[0], bd = Infinity; T.forEach((t, k) => { const d = Math.abs(TOP + k * LANE_H - y); if (d < bd) { bd = d; best = t; } });
  return best.id;
}
function dragMove(e){
  if (pan) {
    const dx = e.clientX - pan.x0, dy = e.clientY - pan.y0;
    if (!pan.moved && Math.hypot(dx, dy) < 5) return;
    pan.moved = true; $("track").classList.add("panning");
    $("track").scrollLeft = pan.sl - dx; $("track").scrollTop = pan.st - dy; return;
  }
  if (!drag) return;
  const multi = threads().length > 1;
  if (!drag.started) {
    if (Math.abs(e.clientX - drag.x0) < 6 && (!multi || Math.abs(e.clientY - drag.y0) < 6)) return;
    drag.started = true; hidePopup(); document.body.classList.add("dragging"); drag.el.classList.add("lifted");
    drag.ind = document.createElement("div"); drag.ind.className = "dropind"; $("canvas").append(drag.ind);
  }
  const r = $("canvas").getBoundingClientRect(), x = e.clientX - r.left, y = multi ? e.clientY - r.top : drag.y;
  drag.el.style.left = x + "px"; if (multi) drag.el.style.top = y + "px";
  const others = axisIds().filter(id => id !== drag.id).map(byId), to = others.filter(p => p._x < x).length;
  drag.to = to; drag.lane = laneNear(y);
  const a = others[to - 1], b = others[to], ly = multi ? TOP + threads().findIndex(t => t.id === drag.lane) * LANE_H : drag.y;
  drag.ind.style.left = (a && b ? (a._x + b._x) / 2 : a ? a._x + 80 : b ? b._x - 80 : x) + "px"; drag.ind.style.top = ly + "px";
  const tr = $("track"), tb = tr.getBoundingClientRect(), tw = multi ? TITLES_W : 0;
  if (e.clientX < tb.left + tw + 70) tr.scrollLeft -= 14; else if (e.clientX > tb.right - 70) tr.scrollLeft += 14;
  if (multi) { if (e.clientY < tb.top + 40) tr.scrollTop -= 12; else if (e.clientY > tb.bottom - 40) tr.scrollTop += 12; }
}
async function dragEnd(e, cancel){
  if (pan) { const moved = pan.moved; pan = null; $("track").classList.remove("panning"); if (moved) { suppressClick = true; setTimeout(() => { suppressClick = false; }, 60); } return; }
  if (!drag) return;
  const d = drag; drag = null;
  if (!d.started) return;
  suppressClick = true; setTimeout(() => { suppressClick = false; }, 60);
  document.body.classList.remove("dragging");
  const ids = axisIds(), from = ids.indexOf(d.id), old = threadOf(byId(d.id));
  if (!cancel && d.to != null && (d.to !== from || d.lane !== old)) { await movePiece(d.id, d.to, d.lane); toast(axis === "story" ? "Story-time order saved" : "Order saved"); }
  else layout();
}
let pan = null;
async function importFiles(files){
  if(!cur||!files.length) return;
  let n=0;
  for(const f of files){
    const p=parsePiece(await f.text(), f.name);
    if(!types().some(t=>t.id===p.kind)) p.kind=types()[0].id;
    p.id=uniqueId(p.title);
    try{ await cur.impl.savePiece(p); pieces.push(p); n++; }catch(e){ toast(errText(e)); break; }
  }
  cur.meta.order=pieces.map(x=>x.id); await saveMeta(); layout();
  if(n) toast(`Imported ${n} piece${n>1?"s":""}`);
}
async function importProjectFolder(files){
  files=[...files]; if(!files.length) return;
  const rel=f=>(f.webkitRelativePath||f.name).split("/").slice(1).join("/");
  let meta=null; const mf=files.find(f=>rel(f)==="linetime.json");
  if(mf){ try{ meta=JSON.parse(await mf.text()); }catch(e){ toast("linetime.json in that folder can’t be read."); return; } }
  const root=(files[0].webkitRelativePath||"").split("/")[0]||"Imported project";
  meta=normalizeMeta(meta, root);
  const rootMd=files.filter(f=>/^[^/]+\.md$/i.test(rel(f)));
  let bf=rootMd.find(f=>rel(f)===(meta.bibleFile||"story-bible.md"));
  if(!bf&&!meta.bibleFile){ const c=rootMd.filter(f=>/bible/i.test(rel(f))); if(c.length===1){ bf=c[0]; meta.bibleFile=rel(bf); } }
  let mdf=files.filter(f=>/^pieces\/[^/]+\.(md|markdown|txt)$/i.test(rel(f)));
  if(!mdf.length) mdf=rootMd.filter(f=>f!==bf);
  const rec={meta, pieces:{}};
  if(bf) rec.bible=await bf.text();
  for(const f of mdf){ const p=parsePiece(await f.text(), f.name); const {id,...b}=p; rec.pieces[id]=b; }
  rec.coll={}; rec.bin={}; rec.root={};
  for(const n of ["dictionary.txt","vocabulary.md"]){ const f=files.find(f=>rel(f).toLowerCase()===n); if(f) rec.root[n]=await f.text(); }
  for(const sub of ["characters","world","brainstorm"]){
    rec.coll[sub]={};
    for(const f of files.filter(f=>new RegExp("^"+sub+"/[^/]+\\.md$","i").test(rel(f)))) rec.coll[sub][f.name]=await f.text();
  }
  for(const f of files.filter(f=>/^brainstorm\/images\/[^/]+$/i.test(rel(f))&&!f.name.startsWith("."))) rec.bin[rel(f)]=await blobToDataURL(f);
  if(!mf) meta.order=Object.keys(rec.pieces).sort();
  const key=newId("b");
  try{ await idb.set("proj:"+key, rec); }catch(e){ toast(errText(e)); return; }
  await openEntry({key, source:"browser", title:meta.title});
  toast(`Imported ${Object.keys(rec.pieces).length} pieces`);
}

/* ---------- export ---------- */
function buildLatex(p, list, opt){
  const pieceAs = opt.pieceAs, isBook = pieceAs !== "section";
  const head = pieceAs === "section" ? ["subsection","subsubsection","paragraph"] : ["section","subsection","subsubsection"];
  const thr = opt.thread && threadById(opt.thread);
  const folder = slug(p.title + (thr ? " " + thr.title : "")), files = [], inputs = [];
  let lastThread = null;
  list.forEach((pc, i) => {
    const name = `chapters/${String(i + 1).padStart(2, "0")}-${slug(pc.title)}.tex`;
    const cmd = pieceAs === "section" ? "section" : pieceAs === "unnumbered" ? "chapter*" : "chapter";
    let body = `% ${pc.title || "Untitled"}\n\\${cmd}{${texInline(pc.title || "Untitled")}}`;
    if (pieceAs === "unnumbered") body += `\n\\addcontentsline{toc}{chapter}{${texInline(pc.title || "Untitled")}}`;
    const lab = opt.labels ? threadLabel(pc, opt.axis === "story") : "";
    if (lab) body += `\n\\threadlabel{${texInline(lab)}}`;
    const b = tex(pc.text || "", head);
    body += "\n\n" + (b || "% No text yet.") + "\n";
    files.push({name: `${folder}/${name}`, text: body});
    const tid = threadOf(pc);
    if (opt.parts && !thr && threads().length > 1 && tid !== lastThread) { inputs.push(`\\part*{${texInline(threadById(tid).title)}}`); lastThread = tid; }
    inputs.push(`\\input{${name.replace(/\.tex$/, "")}}`);
  });
  const fonts = opt.engine === "lualatex" ? "\\usepackage{fontspec}" : "\\usepackage[utf8]{inputenc}\n\\usepackage[T1]{fontenc}\n\\usepackage{lmodern}";
  const pre = (opt.preamble || "").trim(), title = (p.title || "Untitled project") + (thr ? " — " + thr.title : "");
  const main = [
    `% ${title}: generated by Linetime on ${new Date().toISOString().slice(0, 10)}`,
    `% Compile with ${opt.engine === "lualatex" ? "LuaLaTeX or XeLaTeX" : "pdfLaTeX"}.`,
    `\\documentclass[11pt]{${isBook ? "book" : "article"}}`, fonts, "\\usepackage{microtype}",
    ...(pre ? ["", "% Project preamble additions", pre] : []),
    "", "% Scene break used for --- in Markdown",
    "\\providecommand{\\scenebreak}{\\par\\begin{center}\\rule{3.33cm}{0.4pt}\\end{center}\\par}",
    "% Thread and story-time label under a piece's title",
    "\\providecommand{\\threadlabel}[1]{\\par\\noindent{\\itshape #1}\\par\\medskip}",
    "", `\\title{${texInline(title)}${p.subtitle ? `\\\\[0.5em]\\large ${texInline(p.subtitle)}` : ""}}`,
    `\\author{${texInline(p.author || "")}}`, "\\date{}",
    "", "\\begin{document}", "\\maketitle", "", ...inputs, "", "\\end{document}", ""
  ].join("\n");
  files.unshift({name: `${folder}/main.tex`, text: main});
  return makeZip(files);
}
function buildMarkdown(p, list, opt){
  const thr = opt.thread && threadById(opt.thread);
  const head = thr ? `# ${p.title || "Untitled project"}: ${thr.title}\n\n` : "";
  return head + list.map(x => { const lab = opt.labels ? threadLabel(x, opt.axis === "story") : "";
    return `${thr ? "##" : "#"} ${x.title || "Untitled"}\n\n${lab ? `*${lab.replace(/\*/g, "\\*")}*\n\n` : ""}${(x.text || "").trim()}\n`; }).join("\n");
}
async function projectZip(){
  const folder = slug(cur.meta.title), meta = {...cur.meta, order: pieces.map(p => p.id)};
  let bible = null; try { bible = await cur.impl.readRoot(bibleFile()); } catch (e) {}
  const extra = [];
  for (const f of ["dictionary.txt", "vocabulary.md"]) { try { const t = await cur.impl.readRoot(f); if (t !== null) extra.push({name: `${folder}/${f}`, text: t}); } catch (e) {} }
  for (const sub of ["characters", "world", "brainstorm"]) {
    try { for (const f of await cur.impl.listIn(sub)) extra.push({name: `${folder}/${sub}/${f.id}`, text: f.text}); } catch (e) {}
  }
  try { for (const f of await cur.impl.listBin("brainstorm/images")) extra.push({name: `${folder}/brainstorm/images/${f.name}`, bytes: f.bytes}); } catch (e) {}
  return makeZip([{name: `${folder}/linetime.json`, text: JSON.stringify(meta, null, 2) + "\n"},
    ...(bible !== null ? [{name: `${folder}/${bibleFile()}`, text: bible}] : []),
    ...pieces.map(p => ({name: `${folder}/pieces/${p.id}`, text: serializePiece(p)})), ...extra]);
}
function exportDialog(preset){
  const p = project(); if (!p) return;
  const L = p.latex || {}, open = !!draft && !bibleOpen, T = threads(), multi = T.length > 1;
  const fmt0 = L.lastFormat || "md", th0 = preset && preset.thread || "", ax0 = preset && preset.axis || "reading";
  const m = openModal(`<h3>Export</h3>
    <div class="grid">
      <fieldset><legend>Format</legend>
        <label class="opt"><input type="radio" name="fmt" value="md" ${fmt0 === "md" ? "checked" : ""}> <span>Markdown<small>One .md file</small></span></label>
        <label class="opt"><input type="radio" name="fmt" value="latex" ${fmt0 === "latex" ? "checked" : ""}> <span>LaTeX<small>A .zip with main.tex and one file per piece</small></span></label>
        <label class="opt"><input type="radio" name="fmt" value="project" ${fmt0 === "project" ? "checked" : ""}> <span>Linetime project<small>A .zip of the project folder, for backup or another computer</small></span></label>
      </fieldset>
      <fieldset id="x-scope"><legend>What</legend>
        <label class="opt"><input type="radio" name="scope" value="all" ${th0 ? "" : "checked"}> Whole project</label>
        ${multi ? `<label class="opt"><input type="radio" name="scope" value="thread" ${th0 ? "checked" : ""}> <span>One thread <select id="x-thread" aria-label="Thread">${T.map(t => `<option value="${esc(t.id)}"${t.id === th0 ? " selected" : ""}>${esc(t.title)}</option>`).join("")}</select></span></label>` : ""}
        <label class="opt"><input type="radio" name="scope" value="piece" ${open ? "" : "disabled"}> Open piece only${open ? "" : " <small>Open a piece first</small>"}</label>
        <label class="f" id="x-axisw">Order<select id="x-axis"><option value="reading">Reading order</option><option value="story"${ax0 === "story" ? " selected" : ""}>Story time</option></select></label>
      </fieldset>
    </div>
    <div id="x-labels"><div class="sect">Labels</div>
      ${multi ? `<label class="opt"><input type="checkbox" id="x-lab" ${L.threadLabels === false ? "" : "checked"}> <span>Label each piece with its thread<small id="x-labnote">Under the piece’s title. With story-time order, the label also gives the date.</small></span></label>`
        : `<label class="opt"><input type="checkbox" id="x-lab" ${L.threadLabels ? "checked" : ""}> <span>Label each piece with its story time<small>Under the piece’s title, when the piece has a date and the order is story time.</small></span></label>`}
      ${multi ? `<label class="opt" id="x-partsw"><input type="checkbox" id="x-parts" ${L.parts ? "checked" : ""}> <span>Start a new part whenever the thread changes<small>LaTeX only, for the whole project</small></span></label>` : ""}
    </div>
    <div id="x-latex">
      <div class="sect">LaTeX options</div>
      <div class="grid">
        <label class="f">Each piece becomes
          <select id="x-as"><option value="chapter">A chapter</option><option value="unnumbered">An unnumbered chapter</option><option value="section">A section (article class)</option></select></label>
        <label class="f">Engine
          <select id="x-engine"><option value="pdflatex">pdfLaTeX</option><option value="lualatex">LuaLaTeX or XeLaTeX</option></select></label>
        <div class="hint wide" id="x-uni" hidden></div>
        <details class="wide"><summary>Preamble additions</summary>
          <textarea class="in code" id="x-pre" rows="5" spellcheck="false" placeholder="\\usepackage[paperwidth=6in,paperheight=9in]{geometry}"></textarea>
          <div class="hint">Added after the default packages. To change the scene break or the thread label, define <code>\\scenebreak</code> or <code>\\threadlabel</code> here.</div></details>
      </div>
    </div>
    <div id="x-skipw"><div class="sect"></div>
    <label class="opt"><input type="checkbox" id="x-skip" ${L.skipIdeas === false ? "" : "checked"}> Leave out pieces with status Idea</label></div>
    <div class="row"><button class="btn" data-x="cancel">Cancel</button><button class="btn primary" data-x="go">Export</button></div>`, true);
  const el = m.el, q = s => el.querySelector(s);
  q("#x-as").value = L.pieceAs || "chapter"; q("#x-engine").value = L.engine || "pdflatex"; q("#x-pre").value = L.preamble || "";
  const odd = [...new Set((pieces.map(x => x.title + x.text).join("") + (draft ? draft.text : "")).match(/[^\u0000-\u017F\u2000-\u206F\u20AC\u2122]/gu) || [])];
  const sync = () => {
    const f = q("input[name=fmt]:checked").value, scope = q("input[name=scope]:checked").value;
    q("#x-latex").hidden = f !== "latex"; q("#x-scope").hidden = f === "project"; q("#x-skipw").hidden = f === "project" || scope === "piece";
    q("#x-labels").hidden = f === "project"; q("#x-axisw").hidden = scope === "piece";
    if (q("#x-partsw")) q("#x-partsw").hidden = f !== "latex" || scope !== "all";
    const u = q("#x-uni"), pdf = q("#x-engine").value === "pdflatex", sample = odd.slice(0, 8).join(" ") + (odd.length > 8 ? " …" : "");
    u.hidden = !odd.length;
    u.textContent = pdf ? `The text contains characters that pdfLaTeX can’t typeset by default (${sample}). LuaLaTeX or XeLaTeX with a font that covers them avoids errors.`
      : `The text contains ${sample}. Choose a main font that covers these characters, for example with \\setmainfont in the preamble additions.`;
  };
  el.querySelectorAll("input[name=fmt],input[name=scope]").forEach(r => r.onchange = sync); q("#x-engine").onchange = sync;
  if (q("#x-thread")) q("#x-thread").onchange = () => { q("input[name=scope][value=thread]").checked = true; sync(); };
  sync();
  q("[data-x=cancel]").onclick = () => m.close();
  q("[data-x=go]").onclick = async () => {
    const fmt = q("input[name=fmt]:checked").value, scope = q("input[name=scope]:checked").value;
    const labels = q("#x-lab").checked, parts = !!(q("#x-parts") && q("#x-parts").checked);
    const latex = {...L, pieceAs: q("#x-as").value, engine: q("#x-engine").value, preamble: q("#x-pre").value, skipIdeas: q("#x-skip").checked, lastFormat: fmt, threadLabels: labels, parts};
    const opt = {...latex, axis: q("#x-axis").value, thread: scope === "thread" ? q("#x-thread").value : "", labels, parts};
    m.close();
    if (JSON.stringify(latex) !== JSON.stringify(L)) { cur.meta.latex = latex; await saveMeta(); }
    if (fmt === "project") { download(slug(p.title) + "-linetime.zip", await projectZip()); return; }
    let list = scope === "piece" ? [{...byId(activeId), ...draft}] : bookList(opt.thread, opt.axis);
    if (scope !== "piece" && latex.skipIdeas) list = list.filter(x => x.status !== "idea");
    if (!list.length) { toast(opt.thread ? "Nothing to export: this thread has no pieces to export" : "Nothing to export: every piece has status Idea"); return; }
    const base = scope === "piece" ? slug(list[0].title) : slug(p.title + (opt.thread ? " " + threadById(opt.thread).title : ""));
    if (fmt === "md") download(base + ".md", buildMarkdown(p, list, opt));
    else download(base + "-latex.zip", buildLatex(p, list, opt));
  };
}

/* ---------- project dialogs ---------- */
function newProjectDialog(){
  const m=openModal(`<h3>New project</h3>
    <label class="f">Title<input class="in" id="np-title" placeholder="For example, the title of the book"></label>
    <div class="sect">Types of piece</div>
    <fieldset>${Object.entries(TEMPLATES).map(([k,t],i)=>`<label class="opt"><input type="radio" name="tpl" value="${k}" ${i===0?"checked":""}><span>${esc(t.label)}<small>${esc(t.note)}</small></span></label>`).join("")}</fieldset>
    <div class="hint">You can rename, add or remove types later in the project settings.</div>
    <div class="sect"${DESKTOP?" hidden":""}>Where to keep it</div>
    <fieldset>
      <label class="opt"${DESKTOP?" hidden":""}><input type="radio" name="loc" value="folder" ${FS?"checked":"disabled"}><span>In a folder on this computer<small>${FS?"You choose where. Linetime creates a folder named after the project, with one Markdown file per piece.":"This browser can’t write to folders. Chrome, Edge and other Chromium browsers can."}</small></span></label>
      <label class="opt"${DESKTOP?" hidden":""}><input type="radio" name="loc" value="browser" ${FS?"":"checked"}><span>In this browser<small>Stays in this browser’s storage on this computer. Use Export to keep copies as files.</small></span></label>
    </fieldset>
    <div class="row"><button class="btn" data-x="cancel">Cancel</button><button class="btn primary" data-x="go">${FS?"Choose location and create":"Create project"}</button></div>`);
  const el=m.el, inp=el.querySelector("#np-title"); setTimeout(()=>inp.focus(),0);
  el.querySelectorAll("input[name=loc]").forEach(r=>r.onchange=()=>{ el.querySelector("[data-x=go]").textContent=el.querySelector("input[name=loc]:checked").value==="folder"?"Choose location and create":"Create project"; });
  el.querySelector('[data-x=cancel]').onclick=()=>m.close();
  const go=async()=>{
    const title=inp.value.trim()||"Untitled project", tpl=el.querySelector('input[name=tpl]:checked').value, loc=el.querySelector('input[name=loc]:checked').value;
    const meta=defaultMeta(title, tpl);
    if(loc==="folder"){
      let parent; try{ parent=await window.showDirectoryPicker({mode:"readwrite", id:"linetime-parent"}); }catch(e){ return; }
      const fname=title.replace(/[\\/:*?"<>|\u0000-\u001f]/g,"-").replace(/^[.\s]+|[.\s]+$/g,"")||"Untitled project";
      let dir;
      try{
        try{ await parent.getDirectoryHandle(fname); toast(`A folder named “${fname}” already exists there. Choose another location or title.`); return; }catch(e){}
        dir=await parent.getDirectoryHandle(fname,{create:true});
        await writeText(dir,"linetime.json",JSON.stringify(meta,null,2)+"\n"); await dir.getDirectoryHandle("pieces",{create:true});
      }catch(e){ toast(errText(e)); return; }
      m.close(); await openEntry({key:newId("f"), source:"folder", handle:dir, title});
    } else {
      const key=newId("b");
      try{ await idb.set("proj:"+key,{meta,pieces:{}}); }catch(e){ toast(errText(e)); return; }
      m.close(); await openEntry({key, source:"browser", title});
    }
  };
  el.querySelector('[data-x=go]').onclick=go;
  inp.addEventListener("keydown",e=>{ if(e.key==="Enter") go(); });
}
function settingsDialog(){
  const p=project(); if(!p) return;
  let tps=types().map(t=>({...t}));
  const used=id=>pieces.filter(x=>typeOf(x.kind).id===id).length;
  const folder=cur.source==="folder";
  const m=openModal(`<h3>Project settings</h3>
    <div class="grid">
      <label class="f wide">Title<input class="in" id="ps-title"></label>
      <label class="f">Subtitle<input class="in" id="ps-sub"></label>
      <label class="f">Author<input class="in" id="ps-author"></label>
    </div>
    <div class="sect">Types of piece</div>
    <div id="ps-types"></div>
    <button class="btn" id="ps-addtype">Add type</button>
    <div class="hint">Each type has its own marker on the timeline. Titles of types marked Italic are also set in the type’s color.</div>
    <div class="sect">Story bible</div>
    <label class="f">File name<input class="in" id="ps-bible" spellcheck="false"></label>
    <div class="hint">${folder?"A Markdown file in the project folder, next to linetime.json, not in the pieces folder.":"Stored with the project in this browser. The name is used when you export the project."}</div>
    <div class="sect">Writing</div>
    <div class="grid">
      <label class="f">Spelling language<select id="ps-lang">${SPELL_LANGS.map(([v,l])=>`<option value="${v}"${spellLang()===v?" selected":""}>${l}</option>`).join("")}</select></label>
      <div class="hint" style="align-self:end">For this project. Its own words go in dictionary.txt, its preferred forms in vocabulary.md, both next to linetime.json.</div>
    </div>
    <label class="opt"><input type="checkbox" id="ps-spell" ${wprefs.spell?"checked":""}> <span>Check spelling and vocabulary<small>When this is off, the system’s spell checker is used instead.</small></span></label>
    <label class="opt"><input type="checkbox" id="ps-hl" ${wprefs.highlight?"checked":""}> Highlight the paragraph being written</label>
    <label class="opt"><input type="checkbox" id="ps-tw" ${wprefs.typewriter?"checked":""}> <span>Typewriter scrolling in focus mode<small>Keeps the line being written at the same height on the screen.</small></span></label>
    <div class="hint">The three options above apply to every project on this computer.</div>
    <div class="sect">Storage</div>
    <div class="hint" style="font-size:14px">${folder?`Folder “${esc(cur.name)}” on this computer. Pieces are in its pieces subfolder.`:"Stored in this browser on this computer."}</div>
    <div class="row"><button class="btn danger left" data-x="del">${folder?"Remove from list":"Delete project"}</button><button class="btn" data-x="cancel">Cancel</button><button class="btn primary" data-x="go">Save settings</button></div>`, true);
  const el=m.el;
  el.querySelector("#ps-title").value=p.title||""; el.querySelector("#ps-sub").value=p.subtitle||""; el.querySelector("#ps-author").value=p.author||""; el.querySelector("#ps-bible").value=bibleFile();
  const draw=()=>{
    el.querySelector("#ps-types").innerHTML=tps.map((t,i)=>{ const u=used(t.id); return `<div class="trow" data-i="${i}">
      ${dotHTML(t)}
      <input class="in" data-k="name" value="${esc(t.name)}" aria-label="Type name">
      <select data-k="shape" aria-label="Marker shape">${SHAPES.map(([v,l])=>`<option value="${v}" ${t.shape===v?"selected":""}>${l}</option>`).join("")}</select>
      <select class="color" data-k="color" aria-label="Color">${COLORS.map(([v,l])=>`<option value="${v}" ${t.color===v?"selected":""}>${l}</option>`).join("")}</select>
      <label><input type="checkbox" data-k="emph" ${t.emph?"checked":""}> Italic</label>
      <button class="icon" data-k="rm" ${tps.length<2||u?"disabled":""} title="${u?`Used by ${u} piece${u>1?"s":""}; change their type first`:tps.length<2?"A project needs at least one type":"Remove type"}" aria-label="Remove type">×</button>
    </div>`; }).join("");
  };
  draw();
  el.querySelector("#ps-types").addEventListener("input",e=>{
    const row=e.target.closest(".trow"); if(!row) return; const t=tps[+row.dataset.i], k=e.target.dataset.k;
    if(k==="name") t.name=e.target.value; else if(k==="emph") t.emph=e.target.checked; else if(k){ t[k]=e.target.value; draw(); }
  });
  el.querySelector("#ps-types").addEventListener("click",e=>{ const b=e.target.closest("[data-k=rm]"); if(!b||b.disabled) return; tps.splice(+b.closest(".trow").dataset.i,1); draw(); });
  el.querySelector("#ps-addtype").onclick=()=>{ const c=COLORS[tps.length%COLORS.length][0]; tps.push({id:newId("t"),name:"New type",shape:"disc",color:c,emph:false}); draw(); el.querySelector(".trow:last-child input").select(); };
  el.querySelector('[data-x=cancel]').onclick=()=>m.close();
  el.querySelector('[data-x=go]').onclick=async()=>{
    tps.forEach(t=>t.name=t.name.trim()||"Untitled type");
    let bname=el.querySelector("#ps-bible").value.trim()||"story-bible.md";
    if(!/\.md$/i.test(bname)) bname+=".md";
    if(/[\\/:*?"<>|]/.test(bname)){ toast("The story bible’s file name can’t contain \\ / : * ? \" < > |"); return; }
    if(bname!==bibleFile()){
      if(bibleOpen && dirty()){ toast("Save or close the story bible before changing its file name."); return; }
      if(bibleOpen) shutSide();
      cur.meta.bibleFile=bname;
    }
    const lang=el.querySelector("#ps-lang").value, langChanged=lang!==spellLang();
    Object.assign(cur.meta,{title:el.querySelector("#ps-title").value.trim()||"Untitled project",subtitle:el.querySelector("#ps-sub").value.trim(),author:el.querySelector("#ps-author").value.trim(),types:tps});
    if(langChanged||cur.meta.spellLang) cur.meta.spellLang=lang;
    Object.assign(wprefs,{spell:el.querySelector("#ps-spell").checked,highlight:el.querySelector("#ps-hl").checked,typewriter:el.querySelector("#ps-tw").checked});
    m.close(); saveWprefs(); if(langChanged) writingLangChanged();
    if(await saveMeta()){ const r=recents.find(r=>r.key===cur.key); if(r){ r.title=cur.meta.title; saveRecents(); } toast("Settings saved"); }
    renderBrand(); layout();
  };
  el.querySelector('[data-x=del]').onclick=async()=>{
    m.close();
    const msg=folder?`Remove “${p.title}” from Linetime’s list? The folder and its files stay on your computer, and you can open it again later.`
      :`Delete the project “${p.title}” and all ${pieces.length} of its pieces from this browser? This can’t be undone. Export it first if you want a copy.`;
    const c=await ask(msg,[["del",folder?"Remove from list":"Delete project","danger"],["cancel","Cancel"]]);
    if(c!=="del") return;
    if(!(await leaveCurrent())) return;
    if(!folder){ try{ await idb.del("proj:"+cur.key); }catch(e){} }
    recents=recents.filter(r=>r.key!==cur.key); saveRecents();
    cur=null; pieces=[]; renderBrand(); layout(); $("storeNote").textContent="";
  };
}

/* ---------- modals ---------- */
function openModal(html, wide){
  const s=document.createElement("div"); s.className="scrim";
  s.innerHTML=`<div class="modal${wide?" wide-m":""}" role="dialog" aria-modal="true">${html}</div>`;
  const prev=document.activeElement;
  const close=()=>{ s.remove(); document.removeEventListener("keydown",k,true); prev&&prev.focus&&prev.focus(); };
  const k=e=>{ if(e.key==="Escape"){ e.stopPropagation(); close(); } };
  s.addEventListener("mousedown",e=>{ if(e.target===s) close(); });
  document.addEventListener("keydown",k,true); document.body.append(s);
  return {el:s.querySelector(".modal"), close};
}
function ask(msg, buttons){
  return new Promise(res=>{
    const m=openModal(`<p></p><div class="row"></div>`); m.el.querySelector("p").textContent=msg;
    let v="cancel"; const row=m.el.querySelector(".row"), obs=new MutationObserver(()=>{ if(!m.el.isConnected){ obs.disconnect(); res(v); } });
    obs.observe(document.body,{childList:true});
    buttons.slice().reverse().forEach(([val,label,cls])=>{ const b=document.createElement("button"); b.className="btn "+(cls||""); b.textContent=label; b.onclick=()=>{ v=val; m.close(); }; row.append(b); });
    row.lastChild.focus();
  });
}

/* ---------- external changes ---------- */
function onPieces(list){
  pieces=list;
  if(activeId){
    const p=byId(activeId);
    if(!p){ if(!dirty()){ shutSide(); toast("This piece was removed from the folder"); } }
    else {
      const inc={}; FIELDS.forEach(f=>inc[f]=p[f]??""); inc.kind=typeOf(inc.kind).id;
      if(!dirty() && sig(inc)!==savedSig){ loadDraft(p); toast("Reloaded: the file changed outside Linetime"); }
      else refreshState();
    }
  }
  if(popupId && !byId(popupId)) popupId=null;
  layout();
  if(bookOpen) renderBook();
}

/* ---------- quitting with unsaved changes (desktop) ---------- */
window.linetimeConfirmQuit = async function(){
  return await confirmLeave("Quit Linetime");
};

/* ---------- start ---------- */
async function init(){
  renderBrand(); layout();
  try{ recents=(await idb.get("recents"))||[]; }catch(e){ recents=[]; }
  if(DESKTOP) recents=recents.filter(r=>r.source==="folder"&&r.path).map(r=>({...r, handle:new LinetimeDesktop.DirHandle(r.path)}));
  if(!FS) recents=recents.filter(r=>r.source!=="folder");
  const last=[...recents].sort((a,b)=>(b.lastOpened||0)-(a.lastOpened||0))[0];
  if(last){
    if(last.source==="browser") await openEntry(last);
    else { try{ if(await last.handle.queryPermission({mode:"readwrite"})==="granted") await openEntry(last); }catch(e){} }
  }
  layout();
}

/* ---------- events ---------- */
$("brand").addEventListener("click",e=>{ e.stopPropagation(); toggleMenu(); });
$("pmenu").addEventListener("click",e=>{
  e.stopPropagation(); const b=e.target.closest("button"); if(!b) return; toggleMenu(false);
  const r=b.dataset.key&&recents.find(x=>x.key===b.dataset.key);
  if(r) openEntry(r); else ({new:newProjectDialog, open:pickFolder, importdir:()=>$("dirfile").click(), settings:settingsDialog, spell:checkProject})[b.dataset.mact]?.();
});
document.querySelector(".tabs").addEventListener("click",e=>{ const b=e.target.closest(".tab[data-view]"); if(b&&!b.disabled) setView(b.dataset.view); });
$("tbar").addEventListener("click",e=>{
  const t=e.target, ta=t.closest("[data-ta]")?.dataset.ta;
  if(ta==="newthread") newThread();
  else if(ta==="undo") undoTL(false);
  else if(ta==="redo") undoTL(true);
  else if(ta==="arrange") arrangeByDates();
  const ax=t.closest("[data-ax]"); if(ax&&axis!==ax.dataset.ax){ axis=ax.dataset.ax; hidePopup(); layout(); if(draft) refreshState(); $("track").scrollLeft=0; }
  if(t.closest("#sp-even")){ spacing="even"; layout(); }
  if(t.closest("#sp-len")){ spacing="length"; layout(); }
});
$("tbar").addEventListener("change",e=>{ if(e.target.id==="hl-sel"){ hlChar=e.target.value||null; layout(); } });
document.addEventListener("click",e=>{
  const t=e.target;
  if(suppressClick){ suppressClick=false; return; }
  if(t.closest("#insbar")){ if(t.closest("[data-act=cancelins]")) setInserting(false); return; }
  const gap=t.closest("#inner .gap");
  if(gap){ addPieceAt(+gap.dataset.at, gap.dataset.thread); return; }
  const pa=t.closest("[data-pa]");
  if(pa){
    const id=popupId, i=axisIds().indexOf(id), a=pa.dataset.pa;
    if(a==="open") openSide(id); else if(a==="left") movePiece(id,i-1); else if(a==="right") movePiece(id,i+1); else if(a==="del") deletePiece(id);
    return;
  }
  if(t.closest(".popup")){
    const sp=t.closest("[data-split]"); if(sp&&!sp.disabled){ splitDialog(sp.dataset.split); return; }
    const jn=t.closest("[data-join]"); if(jn&&!jn.disabled){ joinDialog(jn.dataset.join); return; }
    const hc=t.closest("[data-hlc]"); if(hc){ hlChar=hlChar===hc.dataset.hlc?null:hc.dataset.hlc; layout(); return; }
    const idea=t.closest("[data-idea]"); if(idea&&typeof showIdea==="function"){ showIdea(idea.dataset.idea); return; }
    return;
  }
  if(!$("pmenu").hidden && !t.closest("#pmenu")) toggleMenu(false);
  const lb=t.closest("[data-lmenu]"); if(lb){ lmenu=lmenu===lb.dataset.lmenu?null:lb.dataset.lmenu; hidePopup(); layout(); return; }
  const sw=t.closest(".lmenu [data-color]"); if(sw){ const tid=lmenu; lmenu=null; setThreadColor(tid,sw.dataset.color); return; }
  const la=t.closest(".lmenu [data-la]"); if(la){ if(!la.disabled) threadAction(la.dataset.la,lmenu); return; }
  if(t.closest(".lmenu")||t.closest(".lt")) return;
  if(lmenu&&!t.closest(".lmenu")){ lmenu=null; layout(); }
  if(t.closest(".scrim")||t.closest("aside")||t.closest("header")||t.closest("#tbar")||view!=="timeline") return;
  const act=t.closest("[data-act]");
  if(act){
    const a=act.dataset.act;
    if(a==="add") addPiece(); else if(a==="import") $("file").click(); else if(a==="newproj") newProjectDialog();
    else if(a==="open") pickFolder(); else if(a==="importdir") $("dirfile").click();
    else if(a==="reopen"){ const r=recents.find(x=>x.key===act.dataset.key); if(r) openEntry(r); }
    return;
  }
  if(inserting && !t.closest(".gap")){ setInserting(false); }
  const node=t.closest("#inner .node");
  if(node){ const id=node.dataset.id; if(popupId===id) hidePopup(); else showPopup(id); return; }
  hidePopup();
});
$("canvas").addEventListener("change",e=>{
  const w=e.target.closest("[data-when]"); if(w){ setWhen(w.dataset.when,w.value); return; }
  const th=e.target.closest("[data-pthread]"); if(th){ const id=th.dataset.pthread, i=axisIds().indexOf(id); movePiece(id,i,th.value); }
});
$("inner").addEventListener("keydown",e=>{
  if(e.key==="Enter"&&e.target.matches("[data-when]")){ e.preventDefault(); setWhen(e.target.dataset.when,e.target.value); }
  if(e.target.matches("[data-lt]")){
    if(e.key==="Enter"){ e.preventDefault(); e.target.blur(); }
    if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); e.target.textContent=(threadById(e.target.dataset.lt)||{}).title||""; e.target.blur(); }
  }
});
$("titles").addEventListener("focusout",e=>{ const el=e.target.closest("[data-lt]"); if(el) renameThread(el.dataset.lt, el.textContent); });
document.addEventListener("keydown",e=>{
  if(document.querySelector(".scrim")) return;
  const mod=e.ctrlKey||e.metaKey, k=e.key.toLowerCase(), ae=document.activeElement||{};
  const typing=/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName||"")||ae.isContentEditable;
  if(mod&&k==="s"){ e.preventDefault(); if(draft) save(); return; }
  const inSide=!!(ae.closest&&ae.closest("aside"));
  if(mod&&(k==="z"||k==="y")){
    if(draft&&(inSide||view!=="timeline")){ if(!inSide&&typing) return; e.preventDefault(); (k==="y"||e.shiftKey)?redo():undo(); return; }
    if(view==="timeline"&&!typing){ e.preventDefault(); undoTL(k==="y"||e.shiftKey); return; }
    return;
  }
  if(draft&&mod&&e.shiftKey&&k==="f"){ e.preventDefault(); setFocus(!document.body.classList.contains("focus")); return; }
  if(popupId && !typing && view==="timeline"){
    const i=axisIds().indexOf(popupId);
    if(e.key==="Delete"||e.key==="Backspace"){ e.preventDefault(); deletePiece(popupId); return; }
    if(e.altKey&&e.key==="ArrowLeft"){ e.preventDefault(); movePiece(popupId,i-1); return; }
    if(e.altKey&&e.key==="ArrowRight"){ e.preventDefault(); movePiece(popupId,i+1); return; }
  }
  if(e.key==="Escape"){
    if(drag||pan){ dragEnd(e,true); return; }
    if(inserting){ setInserting(false); return; }
    if(!$("pmenu").hidden) toggleMenu(false);
    else if(lmenu){ lmenu=null; layout(); }
    else if(popupId) hidePopup();
    else if(document.body.classList.contains("focus")) setFocus(false);
    else if(draft) closeSide();
    else if(typeof escapeView==="function") escapeView();
  }
});
["f-title","f-summary","f-notes","f-text","f-when"].forEach(id=>{ $(id).addEventListener("input",onEdit); $(id).addEventListener("blur",()=>{ if(snapTimer){ pushHist(); refreshState(); } }); });
["f-kind","f-status"].forEach(id=>$(id).addEventListener("change",()=>{ onEdit(); pushHist(); refreshState(); }));
$("b-save").onclick=save; $("b-undo").onclick=undo; $("b-redo").onclick=redo; $("b-close").onclick=closeSide;
$("b-focus").onclick=()=>setFocus(!document.body.classList.contains("focus"));
$("m-edit").onclick=()=>setMode("edit"); $("m-prev").onclick=()=>setMode("preview");
$("b-details").onclick=()=>{ const d=$("details"); d.hidden=!d.hidden; $("b-details").setAttribute("aria-expanded",String(!d.hidden)); };
$("b-left").onclick=()=>move(-1); $("b-right").onclick=()=>move(1); $("b-del").onclick=delPiece;
const THEME_KEY="linetime-theme";
const themeNow=()=>document.documentElement.dataset.theme||(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark");
function syncThemeButton(){
  const next=themeNow()==="light"?"dark":"light", label=`Switch to ${next} mode`;
  $("b-theme").title=label; $("b-theme").setAttribute("aria-label",label);
}
function setTheme(t){
  document.documentElement.dataset.theme=t;
  try{ localStorage.setItem(THEME_KEY,t); }catch(e){}
  syncThemeButton();
}
try{ const t=localStorage.getItem(THEME_KEY); if(t==="light"||t==="dark") document.documentElement.dataset.theme=t; }catch(e){}
syncThemeButton();
matchMedia("(prefers-color-scheme: light)").addEventListener("change",syncThemeButton);
$("b-theme").onclick=()=>setTheme(themeNow()==="light"?"dark":"light");
$("b-bible").onclick=openBible;
$("track").addEventListener("pointerdown",e=>{
  if(e.button!==0||!cur) return;
  const hb=e.target.closest(".hitbox");
  if(hb){ if(inserting) return; const node=hb.closest(".node"); drag={id:node.dataset.id, el:node, x0:e.clientX, y0:e.clientY, y:parseFloat(node.style.top), started:false, to:null}; return; }
  if(e.target.closest(".popup,.gap,.ltitle,.lmenu,.empty,button,input,select")) return;
  if(e.pointerType==="mouse") pan={x0:e.clientX, y0:e.clientY, sl:$("track").scrollLeft, st:$("track").scrollTop, moved:false};
});
window.addEventListener("pointermove",dragMove);
window.addEventListener("pointerup",e=>dragEnd(e,false));
window.addEventListener("pointercancel",e=>dragEnd(e,true));
$("book-toc").addEventListener("click",e=>{
  const b=e.target.closest("[data-bk]"); if(b){ const a=$("bk-"+b.dataset.bk); if(a) a.scrollIntoView({behavior:"smooth",block:"start"}); }
  if(e.target.closest("#bk-export")) exportDialog({thread:bookThread, axis:bookAxis});
});
$("book-toc").addEventListener("change",e=>{
  if(e.target.id==="bk-ideas"){ bookIdeas=e.target.checked; renderBook(); }
  if(e.target.id==="bk-thread"){ bookThread=e.target.value; renderBook(); $("book-main").scrollTop=0; }
  if(e.target.id==="bk-axis"){ bookAxis=e.target.value; renderBook(); $("book-main").scrollTop=0; }
});
$("book-main").addEventListener("click",e=>{ const b=e.target.closest("[data-edit]"); if(b) openSide(b.dataset.edit); });
document.addEventListener("selectionchange",()=>{ if(draft && document.activeElement===$("f-text")) updateWc(); });
$("b-add").onclick=addPiece; $("b-import").onclick=()=>$("file").click(); $("b-export").onclick=()=>exportDialog(bookOpen?{thread:bookThread,axis:bookAxis}:null);
$("file").addEventListener("change",async e=>{ const fs=[...e.target.files]; e.target.value=""; await importFiles(fs); });
$("dirfile").addEventListener("change",async e=>{ const fs=[...e.target.files]; e.target.value=""; await importProjectFolder(fs); });
let qt; $("q").addEventListener("input",e=>{ clearTimeout(qt); qt=setTimeout(()=>{ query=e.target.value.trim(); layout(); if(draft&&mode==="preview") renderPreview(); if(bookOpen) renderBook(); },180); });
new ResizeObserver(()=>{ if(view==="timeline") layout(); }).observe($("track"));
const hdr=document.querySelector("header");
new ResizeObserver(()=>document.documentElement.style.setProperty("--hh",hdr.getBoundingClientRect().bottom+"px")).observe(hdr);
window.addEventListener("focus",rescan);
document.addEventListener("visibilitychange",()=>{ if(!document.hidden) rescan(); });
window.addEventListener("beforeunload",e=>{ if(dirty()||(typeof pendingWrites==="function"&&pendingWrites())){ e.preventDefault(); e.returnValue=""; } });
/* init() runs at the end of views.js, once every part of the interface is loaded. */
