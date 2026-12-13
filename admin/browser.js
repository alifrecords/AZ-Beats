// AZ BEATS admin — "AZ Brauzer": folder browser with preview (Cubase "Import Audio" style)
//  - open a samples folder once, browse its subfolders on the left
//  - click a file: info (format, kHz, bit, channels, length, size) + preview
//  - transport: play / stop / pause / loop, position, volume, auto-play
//  - arrows move through files (auto-play), Space plays/stops, Enter adds
//  - "Papkani qo'shish" adds every audio file of the current folder;
//    BPM / key missing in a file name is taken from the folder name
(() => {
  "use strict";
  const AUDIO_RE = /\.(wav|aiff?|flac|mp3|ogg)$/i;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtSize = (b) => b >= 1e6 ? (b / 1e6).toFixed(2) + " MB" : Math.max(1, Math.round(b / 1e3)) + " KB";
  const fmtTime = (s) => !isFinite(s) ? "—" : s < 60 ? s.toFixed(3) + " s" : Math.floor(s / 60) + ":" + (s % 60).toFixed(1).padStart(4, "0");

  // ---- folder model: { name, parent, dirs: [], files: [{name, getFile()}], handle?, loaded }
  let root = null, cur = null, sel = -1, lastAnchor = -1;
  const picked = new Set();          // indexes in cur.files
  const audio = new Audio();
  audio.preload = "auto";
  let audioUrl = null, playingIdx = -1;

  // ---- "Normalize -6 dB": listen and add at the same peak level
  const NORM_DB = -6;
  let wa = null, waGain = null;
  const normOn = () => $("brNorm").classList.contains("on");
  function ensureGraph() {
    if (wa) return;
    try {
      wa = new (window.AudioContext || window.webkitAudioContext)();
      waGain = wa.createGain();
      wa.createMediaElementSource(audio).connect(waGain);
      waGain.connect(wa.destination);
    } catch (e) { wa = null; }
  }
  async function peakOf(f) {
    if (f.peak !== undefined) return f.peak;
    try {
      const d = await AZAudio.decode(await f.getFile());
      let pk = 0;
      for (const ch of d.channels) for (let i = 0; i < ch.length; i++) { const v = Math.abs(ch[i]); if (v > pk) pk = v; }
      f.peak = pk;
    } catch (e) { f.peak = null; }
    return f.peak;
  }
  async function applyNorm(f) {
    if (!waGain) return;
    let g = 1;
    if (normOn() && f) {
      const pk = await peakOf(f);
      if (pk && pk > 1e-6) g = Math.min(Math.pow(10, NORM_DB / 20) / pk, 31.6);   // at most +30 dB
    }
    waGain.gain.setTargetAtTime(g, wa.currentTime, 0.01);
    if (cur && cur.files[sel] === f) renderInfo(f);
  }

  // ---- remember the last opened folder (Chrome / Edge)
  const DB = "azb_browser";
  function idb(mode, fn) {
    return new Promise((res) => {
      try {
        const r = indexedDB.open(DB, 1);
        r.onupgradeneeded = () => r.result.createObjectStore("h");
        r.onsuccess = () => { const tx = r.result.transaction("h", mode); const q = fn(tx.objectStore("h")); tx.oncomplete = () => res(q && q.result); tx.onerror = () => res(null); };
        r.onerror = () => res(null);
      } catch (e) { res(null); }
    });
  }
  const saveHandle = (h) => idb("readwrite", (s) => s.put(h, "last"));
  const loadHandle = () => idb("readonly", (s) => s.get("last"));

  // ---- building the tree
  function nodeFromHandle(handle, parent) {
    return { name: handle.name, parent, dirs: [], files: [], handle, loaded: false };
  }
  async function loadNode(n) {
    if (n.loaded || !n.handle) return;
    const dirs = [], files = [];
    for await (const [name, h] of n.handle.entries()) {
      if (name.startsWith(".")) continue;
      if (h.kind === "directory") dirs.push(nodeFromHandle(h, n));
      else if (AUDIO_RE.test(name)) files.push({ name, getFile: () => h.getFile() });
    }
    const cmp = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
    n.dirs = dirs.sort(cmp); n.files = files.sort(cmp); n.loaded = true;
  }
  // fallback (<input webkitdirectory>): build the whole tree from relative paths
  function treeFromFileList(list) {
    let top = null;
    for (const f of list) {
      const parts = (f.webkitRelativePath || f.name).split("/");
      if (!top) top = { name: parts[0], parent: null, dirs: [], files: [], loaded: true };
      let n = top;
      for (let i = 1; i < parts.length - 1; i++) {
        let d = n.dirs.find((x) => x.name === parts[i]);
        if (!d) { d = { name: parts[i], parent: n, dirs: [], files: [], loaded: true }; n.dirs.push(d); }
        n = d;
      }
      const name = parts[parts.length - 1];
      if (AUDIO_RE.test(name) && !name.startsWith(".")) n.files.push({ name, getFile: async () => f });
    }
    const sortAll = (n) => {
      const cmp = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
      n.dirs.sort(cmp); n.files.sort(cmp); n.dirs.forEach(sortAll);
    };
    if (top) sortAll(top);
    return top;
  }

  // ---- opening
  async function openPicker() {
    if (window.showDirectoryPicker) {
      try {
        const h = await window.showDirectoryPicker({ id: "azb-samples", mode: "read" });
        await saveHandle(h);
        await setRoot(nodeFromHandle(h, null));
      } catch (e) { if (e.name !== "AbortError") alert("Papkani ochib bo'lmadi: " + e.message); }
    } else {
      $("brDirInput").click();
    }
  }
  async function reopenLast() {
    const h = await loadHandle();
    if (!h) return;
    try {
      let p = await h.queryPermission({ mode: "read" });
      if (p !== "granted") p = await h.requestPermission({ mode: "read" });
      if (p === "granted") await setRoot(nodeFromHandle(h, null));
    } catch (e) { alert("Oxirgi papkani ochib bo'lmadi: " + e.message); }
  }
  async function setRoot(n) {
    root = n;
    $("brBody").hidden = false;
    await openNode(n);
  }
  async function openNode(n) {
    stopAudio();
    await loadNode(n);
    cur = n; sel = -1; lastAnchor = -1; picked.clear();
    renderTree(); renderPath(); renderFiles(); renderInfo(null);
    $("brFiles").focus();
    // fill length / size for the whole folder in the background (headers only)
    const files = n.files.slice(0, 400);
    for (let i = 0; i < files.length; i++) {
      if (cur !== n) return;
      try { await fileInfo(files[i]); } catch (e) {}
      if (i % 20 === 19 || i === files.length - 1) { if (cur === n) renderFiles(); }
    }
  }

  // ---- rendering
  function pathOf(n) { const a = []; for (let x = n; x; x = x.parent) a.unshift(x); return a; }
  function renderPath() {
    $("brPath").innerHTML = pathOf(cur).map((n, i, a) =>
      `<button data-lvl="${i}">${esc(n.name)}</button>${i < a.length - 1 ? "<span>›</span>" : ""}`).join("");
    $("brPath").querySelectorAll("[data-lvl]").forEach((b) => b.onclick = () => openNode(pathOf(cur)[+b.dataset.lvl]));
  }
  function renderTree() {
    const open = new Set(pathOf(cur));
    const html = [];
    const walk = (n, depth) => {
      const isOpen = open.has(n) || n === root;
      html.push(`<div class="br-dir${n === cur ? " on" : ""}" style="padding-left:${8 + depth * 14}px" data-k="${html.length}">` +
        `<span class="tw">${n.dirs.length || !n.loaded ? (isOpen ? "▾" : "▸") : ""}</span>📁 ${esc(n.name)}` +
        `${n.loaded && n.files.length ? `<small>${n.files.length}</small>` : ""}</div>`);
      nodes.push(n);
      if (isOpen) n.dirs.forEach((d) => walk(d, depth + 1));
    };
    const nodes = [];
    walk(root, 0);
    $("brTree").innerHTML = html.join("");
    $("brTree").querySelectorAll(".br-dir").forEach((el, i) => el.onclick = () => openNode(nodes[i]));
    const on = $("brTree").querySelector(".on");
    if (on) on.scrollIntoView({ block: "nearest" });
  }
  function renderFiles() {
    const rows = [];
    cur.dirs.forEach((d, i) => rows.push(`<div class="br-row dir" data-d="${i}"><span></span><span>📁 ${esc(d.name)}</span><span></span><span></span></div>`));
    const q = $("brSearch").value.trim().toLowerCase();
    cur.files.forEach((f, i) => {
      if (q && !f.name.toLowerCase().includes(q)) return;
      rows.push(`<div class="br-row${i === sel ? " sel" : ""}${picked.has(i) ? " pk" : ""}${i === playingIdx ? " pl" : ""}" data-f="${i}">` +
        `<span><input type="checkbox" ${picked.has(i) ? "checked" : ""} tabindex="-1"></span>` +
        `<span class="nm"><i class="wv">≋</i>${esc(f.name.replace(AUDIO_RE, ""))}</span>` +
        `<span class="mono">${f.len ? fmtTime(f.len) : ""}</span><span class="mono">${f.size ? fmtSize(f.size) : ""}</span></div>`);
    });
    $("brFiles").innerHTML = rows.join("") || `<div class="br-empty">Bu papkada audio fayl yo'q</div>`;
    $("brFiles").querySelectorAll("[data-d]").forEach((el) => el.ondblclick = el.onclick = () => openNode(cur.dirs[+el.dataset.d]));
    $("brFiles").querySelectorAll("[data-f]").forEach((el) => {
      const i = +el.dataset.f;
      el.onclick = (e) => {
        if (e.target.type === "checkbox") { togglePick(i); return; }
        if (e.shiftKey && lastAnchor >= 0) { const [a, b] = [Math.min(lastAnchor, i), Math.max(lastAnchor, i)]; for (let k = a; k <= b; k++) picked.add(k); }
        else if (e.ctrlKey || e.metaKey) togglePick(i, true);
        else lastAnchor = i;
        select(i, $("brAuto").checked);
      };
      el.ondblclick = () => addFiles([i]);
    });
    updateButtons();
  }
  function togglePick(i, noRender) {
    picked.has(i) ? picked.delete(i) : picked.add(i);
    lastAnchor = i;
    if (!noRender) renderFiles();
  }
  function updateButtons() {
    $("brAddSel").textContent = picked.size ? `Belgilanganlarni qo'shish (${picked.size})` : sel >= 0 ? "Tanlanganni qo'shish" : "Tanlanganni qo'shish";
    $("brAddSel").disabled = !picked.size && sel < 0;
    $("brAddDir").disabled = !cur || !cur.files.length;
    $("brAddDir").textContent = cur && cur.files.length ? `Papkani qo'shish (${cur.files.length} ta)` : "Papkani qo'shish";
  }

  // ---- file info (header parse; duration via the audio element as a fallback)
  async function fileInfo(f) {
    if (f.info) return f.info;
    const file = await f.getFile();
    f.size = file.size;
    const info = { type: (file.name.match(AUDIO_RE) || ["", "?"])[1].toUpperCase(), size: file.size };
    try {
      const buf = new DataView(await file.slice(0, 65536).arrayBuffer());
      const tag = (o) => String.fromCharCode(buf.getUint8(o), buf.getUint8(o + 1), buf.getUint8(o + 2), buf.getUint8(o + 3));
      if (tag(0) === "RIFF" && tag(8) === "WAVE") {
        info.type = "Wave File";
        let o = 12;
        while (o + 8 <= buf.byteLength) {
          const id = tag(o), sz = buf.getUint32(o + 4, true);
          if (id === "fmt ") {
            let fmt = buf.getUint16(o + 8, true);
            info.ch = buf.getUint16(o + 10, true); info.sr = buf.getUint32(o + 12, true);
            info.byteRate = buf.getUint32(o + 16, true); info.bits = buf.getUint16(o + 22, true);
            if (fmt === 0xfffe && sz >= 40) fmt = buf.getUint16(o + 32, true);
            info.float = fmt === 3;
          } else if (id === "data") { info.len = info.byteRate ? sz / info.byteRate : NaN; break; }
          o += 8 + sz + (sz & 1);
        }
      } else if (tag(0) === "FORM" && (tag(8) === "AIFF" || tag(8) === "AIFC")) {
        info.type = "AIFF File";
        let o = 12;
        while (o + 8 <= buf.byteLength) {
          const id = tag(o), sz = buf.getUint32(o + 4, false);
          if (id === "COMM") {
            info.ch = buf.getUint16(o + 8, false);
            const frames = buf.getUint32(o + 10, false);
            info.bits = buf.getUint16(o + 14, false);
            const exp = buf.getUint16(o + 16, false) & 0x7fff, mant = buf.getUint32(o + 18, false);
            info.sr = Math.round(mant * Math.pow(2, exp - 16383 - 31));
            info.len = frames / info.sr;
            break;
          }
          o += 8 + sz + (sz & 1);
        }
      } else if (tag(0) === "fLaC") {
        info.type = "FLAC File";
        const b = (i) => buf.getUint8(8 + i);
        info.sr = (b(10) << 12) | (b(11) << 4) | (b(12) >> 4);
        info.ch = ((b(12) >> 1) & 7) + 1;
        info.bits = (((b(12) & 1) << 4) | (b(13) >> 4)) + 1;
        const total = (b(13) & 15) * 2 ** 32 + ((b(14) << 24) >>> 0) + (b(15) << 16) + (b(16) << 8) + b(17);
        info.len = total && info.sr ? total / info.sr : NaN;
      } else if (/mp3/i.test(file.name)) info.type = "MP3 File";
    } catch (e) { /* header unreadable: duration comes from the player */ }
    f.info = info;
    if (info.len) f.len = info.len;
    return info;
  }
  function renderInfo(f) {
    if (!f || !f.info) { $("brInfo").innerHTML = `<span class="sub">Fayl tanlang</span>`; return; }
    const i = f.info;
    const line2 = [i.sr ? (i.sr / 1000).toFixed(3).replace(/0+$/, "").replace(/\.$/, "") + " kHz" : "",
                   i.bits ? i.bits + " bit" + (i.float ? " float" : "") : "",
                   i.ch ? (i.ch === 1 ? "Mono" : i.ch === 2 ? "Stereo" : i.ch + " kanal") : ""].filter(Boolean).join(" - ");
    const pk = f.peak ? 20 * Math.log10(f.peak) : null;
    const normTxt = pk === null ? "" : ` - Peak ${pk.toFixed(1)} dBFS${normOn() ? ` → ${NORM_DB} dB` : ""}`;
    $("brInfo").innerHTML = `<b>${esc(i.type)}</b><span>${esc(line2 || "—")}</span><span>${fmtTime(f.len)} - ${fmtSize(i.size)}${normTxt}</span>` +
      `<span class="nm">${esc(f.name)}</span>`;
  }

  // ---- selection + transport
  async function select(i, play) {
    if (i < 0 || i >= cur.files.length) return;
    sel = i;
    const f = cur.files[i];
    renderFiles();
    const row = $("brFiles").querySelector(`[data-f="${i}"]`);
    if (row) row.scrollIntoView({ block: "nearest" });
    await fileInfo(f);
    if (sel !== i) return;
    renderInfo(f);
    renderFiles();
    if (play) playIdx(i);
  }
  async function playIdx(i) {
    const f = cur.files[i];
    if (!f) return;
    if (window.AZUpload) window.AZUpload.stopOthers();
    if (playingIdx !== i) {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      audioUrl = URL.createObjectURL(await f.getFile());
      audio.src = audioUrl;
      playingIdx = i;
    }
    audio.loop = $("brLoop").classList.contains("on");
    ensureGraph();
    if (wa && wa.state === "suspended") wa.resume();
    await applyNorm(f);
    try { await audio.play(); } catch (e) {}
    renderFiles();
  }
  function stopAudio() {
    audio.pause();
    try { audio.currentTime = 0; } catch (e) {}
    playingIdx = -1;
    setPlayIcon();
  }
  function setPlayIcon() { $("brPlay").classList.toggle("on", !audio.paused && playingIdx >= 0); }
  audio.onplay = audio.onpause = setPlayIcon;
  audio.onended = () => { setPlayIcon(); if (playingIdx >= 0) { playingIdx = -1; renderFiles(); } };
  audio.onloadedmetadata = () => {
    const f = cur && cur.files[playingIdx];
    if (f && !f.len && isFinite(audio.duration)) { f.len = audio.duration; if (cur.files[sel] === f) renderInfo(f); renderFiles(); }
  };
  audio.ontimeupdate = () => {
    const p = audio.duration ? audio.currentTime / audio.duration : 0;
    if (!seeking) $("brPos").value = Math.round(p * 1000);
    $("brTime").textContent = audio.duration ? fmtTime(audio.currentTime) : "0.000 s";
  };
  let seeking = false;

  function addFiles(idx) {
    const list = idx.map((i) => cur.files[i]).filter(Boolean);
    if (!list.length || !window.AZUpload) return;
    stopAudio();
    Promise.all(list.map((f) => f.getFile())).then((files) => {
      window.AZUpload.addFiles(files, normOn() ? { folder: cur.name, normalize: NORM_DB } : { folder: cur.name });
      $("brMsg").textContent = `${files.length} ta fayl yuklash ro'yxatiga qo'shildi${normOn() ? ` (normalize ${NORM_DB} dB)` : ""} ↓`;
      picked.clear(); renderFiles();
    });
  }

  // ---- wiring
  function init() {
    if (!$("brOpen")) return;
    $("brOpen").onclick = openPicker;
    $("brDirInput").onchange = (e) => {
      const t = treeFromFileList([...e.target.files]);
      e.target.value = "";
      if (t) setRoot(t); else alert("Papkada audio fayl topilmadi");
    };
    loadHandle().then((h) => { if (h) { $("brLast").hidden = false; $("brLast").textContent = "Oxirgi papka: " + h.name; } });
    $("brLast").onclick = reopenLast;
    $("brPlay").onclick = () => {
      if (sel < 0) return;
      if (playingIdx === sel && !audio.paused) audio.pause();
      else if (playingIdx === sel) audio.play();
      else playIdx(sel);
    };
    $("brStop").onclick = () => { stopAudio(); renderFiles(); };
    $("brPause").onclick = () => audio.pause();
    $("brLoop").onclick = () => { $("brLoop").classList.toggle("on"); audio.loop = $("brLoop").classList.contains("on"); };
    $("brPos").oninput = () => { seeking = true; };
    $("brPos").onchange = () => { if (audio.duration) audio.currentTime = $("brPos").value / 1000 * audio.duration; seeking = false; };
    $("brNorm").onclick = () => {
      $("brNorm").classList.toggle("on");
      try { localStorage.setItem("azb_brNorm", normOn() ? "1" : "0"); } catch (e) {}
      const f = cur && cur.files[playingIdx >= 0 ? playingIdx : sel];
      if (f) { ensureGraph(); applyNorm(f).then(() => renderInfo(cur.files[sel])); }
    };
    try { if (localStorage.getItem("azb_brNorm") === "1") $("brNorm").classList.add("on"); } catch (e) {}
    $("brVol").oninput = () => { audio.volume = $("brVol").value / 100; };
    $("brSearch").oninput = renderFiles;
    $("brAddSel").onclick = () => addFiles(picked.size ? [...picked].sort((a, b) => a - b) : [sel]);
    $("brAddDir").onclick = () => addFiles(cur.files.map((_, i) => i));
    $("brUp").onclick = () => { if (cur && cur.parent) openNode(cur.parent); };
    $("brFiles").onkeydown = (e) => {
      if (!cur) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const n = Math.max(0, Math.min(cur.files.length - 1, sel + (e.key === "ArrowDown" ? 1 : -1)));
        lastAnchor = n;
        select(n, $("brAuto").checked);
      } else if (e.key === " ") { e.preventDefault(); $("brPlay").click(); }
      else if (e.key === "Enter") { e.preventDefault(); $("brAddSel").click(); }
      else if (e.key === "Backspace") { e.preventDefault(); $("brUp").click(); }
    };
  }
  window.AZBrowser = { stop: () => { stopAudio(); if (cur) renderFiles(); } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
