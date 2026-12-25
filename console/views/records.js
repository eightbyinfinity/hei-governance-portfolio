// Records: the dispatch register, the evidence vault, the signed ledger and the security log.
// The ledger is checked twice: by the server (signatures) and in this browser (hashes, links, Merkle proof).
import { hashText, api, clear, fileSize, dataTable, drawer, empty, field, figures, fmtDate, fmtTime, h, icon, merkleRootFromProof, previewFile, provenanceChip, select, sha256Hex, statusChip, titleCell, toast, verdict } from "../ui.js";
import { evidenceDrawer, hub, office, registerSection, tabOf } from "./shared.js";
import { inspectorPane, kv, queuePane, workbench } from "../kit.js";

export async function recordsView(ctx) {
  const u = ctx.user;
  const TABS = [
    { id: "dispatch", label: "Dispatch" },
    { id: "evidence", label: "Evidence" },
    { id: "ledger", label: "Ledger" },
    ...(u.can_read_security_log ? [{ id: "security", label: "Security log" }] : []),
    ...(u.writable_offices.length && u.role !== "auditor" ? [{ id: "import", label: "Import" }] : []),
  ];
  const tab = tabOf(ctx, TABS, "dispatch");
  const [merkle, evidence] = await Promise.all([api("/api/ledger/merkle"), api("/api/evidence")]);
  let body;
  if (tab === "dispatch") body = registerSection(ctx, await office(ctx, "DISPATCH"), "dispatch", { sortKey: "dated" });
  else if (tab === "evidence") body = evidenceTab(ctx, evidence);
  else if (tab === "ledger") body = await ledgerTab(ctx, merkle);
  else if (tab === "import") body = await importTab(ctx);
  else body = await securityTab();

  const l = ctx.ledger;
  return hub(ctx, {
    area: "records", title: "Records", current: tab, tabs: TABS,
    purpose: "Correspondence, the evidence vault, and the signed ledger of every institutional change.",
    figuresEl: figures([
      { value: String(merkle.leaves), label: "Ledger entries", meta: ["Append-only, signed"] },
      { value: l.state === true ? "Verified" : l.state === false ? "Mismatch" : "Not checked", label: "Ledger signatures", meta: [l.at ? `Checked ${fmtTime(l.at)}` : "Use the ledger button in the top bar"] },
      { value: String(evidence.length), label: "Evidence files", meta: ["Each with a SHA-256 fingerprint"] },
      { value: `${merkle.root.slice(0, 10)}…`, label: "Merkle root", meta: [`Over ${merkle.leaves} entries`] },
    ]),
    body,
  });
}

// ------------------------------------------------ evidence vault
function evidenceTab(ctx, list) {
  const result = h("div", {});
  const picker = h("input", { type: "file", "aria-label": "Choose a file to check against the vault" });
  picker.addEventListener("change", async () => {
    const f = picker.files[0];
    if (!f) return;
    const hash = await sha256Hex(await f.arrayBuffer());
    const match = list.find((e) => e.sha256 === hash);
    result.replaceChildren(match
      ? verdict(true, `This file matches "${match.filename}" in the vault`, `Recorded by ${match.uploaded_by} on ${fmtDate(match.uploaded_at)}. SHA-256 ${hash}`)
      : verdict(false, "This file does not match anything in the vault", `Its SHA-256 is ${hash}. Either it was never stored, or it has been changed since.`));
    picker.value = "";
  });
  const canAdd = ctx.user.writable_offices.length > 0;
  return h("div", { class: "stack-lg" },
    h("section", { class: "panel flush" },
      h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Evidence vault"), h("p", {}, "Files attached to directives, action-taken reports and records.")),
        canAdd ? h("button", { class: "btn primary", type: "button", onclick: () => addEvidence(ctx) }, icon("plus", 18), "Add evidence") : null),
      list.length ? dataTable({ caption: "Evidence vault", rows: list, initialSort: { key: "at", dir: -1 }, onOpen: (e) => evidenceRecord(e, ctx), columns: [
        { key: "filename", label: "File", title: true, sort: (e) => e.filename, render: (e) => titleCell(e.filename, e.label) },
        { key: "office", label: "Office", render: (e) => ctx.officeName(e.office) },
        { key: "size", label: "Size", num: true, render: (e) => e.size < 1024 ? `${e.size} bytes` : `${(e.size / 1024).toFixed(1)} KB` },
        { key: "at", label: "Added", sort: (e) => e.uploaded_at, render: (e) => fmtDate(e.uploaded_at) },
      ] }) : empty("No evidence is stored yet.", "Evidence is added when a directive or an action-taken report is submitted, or here.")),
    h("section", { class: "panel stack" },
      h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Check a file"),
        h("p", {}, "Choose a copy of any document. Its fingerprint is computed in this browser and compared with every file in the vault; nothing is uploaded."))),
      picker, result));
}

