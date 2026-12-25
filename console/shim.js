/* Live demonstration host for the Statutory Executive Console (14.4).
   The console's own Python server code runs in this browser tab (Pyodide). This file starts it, passes the page's
   /api requests to it instead of the network, and shows files the console generates, since a hosted page cannot
   save downloads. Nothing here changes what the console computes. */
"use strict";
{
  const CFG = window.__DEMO || {};
  const abs = (u) => new URL(u, location.href).href;
  const BASE = abs(CFG.base || "runtime/");
  const PKGS = (CFG.packages || []).map(abs);
  const LATER = (CFG.later || []).map(abs);
  const PDFJS = CFG.pdfjs || "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/";

  const $ = (sel, el = document) => el.querySelector(sel);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const kb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} bytes`);

  // ------------------------------------------------------------ start-up screen
  const bootEl = $("#boot");
  const steps = [...bootEl.querySelectorAll("[data-step]")];
  const bar = $("#boot-bar");
  const clock = $("#boot-clock");
  const t0 = performance.now();
  const tick = setInterval(() => { clock.textContent = `${Math.round((performance.now() - t0) / 1000)} s`; }, 500);
  function mark(n, state, extra) {
    steps.forEach((s, i) => {
      const k = i + 1;
      s.dataset.state = k < n ? "done" : k === n ? state : (s.dataset.state === "done" ? "done" : "wait");
    });
    if (extra !== undefined) steps[n - 1].querySelector(".sub").textContent = extra;
    bar.style.width = `${Math.min(100, ((n - (state === "done" ? 0 : 0.6)) / steps.length) * 100)}%`;
  }

  // ------------------------------------------------------------ the server, inside the tab
  let py = null;
  let pyBoot = null;
  let readyResolve;
  const backendReady = new Promise((r) => { readyResolve = r; });

  async function fetchJSONWithProgress(url, onBytes) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url} answered ${res.status}`);
    const reader = res.body.getReader();
    const parts = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      got += value.length;
      onBytes(got);
    }
    const all = new Uint8Array(got);
    let at = 0;
    for (const p of parts) { all.set(p, at); at += p.length; }
    return JSON.parse(new TextDecoder().decode(all));
  }

  function writeFiles(files) {
    for (const [path, data] of Object.entries(files)) {
      py.FS.mkdirTree(path.slice(0, path.lastIndexOf("/")));
      if (typeof data === "string") py.FS.writeFile(path, data);
      else py.FS.writeFile(path, Uint8Array.from(atob(data.b64), (c) => c.charCodeAt(0)));
    }
  }

  async function start() {
    mark(1, "run", "Python 3.14 for the browser, about 13 MB the first time");
    py = await loadPyodide({ indexURL: BASE });
    mark(2, "run", "FastAPI, Starlette, Pydantic and openpyxl");
    await py.loadPackage(PKGS, { messageCallback: () => {}, errorCallback: (m) => console.warn(m) });
    mark(3, "run", "Reading the console's code");
    const files = await fetchJSONWithProgress("py-core.json?v=15.1.1", (n) => {
      steps[2].querySelector(".sub").textContent = `Reading the console's code, ${kb(n)}`;
    });
    writeFiles(files);
    py.runPython("import sys, importlib; sys.path[:0] = ['/app']; importlib.invalidate_caches()");
    mark(4, "run", "Creating the demonstration university and its signed ledger");
    await new Promise((r) => setTimeout(r, 30));
    pyBoot = py.pyimport("boot");
    const timings = JSON.parse(pyBoot.start());
    console.info("Console started in the browser", timings);
    mark(4, "done");
    bar.style.width = "100%";
    clearInterval(tick);
    readyResolve();
    // The PDF reader is needed only when a PDF is taken in; load it after the console is up.
    if (LATER.length) py.loadPackage(LATER, { messageCallback: () => {} }).catch((e) => console.warn("PDF reader not loaded", e));
  }

  // ------------------------------------------------------------ fetch() for /api goes to the in-tab server
  const realFetch = window.fetch.bind(window);
  const jar = new Map();
  function apiURL(input) {
    try {
      const u = new URL(typeof input === "string" ? input : (input && input.url) || String(input), location.href);
      return u.origin === location.origin && u.pathname.startsWith("/api/") ? u : null;
    } catch { return null; }
  }
  function keepCookie(v) {
    const parts = v.split(";").map((s) => s.trim());
    const nv = parts[0];
    const i = nv.indexOf("=");
    const name = nv.slice(0, i);
    const val = nv.slice(i + 1);
    const expired = parts.some((p) => /^max-age=(0|-)/i.test(p))
      || parts.some((p) => /^expires=/i.test(p) && Date.parse(p.slice(8)) < Date.now());
    if (expired || val === "" || val === '""') jar.delete(name); else jar.set(name, val);
  }
  async function pyFetch(u, init) {
    await backendReady;
    const req = new Request(u.href, init || {});
    const method = req.method.toUpperCase();
    const body = method === "GET" || method === "HEAD" ? undefined : new Uint8Array(await req.arrayBuffer());
    const headers = [];
    req.headers.forEach((v, k) => { if (k !== "cookie") headers.push([k, v]); });
    if (jar.size) headers.push(["cookie", [...jar].map(([k, v]) => `${k}=${v}`).join("; ")]);
    const r = await pyBoot.handle(method, decodeURIComponent(u.pathname), u.search.slice(1), JSON.stringify(headers), body);
    const [status, hj, buf] = r.toJs();
    r.destroy();
    const out = new Headers();
    for (const [k, v] of JSON.parse(hj)) {
      if (k.toLowerCase() === "set-cookie") keepCookie(v);
      else { try { out.append(k, v); } catch { /* a header the browser will not accept on a constructed response */ } }
    }
    const noBody = method === "HEAD" || [101, 204, 205, 304].includes(status);
    return new Response(noBody ? null : buf, { status, headers: out });
  }
  window.fetch = (input, init) => {
    const u = apiURL(input);
    if (!u) return realFetch(input, init);
    if (input instanceof Request && !init) return input.arrayBuffer().then((b) => pyFetch(u, { method: input.method, headers: input.headers, body: input.method === "GET" || input.method === "HEAD" ? undefined : b }));
    return pyFetch(u, init);
  };

  // ------------------------------------------------------------ files the console generates
  // A hosted page cannot save downloads or open new tabs, so documents open in a reader inside the page.
  const viewer = $("#dv");
  const vTitle = $("#dv-title");
  const vMeta = $("#dv-meta");
  const vBody = $("#dv-body");
  const vCopy = $("#dv-copy");
  const vPrint = $("#dv-print");
  const vDownload = $("#dv-download");
  const nativePrint = window.print.bind(window);
  let copyText = null;
  let currentFile = null; // { name, buf, ct, htmlText, url }
  let lastFocus = null;
  function revokeCurrentFile() {
    if (currentFile?.url) URL.revokeObjectURL(currentFile.url);
    currentFile = null;
  }
  function closeViewer() { viewer.hidden = true; vBody.replaceChildren(); copyText = null; revokeCurrentFile(); vPrint.hidden = true; vDownload.hidden = true; lastFocus?.focus?.(); }
  $("#dv-close").addEventListener("click", closeViewer);
  viewer.addEventListener("click", (e) => { if (e.target === viewer) closeViewer(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !viewer.hidden) { e.stopPropagation(); closeViewer(); } }, true);
  vCopy.addEventListener("click", async () => {
    if (copyText == null) return;
    try { await navigator.clipboard.writeText(copyText); vCopy.textContent = "Copied"; }
    catch { vCopy.textContent = "Copy is blocked here"; }
    setTimeout(() => { vCopy.textContent = "Copy"; }, 1800);
  });
  vDownload.addEventListener("click", () => {
    if (!currentFile) return;
    const url = currentFile.url || (currentFile.url = URL.createObjectURL(new Blob([currentFile.buf], { type: currentFile.ct || "application/octet-stream" })));
    const a = document.createElement("a");
    a.href = url;
    a.download = currentFile.name || "report";
    document.body.append(a);
    a.click();
    a.remove();
  });
  vPrint.addEventListener("click", () => {
    if (!currentFile) { nativePrint(); return; }
    if (currentFile.htmlText != null) {
      const f = vBody.querySelector("iframe");
      if (f?.contentWindow) {
        try { f.contentWindow.focus(); f.contentWindow.print(); return; } catch { /* fallback below */ }
      }
      const w = window.open("", "_blank");
      if (w) {
        w.document.open();
        w.document.write(currentFile.htmlText);
        w.document.close();
        w.focus();
        setTimeout(() => w.print(), 250);
        return;
      }
    }
    if ((currentFile.ct || "").includes("pdf") || /\.pdf$/i.test(currentFile.name || "")) {
      const url = currentFile.url || (currentFile.url = URL.createObjectURL(new Blob([currentFile.buf], { type: "application/pdf" })));
      const w = window.open(url, "_blank");
      if (w) { w.focus(); return; }
    }
    nativePrint();
  });

  function filenameOf(res, u) {
    const cd = res.headers.get("content-disposition") || "";
    const m = cd.match(/filename\*=UTF-8''([^;]+)/i) || cd.match(/filename="?([^";]+)"?/i);
    return decodeURIComponent((m && m[1]) || u.pathname.split("/").pop() || "file");
  }

  function csvRows(text) {
    const rows = [];
    let row = [], cell = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
      else if (c === '"') q = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  function tableHTML(rows, limit = 300) {
    if (!rows.length) return "<p class='dv-note'>The file has no rows.</p>";
    const [head, ...rest] = rows;
    const shown = rest.slice(0, limit);
    return `<div class="dv-scroll"><table class="dv-table"><thead><tr>${head.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
      <tbody>${shown.map((r) => `<tr>${head.map((_, i) => `<td>${esc(r[i] ?? "")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      ${rest.length > limit ? `<p class="dv-note">Showing the first ${limit} of ${rest.length} rows.</p>` : ""}`;
  }

  let pdfjsReady = null;
  function loadScript(src) {
    return new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error(`${src} did not load`)); document.head.append(s); });
  }
  function pdfjs() {
    pdfjsReady ||= loadScript(`${PDFJS}pdf.worker.min.js`).then(() => loadScript(`${PDFJS}pdf.min.js`)).then(() => {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = `${PDFJS}pdf.worker.min.js`;
      return window.pdfjsLib;
    });
    return pdfjsReady;
  }
  async function renderPDF(buf, host) {
    host.innerHTML = "<p class='dv-note'>Rendering the PDF…</p>";
    try {
      const lib = await pdfjs();
      const doc = await lib.getDocument({ data: buf.slice(0) }).promise;
      host.replaceChildren();
      const width = Math.min(host.clientWidth || 820, 900) - 8;
      for (let p = 1; p <= doc.numPages; p++) {
        const page = await doc.getPage(p);
        const base = page.getViewport({ scale: 1 });
        const scale = (width / base.width) * (window.devicePixelRatio || 1);
        const vp = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = vp.width; canvas.height = vp.height;
        canvas.style.width = `${width}px`;
        canvas.className = "dv-page";
        canvas.setAttribute("aria-label", `Page ${p} of ${doc.numPages}`);
        host.append(canvas);
        await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp }).promise;
      }
      return doc.numPages;
    } catch (e) {
      host.innerHTML = `<p class="dv-note">The PDF was generated (${kb(buf.length)}) but this browser could not draw it here. ${esc(e.message || e)}</p>`;
      return 0;
    }
  }
  async function inspect(name, buf) {
    try { return JSON.parse(pyBoot.inspect_file(name, buf)); } catch (e) { return { kind: "none", error: String(e) }; }
  }

  async function showDocument(u, label) {
    lastFocus = document.activeElement;
    viewer.hidden = false;
    vTitle.textContent = label || "Opening…";
    vMeta.textContent = "";
    vBody.innerHTML = "<p class='dv-note'>Asking the console for this file…</p>";
    vCopy.hidden = true;
    vPrint.hidden = true;
    vDownload.hidden = true;
    revokeCurrentFile();
    copyText = null;
    const res = await fetch(u.href);
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    const buf = new Uint8Array(await res.arrayBuffer());
    const name = filenameOf(res, u);
    vTitle.textContent = label || name;
    vMeta.textContent = `${name}, ${kb(buf.length)}, generated just now by the console`;
    const text = () => new TextDecoder().decode(buf);
    if (!res.ok) {
      let msg = text();
      try { msg = JSON.parse(msg).detail || msg; } catch { /* plain text */ }
      vBody.innerHTML = `<p class="dv-note">The console answered: ${esc(msg)}</p>`;
      return;
    }
    currentFile = { name, buf, ct, htmlText: null, url: null };
    vDownload.hidden = false;
    vPrint.hidden = false;
    if (ct.includes("text/html")) {
      const htmlText = text();
      currentFile.htmlText = htmlText;
      const f = document.createElement("iframe");
      f.className = "dv-frame"; f.setAttribute("sandbox", "allow-same-origin allow-modals"); f.title = name; f.srcdoc = htmlText;
      vBody.replaceChildren(f);
    } else if (ct.includes("pdf") || /\.pdf$/i.test(name)) {
      vBody.replaceChildren();
      const n = await renderPDF(buf, vBody);
      if (n) vMeta.textContent += `, ${n} page${n > 1 ? "s" : ""}`;
    } else if (ct.includes("csv") || /\.csv$/i.test(name)) {
      copyText = text(); vCopy.hidden = false;
      vBody.innerHTML = tableHTML(csvRows(copyText));
      const kind = (u.pathname.match(/^\/api\/intake\/templates\/([a-z_]+)/) || [])[1];
      if (kind && SAMPLE[kind] && document.getElementById("intake-file-input")) {
        const b = document.createElement("button");
        b.type = "button"; b.className = "dv-try";
        b.textContent = "Fill in sample values and send to the upload step";
        b.addEventListener("click", () => sendToIntake(kind, copyText, name));
        vBody.prepend(b);
        vBody.insertAdjacentHTML("afterbegin", "<p class='dv-note'>In the installed console an officer fills this template in Excel and uploads it. Here the demonstration can fill a few values for you, so you can watch the console check the file, show the exact changes, take a safety checkpoint and let you roll it back.</p>");
      }
    } else if (ct.includes("json") || /\.json$/i.test(name)) {
      let t = text();
      try { t = JSON.stringify(JSON.parse(t), null, 2); } catch { /* as sent */ }
      copyText = t; vCopy.hidden = false;
      vBody.innerHTML = `<pre class="dv-pre">${esc(t)}</pre>`;
    } else if (ct.startsWith("text/")) {
      copyText = text(); vCopy.hidden = false;
      vBody.innerHTML = `<pre class="dv-pre">${esc(copyText)}</pre>`;
    } else if (ct.startsWith("image/")) {
      const img = document.createElement("img");
      img.className = "dv-img"; img.alt = name; img.src = URL.createObjectURL(new Blob([buf], { type: ct }));
      vBody.replaceChildren(img);
    } else {
      const info = await inspect(name, buf);
      if (info.kind === "sheet") {
        vBody.innerHTML = info.sheets.map((s) => `<h3 class="dv-h">${esc(s.name)}</h3>${tableHTML(s.rows, 120)}`).join("");
      } else if (info.kind === "zip") {
        vBody.innerHTML = `<p class="dv-note">A ZIP archive of ${info.entries.length} files. Its contents:</p>
          ${tableHTML([["File", "Size"], ...info.entries.map((e) => [e.name, kb(e.size)])], 400)}`;
      } else {
        vBody.innerHTML = `<p class="dv-note">The console generated this file (${kb(buf.length)}). It has no preview in the browser.</p>`;
      }
    }
    vBody.insertAdjacentHTML("beforeend", "<p class='dv-foot'>Generated live from the console's registers in this tab. Use Print (or Save as PDF) or Download above to inspect and verify the full report.</p>");
  }

  // Sample values for the upload-step trial, written into the console's own template.
  const SAMPLE = {
    figures: (rows) => {
      const h = rows[0], vi = h.indexOf("value"), ni = h.indexOf("note");
      const vals = ["118", "432", "36.5", "1460"];
      let k = 0;
      for (const r of rows.slice(1)) { if (k >= vals.length) break; if (r.length > vi && !r[vi]) { r[vi] = vals[k++]; if (ni >= 0) r[ni] = "Demonstration value entered for the walkthrough"; } }
      return rows;
    },
    resolutions: (rows) => {
      const h = rows[0], ti = h.indexOf("text");
      if (rows[1] && ti >= 0) rows[1][ti] = "Approve the Faculty readiness scorecard for NAAC and NIRF (demonstration)";
      return rows;
    },
    courses: (rows) => {
      const h = rows[0], ti = h.indexOf("title");
      if (rows[1] && ti >= 0) rows[1][ti] = "Indian Knowledge Systems: Ethics and Public Life";
      return rows;
    },
  };
  function toCSV(rows) {
    return rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${String(c).replace(/"/g, '""')}"` : c)).join(",")).join("\n") + "\n";
  }
  function sendToIntake(kind, csv, name) {
    const rows = SAMPLE[kind](csvRows(csv).filter((r) => r.some((c) => c !== "")));
    const file = new File([toCSV(rows)], name.replace(/\.csv$/i, "") + "-sample.csv", { type: "text/csv" });
    const input = document.getElementById("intake-file-input");
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    closeViewer();
    input.closest("form")?.scrollIntoView({ block: "center" });
    const go = input.closest("form")?.querySelector("button[type=submit]");
    if (go) { go.focus(); go.classList.add("dv-pulse"); setTimeout(() => go.classList.remove("dv-pulse"), 4000); }
  }

  // Links to /api files (Open, Download, Export) open the reader, unless the console already handled the click.
  window.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0) return;
    const a = e.target.closest && e.target.closest("a[href]");
    if (!a) return;
    const u = apiURL(a.getAttribute("href"));
    if (!u) return;
    e.preventDefault();
    showDocument(u, a.textContent.trim() && !/^(open|download|csv|json|save copy|open source)$/i.test(a.textContent.trim()) ? a.textContent.trim() : "");
  });

  // Previews the console draws in a frame or an image read through the in-tab server too.
  const nativeSetAttribute = Element.prototype.setAttribute;
  async function fillFromApi(el, path) {
    const u = apiURL(path);
    try {
      const res = await fetch(u.href);
      const ct = (res.headers.get("content-type") || "").toLowerCase();
      const buf = new Uint8Array(await res.arrayBuffer());
      if (el.tagName === "IMG") { nativeSetAttribute.call(el, "src", URL.createObjectURL(new Blob([buf], { type: ct || "image/png" }))); return; }
      if (ct.includes("pdf")) {
        const host = document.createElement("div");
        host.className = `${el.className} dv-pdfhost`;
        el.replaceWith(host);
        await renderPDF(buf, host);
        return;
      }
      const t = new TextDecoder().decode(buf);
      el.srcdoc = ct.includes("html") ? t : `<pre style="font:13px/1.5 ui-monospace,monospace;white-space:pre-wrap;margin:16px">${esc(t)}</pre>`;
    } catch (e) { console.warn("Preview failed", e); }
  }
  Element.prototype.setAttribute = function (name, value) {
    if (name === "title" && typeof value === "string" && value.includes("on this computer only")) {
      value = "Online demonstration: sample records, signed in by role, in this browser tab only. Select for details.";
    }
    if (name === "src" && (this.tagName === "IFRAME" || this.tagName === "IMG") && apiURL(String(value))) {
      fillFromApi(this, String(value));
      return;
    }
    return nativeSetAttribute.call(this, name, value);
  };
  window.print = () => {
    nativePrint();
  };

  // ------------------------------------------------------------ entering the demonstration
  async function enter(body, hash) {
    document.querySelectorAll("#enter button").forEach((b) => { b.disabled = true; });
    try {
      if (body) {
        const r = await fetch("/api/demo/sign-in", { method: "POST", headers: { "X-BU": "1", "Content-Type": "application/json" }, body: JSON.stringify(body) });
        if (!r.ok) throw new Error((await r.json()).detail || `error ${r.status}`);
      }
      location.hash = hash || "#/";
      document.getElementById("app").hidden = false;
      await import("./app.js");
      bootEl.classList.add("gone");
      setTimeout(() => { bootEl.hidden = true; }, 400);
    } catch (e) {
      document.querySelectorAll("#enter button").forEach((b) => { b.disabled = false; });
      $("#enter-error").textContent = `Could not enter: ${e.message || e}`;
    }
  }
  document.querySelectorAll("[data-role]").forEach((b) => b.addEventListener("click", () => enter({ role: b.dataset.role }, b.dataset.go)));
  $("#enter-signin").addEventListener("click", () => enter(null, "#/"));

  // ------------------------------------------------------------ about this demonstration
  const about = $("#about");
  const openAbout = () => { about.hidden = false; $("#about-close").focus(); };
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest(".demo-pill")) openAbout(); });
  document.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.classList && e.target.classList.contains("demo-pill")) { e.preventDefault(); openAbout(); } });
  $("#about-close").addEventListener("click", () => { about.hidden = true; });
  about.addEventListener("click", (e) => { if (e.target === about) about.hidden = true; });
  $("#about-restart").addEventListener("click", () => location.reload());
  $("#about-switch").addEventListener("click", async () => {
    about.hidden = true;
    try { await fetch("/api/auth/logout", { method: "POST", headers: { "X-BU": "1" } }); } catch { /* already out */ }
    location.hash = "#/";
    window.dispatchEvent(new CustomEvent("bu:signed-out"));
  });
  $("#about-tour").addEventListener("click", () => { about.hidden = true; location.hash = "#/portfolio"; });

  // ------------------------------------------------------------ go
  start().then(() => {
    $("#progress").hidden = true;
    $("#enter").hidden = false;
    $("#enter [data-role]").focus();
  }).catch((e) => {
    console.error(e);
    clearInterval(tick);
    $("#progress").hidden = true;
    $("#fail").hidden = false;
    const lines = String(e && e.message ? e.message : e).split("\n").map((l) => l.trim()).filter(Boolean);
    $("#fail-reason").textContent = (lines.length ? lines[lines.length - 1] : String(e)).slice(0, 240);
  });
}