function addEvidence(ctx) {
  const offices = ctx.user.writable_offices;
  evidenceDrawer(ctx, offices.includes("EVIDENCE") ? "EVIDENCE" : offices[0]);
}

function evidenceRecord(e, ctx) {
  const out = h("div", {});
  drawer(e.filename, h("div", { class: "stack-lg" },
    h("dl", { class: "kv" },
      h("dt", {}, "What it proves"), h("dd", {}, e.label),
      h("dt", {}, "Office"), h("dd", {}, ctx.officeName(e.office)),
      h("dt", {}, "Added by"), h("dd", {}, `${e.uploaded_by}, ${fmtTime(e.uploaded_at)}`),
      h("dt", {}, "Size"), h("dd", {}, fileSize(e.size) || "Empty"),
      h("dt", {}, "SHA-256"), h("dd", {}, hashText(e.sha256))),
    h("div", { class: "actions" },
      ...(e.available === false
        ? [h("span", { class: "chip warn" }, "Missing from the vault"), h("a", { class: "btn small", href: "#/system/backups" }, "Open backups")]
        : [
            h("button", { class: "btn primary", type: "button", onclick: () => previewFile(e.filename, `/api/evidence/${e.id}/download?inline=1`, `/api/evidence/${e.id}/download`) }, "Preview"),
            h("a", { class: "btn", href: `/api/evidence/${e.id}/download?inline=1`, target: "_blank", rel: "noopener" }, "Open"),
            h("a", { class: "btn", href: `/api/evidence/${e.id}/download`, download: "" }, icon("download", 18), "Download"),
          ]),
      h("button", { class: "btn", type: "button", onclick: async () => {
        try { const r = await api(`/api/evidence/${e.id}/verify`); out.replaceChildren(r.ok ? verdict(true, "The stored file is unchanged", "Its fingerprint still matches the one recorded in the ledger.") : verdict(false, "The stored file has changed", r.reason)); }
        catch (err) { toast(err.message, "bad"); }
      } }, "Check the stored file")),
    out), { subtitle: "Evidence" });
}

// ------------------------------------------------ ledger
// The entry hash is SHA-256 over the canonical JSON the server signed (sorted keys, payload as stored),
// so the browser reproduces it without trusting the server.
function canonicalBody(e, prev) {
  const str = (v) => JSON.stringify(v);
  return `{"action":${str(e.action)},"actor":${str(e.actor)},"at":${str(e.at)},"entity":${str(e.entity)},"entity_id":${str(e.entity_id)},"payload":${e.payload},"prev":${str(prev)}}`;
}

async function ledgerTab(ctx, merkle) {
  const entries = await api("/api/ledger?limit=200");
  const serverOut = h("div", {}, verdict(null, "Server check not run yet", "Runs when you select the button."));
  const browserOut = h("div", {}, verdict(null, "Browser check not run yet", "Recomputes every hash shown below in this browser."));
  const tamperOut = h("div", {});
  const checks = new Map();
  const tableHost = h("div", {});
  async function runTamperDrill() {
    tamperOut.replaceChildren(verdict(null, "Running non-destructive 1-bit tamper simulation…"));
    try {
      const r = await api("/api/ledger/tamper-drill", { method: "POST" });
      tamperOut.replaceChildren(verdict(Boolean(r.detected),
        r.detected ? `Tamper drill passed: 1-bit flip in entry #${r.tampered_seq} rejected immediately` : "Tamper drill did not detect change",
        `Expected ${r.expected_hash.slice(0, 14)}… != observed ${r.observed_hash.slice(0, 14)}…. Live ledger remains intact.`));
    } catch (err) { tamperOut.replaceChildren(verdict(false, "Tamper drill could not run", err.message)); }
  }
  async function run() {
    serverOut.replaceChildren(verdict(null, "The server is checking every signature…"));
    try {
      const r = await api("/api/ledger/verify");
      serverOut.replaceChildren(r.ok ? verdict(true, `Server: all ${r.entries} signatures valid`, `Checked ${fmtTime(new Date().toISOString())} with the institution's key.`)
        : verdict(false, `Server: fails at entry ${r.broken_at}`, `${r.reason}. Stop and inform the Registrar.`));
      ctx.checkLedger();
    } catch (err) { serverOut.replaceChildren(verdict(false, "The server check could not run", err.message)); }
    const asc = [...entries].reverse();
    for (let i = 0; i < asc.length; i++) {
      const e = asc[i];
      const hashOk = (await sha256Hex(canonicalBody(e, e.prev_hash))) === e.entry_hash;
      const payloadOk = (await sha256Hex(e.payload)) === e.payload_hash;
      const linkOk = i === 0 ? (e.seq === 1 ? e.prev_hash === "0".repeat(64) : null) : e.prev_hash === asc[i - 1].entry_hash;
      checks.set(e.seq, { hashOk, payloadOk, linkOk });
    }
    const bad = [...checks.values()].filter((c) => !c.hashOk || c.linkOk === false || !c.payloadOk).length;
    browserOut.replaceChildren(bad === 0 ? verdict(true, `Browser: ${entries.length} latest entries intact`, "Each hash was recomputed here and each entry links to the one before it.")
      : verdict(false, `Browser: ${bad} entries do not match`, "They are marked in the table below."));
    renderTable();
  }
  function renderTable() {
    tableHost.replaceChildren(dataTable({ caption: "Ledger entries", rows: entries, onOpen: (e) => entryDrawer(e, checks.get(e.seq), merkle), columns: [
      { key: "seq", label: "Entry", num: true, render: (e) => `#${e.seq}` },
      { key: "action", label: "Event", title: true, render: (e) => titleCell(e.action, `${e.entity} ${e.entity_id}`) },
      { key: "actor", label: "Officer" },
      { key: "at", label: "Time (UTC)", render: (e) => e.at.replace("T", " ").replace("Z", "") },
      { key: "check", label: "Browser check", render: (e) => { const c = checks.get(e.seq); return !c ? h("span", { class: "muted" }, "Not run") : c.hashOk && c.linkOk !== false && c.payloadOk ? statusChip("verified") : h("span", { class: "chip bad" }, "Mismatch"); } },
    ] }));
  }
  renderTable();
  // 14.1: one workbench. Every entry, paged on the server, on the left; the checks are the overview; a picked entry
  // reads beside the list with its payload and Merkle proof.
  const overview = () => inspectorPane({ title: "Verify the ledger",
    sub: "Entries cannot be edited or deleted. Each carries the hash of the one before it, an HMAC signature, and a place in a Merkle tree.",
    actions: [
      h("button", { class: "btn small", type: "button", onclick: runTamperDrill }, icon("alert", 16), "Simulate tamper drill"),
      h("button", { class: "btn primary small", type: "button", onclick: run }, icon("check", 16), "Run both checks"),
    ],
    tabs: [
      { id: "v", label: "Checks", render: () => h("div", { class: "stack" }, h("div", { class: "cols" }, serverOut, browserOut), tamperOut,
        h("div", { class: "row", style: { alignItems: "center", gap: "8px", flexWrap: "wrap" } },
          h("span", { class: "small muted" }, `Merkle root (${merkle.leaves} entries):`),
          provenanceChip(merkle.root, "Merkle"),
          hashText(merkle.root))) },
      { id: "l", label: "Latest 200, checked here", render: () => h("div", { class: "stack" },
        h("p", { class: "small muted" }, "The browser check recomputes these 200 hashes and links. Select one for its payload and proof. Sign-ins are in the security log."), tableHost) },
    ] });
  let bench;
  const first = await api("/api/ledger?page=1&page_size=15");
  const facet = (k) => Object.keys(first.facets[k] || {}).filter(Boolean).sort().map((v) => [v, v]);
  const queue = queuePane({
    title: "Every entry", searchLabel: "Search event, record or officer", key: (e) => e.seq,
    filters: [{ id: "actor", label: "Officers", all: "Any officer", options: facet("actor") }, { id: "entity", label: "Records", all: "Any record", options: facet("entity") }],
    fetch: async ({ q, filters, page, size }) => {
      const r = await api(`/api/ledger?${new URLSearchParams({ page: page + 1, page_size: size, q, actor: filters.actor || "", entity: filters.entity || "" })}`);
      return { items: r.items, total: r.total };
    },
    row: (e) => ({ meta: [h("span", { class: "chip" }, `#${e.seq}`), h("span", {}, e.entity)], title: e.action, aside: e.at.slice(0, 10), sub: `${e.actor}, ${e.entity} ${e.entity_id}` }),
    onPick: (e) => bench.show(e ? inspectorPane({ title: `Entry #${e.seq}`, sub: e.action, back: () => queue.clear(),
      tabs: [{ id: "e", label: "Entry and proof", render: () => entryBody(e, checks.get(e.seq), merkle) }] }) : overview()),
  });
  bench = workbench(queue, overview());
  return bench.el;
}

function entryDrawer(e, c, merkle) {
  drawer(`Entry #${e.seq}: ${e.action}`, entryBody(e, c, merkle), { subtitle: "Ledger entry" });
}

// One entry: who, when, which record, its hashes and signature, the payload, and the Merkle inclusion check.
function entryBody(e, c, merkle) {
  const proofOut = h("div", {});
  let payload = e.payload;
  try { payload = JSON.stringify(JSON.parse(e.payload), null, 2); } catch { /* keep as stored */ }
  return h("div", { class: "stack-lg" },
    h("dl", { class: "kv" },
      h("dt", {}, "Officer"), h("dd", {}, e.actor),
      h("dt", {}, "Recorded"), h("dd", {}, `${e.at.replace("T", " ").replace("Z", "")} UTC`),
      h("dt", {}, "Record"), h("dd", {}, `${e.entity} ${e.entity_id}`),
      h("dt", {}, "Entry hash"), h("dd", {}, hashText(e.entry_hash)),
      h("dt", {}, "Previous hash"), h("dd", {}, hashText(e.prev_hash)),
      h("dt", {}, "Signature"), h("dd", {}, hashText(e.signature)),
      h("dt", {}, "Browser check"), h("dd", {}, !c ? "Not run yet" : [c.hashOk ? "hash matches" : "hash does NOT match",
        c.linkOk === null ? "earlier link outside this view" : c.linkOk ? "links to the previous entry" : "does NOT link", c.payloadOk ? "payload matches" : "payload does NOT match"].join("; "))),
    h("div", { class: "stack" }, h("h3", {}, "Payload"), h("pre", { class: "hash payload-pre" }, payload)),
    h("div", { class: "stack" },
      h("button", { class: "btn", type: "button", onclick: async () => {
        proofOut.replaceChildren(verdict(null, "Recomputing the Merkle root in this browser…"));
        try {
          const p = await api(`/api/ledger/${e.seq}/proof`);
          // One sweep from the entry up to the root, a level at a time, as each hash is recomputed here.
          const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
          const levels = [{ label: "This entry", hash: p.leaf }, ...p.path.map((st, i) => ({ label: `Level ${i + 1}, with its ${st.side} sibling`, hash: null }))];
          const items = levels.map((l) => h("li", {}, h("span", { class: "dot", "aria-hidden": "true" }), h("span", {}, l.label, h("span", { class: "sub hash" }, l.hash ? l.hash.slice(0, 24) + "…" : "waiting"))));
          const rootLi = h("li", { class: "root" }, h("span", { class: "dot", "aria-hidden": "true" }), h("span", {}, "Root", h("span", { class: "sub hash" }, "waiting")));
          proofOut.replaceChildren(h("ol", { class: "sweep", "aria-label": "Merkle proof" }, items, rootLi));
          items[0].classList.add("lit");
          let hcur = p.leaf;
          for (let i = 0; i < p.path.length; i++) {
            if (!still) await new Promise((r) => setTimeout(r, 160));
            hcur = await merkleRootFromProof(hcur, [p.path[i]]);
            items[i + 1].classList.add("lit");
            items[i + 1].querySelector(".sub").textContent = hcur.slice(0, 24) + "…";
          }
          const ok = hcur === merkle.root && p.leaf === e.entry_hash;
          rootLi.classList.add(ok ? "lit" : "bad");
          rootLi.querySelector(".sub").textContent = hcur;
          proofOut.append(verdict(ok, ok ? `Included: the root was rebuilt from ${p.path.length} sibling hashes` : "The proof does not rebuild the published root", `Published root ${merkle.root}`));
        } catch (err) { proofOut.replaceChildren(verdict(false, "The proof could not be checked", err.message)); }
      } }, "Verify Merkle inclusion"), proofOut));
}

// ------------------------------------------------ security log
async function securityTab() {
  // 14.0, stage 4: paged on the server; the log grows with every sign-in and is never trimmed.
  const LABEL = { "auth.signed_in": "Signed in", "auth.signed_out": "Signed out", "auth.failed": "Failed sign-in", "auth.locked_out": "Locked out",
    "auth.password_changed": "Password changed", "auth.demo_signed_in": "Signed in (demonstration)" };
  const first = await api("/api/security-log?page=1&page_size=15");
  const events = Object.keys(first.facets.event || {}).filter(Boolean).sort().map((v) => [v, LABEL[v] || v]);
  const overview = () => inspectorPane({ title: "Security log", sub: "Sign-ins, sign-outs, failures, password changes and refused two-key attempts. Kept apart from the institutional ledger, and cannot be edited.",
    tabs: [{ id: "o", label: "Overview", render: () => h("div", { class: "stack" }, h("p", {}, `${first.total} events.`),
      h("ul", { class: "plain-list" }, Object.entries(first.facets.event || {}).map(([k, n]) => h("li", {}, `${LABEL[k] || k}: ${n}`)))) }] });
  let bench;
  const queue = queuePane({
    title: "Events", searchLabel: "Search user, event or detail", key: (r) => r.id,
    filters: [{ id: "event", label: "Events", all: "Any event", options: events }],
    fetch: async ({ q, filters, page, size }) => {
      const r = await api(`/api/security-log?${new URLSearchParams({ page: page + 1, page_size: size, q, event: filters.event || "" })}`);
      return { items: r.items, total: r.total };
    },
    row: (r) => ({ meta: [r.event === "auth.failed" || r.event === "auth.locked_out" ? h("span", { class: "chip bad" }, LABEL[r.event]) : h("span", { class: "chip" }, LABEL[r.event] || r.event)],
      title: r.actor || "Unknown user", aside: r.at.slice(0, 10), sub: `${r.at.replace("T", " ").replace("Z", "").slice(0, 19)} UTC${r.ip ? `, from ${r.ip}` : ""}` }),
    onPick: (r) => bench.show(r ? inspectorPane({ title: LABEL[r.event] || r.event, sub: r.actor || "Unknown user", back: () => queue.clear(),
      tabs: [{ id: "d", label: "Event", render: () => kv([["User ID", r.actor || "Unknown"], ["Time", `${r.at.replace("T", " ").replace("Z", "")} UTC`], ["From", r.ip || null], ["Detail", r.detail || null]]) }] }) : overview()),
  });
  bench = workbench(queue, overview());
  return bench.el;
}


// ------------------------------------------------ import from Excel or CSV
async function importTab(ctx) {
  const targets = await api("/api/import/targets");
  const result = h("div", {});
  const sel = select("target", targets.map((t) => [t.target, `${t.title} (${ctx.officeName(t.office)})`]), ctx.query.target || targets[0]?.target, { "aria-label": "Register" });
  const cols = h("p", { class: "small muted" });
  const tpl = h("a", { class: "btn small", style: { justifySelf: "start" } }, icon("download", 18), "Download a blank template");
  const showCols = () => {
    const t = targets.find((x) => x.target === sel.value);
    cols.textContent = `Columns: ${t.columns.join(", ")}. Title is required; Status defaults to "${t.statuses[0]}". Faculty may be a code or a full name.`;
    tpl.href = `/api/import/template?target=${encodeURIComponent(t.target)}`;
  };
  sel.addEventListener("change", () => { showCols(); result.replaceChildren(); });
  showCols();
  const file = h("input", { type: "file", name: "file", accept: ".xlsx,.csv", "aria-label": "File to import" });
  const send = async (commit) => {
    const f = file.files[0];
    if (!f) { toast("Choose a .xlsx or .csv file first.", "bad"); return; }
    const fd = new FormData();
    fd.append("file", f); fd.append("target", sel.value);
    try {
      const r = await api(`/api/import?commit=${commit}`, { method: "POST", form: fd });
      if (commit) { result.replaceChildren(verdict(true, `${r.added} ${r.added === 1 ? "record" : "records"} added to the ${r.register_title.toLowerCase()}`, `${r.duplicates} already present and ${r.invalid} with problems were skipped. Each added record is in the ledger.`)); file.value = ""; return; }
      showPlan(r);
    } catch (err) { result.replaceChildren(verdict(false, "The file could not be read", err.message)); }
  };
  function showPlan(p) {
    const s0 = p.summary;
    result.replaceChildren(h("div", { class: "stack" },
      s0.ready ? verdict(null, `${s0.ready} of ${s0.rows} rows are ready to import`, `${s0.duplicates} already in the register and ${s0.invalid} with problems will be skipped.${p.columns_ignored.length ? ` Columns not used: ${p.columns_ignored.join(", ")}.` : ""}`)
        : verdict(false, "No row can be imported", s0.duplicates ? "Every valid row is already in the register." : "Fix the problems listed below and check the file again."),
      dataTable({ caption: "Rows in the file", rows: p.rows, pageSize: 25, columns: [
        { key: "row", label: "Row", num: true },
        { key: "title", label: "Title", title: true, render: (r) => r.title || h("span", { class: "muted" }, "Missing") },
        { key: "status", label: "Status" },
        { key: "check", label: "Check", wrap: true, render: (r) => r.problems.length ? h("span", { class: "error-text" }, r.problems.join(" ")) : r.duplicate ? h("span", { class: "chip" }, "Already present") : h("span", { class: "chip ok" }, "Ready") },
      ] }),
      s0.ready ? h("div", { class: "actions" }, h("button", { class: "btn primary", type: "button", onclick: () => send(1) }, `Import ${s0.ready} ${s0.ready === 1 ? "record" : "records"}`)) : null));
  }
  return h("section", { class: "panel stack-lg" },
    h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Import from Excel or CSV"),
      h("p", {}, "Check the file first: nothing is saved until you confirm. Rows already in the register are skipped, so importing the same file twice changes nothing."))),
    h("div", { class: "field-row" }, field("Register", sel), h("div", { class: "field" }, h("span", { class: "label" }, "Template"), tpl)),
    cols,
    field("File", file, "The first sheet of an .xlsx file, or a .csv file, up to 2 MB. The first row must be the column names."),
    h("div", { class: "actions" }, h("button", { class: "btn primary", type: "button", onclick: () => send(0) }, "Check file")),
    result);
}
