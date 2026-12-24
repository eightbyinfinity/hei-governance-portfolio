// Data & Checkpoints (14.4): save pre-edit database safety checkpoints, download/upload exact Official CSV Templates
// with reviewable diffs, safely archive reference files in the Evidence Vault (with optional explicit NEP link),
// export consolidated change reports, and roll back cleanly. Zero heuristic guessing on external files.
import {
  api,
  dataTable,
  empty,
  figures,
  fileSize,
  fmtDate,
  fmtTime,
  h,
  hashText,
  icon,
  openDialog,
  pageHead,
  previewFile,
  select,
  toast,
  verdict,
} from "../ui.js";
import { inspectorPane, kv, queuePane, workbench } from "../kit.js";
import { t } from "../i18n.js";

const ACCEPT_EXTS = ".csv,.xlsx,.xls,.pdf,.docx,.doc,.pptx,.ppt,.tsv,.txt,.md,.json";

const ACTION_CHIP = {
  add: ["Added", "ok"],
  update: ["Updated", "warn"],
  link: ["Cross-link", "seal"],
  skip: ["Skipped", ""],
};

function actionChip(action, { preview = false } = {}) {
  const map = preview
    ? { add: ["Add", "ok"], update: ["Update", "warn"], link: ["Link", "seal"], skip: ["Skip", ""] }
    : ACTION_CHIP;
  const [label, kind] = map[action] || [action || "Note", ""];
  return h("span", { class: `chip ${kind}` }, label);
}

function shortVal(v) {
  if (v === null || v === undefined || v === "") return h("span", { class: "muted" }, "—");
  const s = String(v);
  return s.length > 96 ? h("span", { title: s }, `${s.slice(0, 93)}…`) : s;
}

export async function intakeView(ctx) {
  let state = await api("/api/intake/versions");
  let nepOpts = null;
  let plan = null;
  let selectedOps = new Set();
  let domainFilter = "all";
  let currentFile = null;

  const canWrite = ctx.user.role !== "auditor"
    && (ctx.user.role === "caio" || (ctx.user.post && ctx.user.post.tier < 6));

  const stripHost = h("div", {});
  const drawStrip = () => {
    const s = state.summary || {};
    stripHost.replaceChildren(figures([
      {
        label: "Versions logged",
        value: s.versions ?? 0,
        meta: [`${s.active ?? 0} active`, `${s.rolled_back ?? 0} rolled back`],
      },
      {
        label: "Records added",
        value: s.total_added ?? 0,
        kind: "ok",
        meta: ["From active commits"],
      },
      {
        label: "Fields updated",
        value: s.total_updated ?? 0,
        meta: ["Guarded by rollback snapshots"],
      },
      {
        label: "Latest checkpoint",
        value: s.latest_tag || "None yet",
        meta: [s.latest_tag ? "1-click safe rollback ready" : "Save a snapshot or load template"],
      },
    ]));
  };
  drawStrip();

  let bench;
  const scopeText = (sum) => (sum?.latest_tag
    ? `Latest: ${sum.latest_tag}`
    : sum?.versions
      ? `${sum.versions} logged · all rolled back`
      : "No checkpoints yet");

  const queue = queuePane({
    title: "Version history",
    note: scopeText(state.summary),
    searchLabel: "Search versions or files",
    items: state.items || [],
    key: (v) => String(v.id),
    pageSize: 12,
    filters: [
      {
        id: "state",
        label: "Status",
        options: [
          ["active", "Active"],
          ["rolled_back", "Rolled back"],
        ],
        test: (v, val) => v.state === val,
      },
    ],
    action: canWrite
      ? h("button", {
        class: "btn primary small",
        type: "button",
        onclick: () => {
          queue.clear();
          showUploadInspector();
        },
      }, icon("up", 15), "New action")
      : null,
    row: (v) => ({
      meta: [
        h("span", { class: `chip ${v.state === "active" ? "ok" : "warn"}` },
          v.state === "active" ? (v.can_rollback ? "Active · Latest" : "Active") : "Rolled back"),
        (v.domains || [])[0] || v.file_format,
      ],
      title: `${v.version_tag} · ${v.filename}`,
      aside: fmtDate(v.created_at),
      sub: v.mode === "manual-checkpoint"
        ? "Manual pre-edit safety snapshot"
        : `+${v.stats?.added ?? 0} added · ${v.stats?.updated ?? 0} updated · +${v.stats?.links_added ?? 0} links`,
      tone: v.state === "active" ? "ok" : "warn",
    }),
    text: (v) => `${v.version_tag} ${v.filename} ${v.file_format} ${(v.domains || []).join(" ")} ${v.user_note || ""} ${v.created_by}`,
    empty: h("div", { class: "wb-none" },
      h("p", {}, "No versioned checkpoints yet."),
      h("p", { class: "small muted" }, "Save a safety checkpoint, export a CSV template, or archive a source file on the right.")),
    onPick: (v) => {
      if (v) showVersionInspector(v);
      else showUploadInspector();
    },
  });

  async function refreshVersions(pickId = null) {
    state = await api("/api/intake/versions");
    drawStrip();
    const scopeEl = queue.el.querySelector(".wb-scope");
    if (scopeEl) scopeEl.textContent = scopeText(state.summary);
    queue.refresh(state.items || []);
    if (pickId) {
      const target = (state.items || []).find((x) => x.id === pickId || x.version_tag === pickId);
      if (target) {
        queue.pick(String(target.id));
        return;
      }
    }
    showUploadInspector();
  }

  function openRollbackModal(v) {
    const reasonEl = h("input", {
      name: "reason",
      id: "intake-rollback-reason",
      required: true,
      maxlength: 300,
      placeholder: "For example: Uploaded wrong sheet version; restore prior records",
      value: "Revert changes to previous safe snapshot",
    });
    const errEl = h("p", { class: "error-text", role: "alert", hidden: true });
    const confirmBtn = h("button", { class: "btn primary", type: "submit" }, icon("undo", 16), `Roll back ${v.version_tag}`);
    const dlg = openDialog(
      `Roll back ${v.version_tag}`,
      h("form", {
        class: "form",
        onsubmit: async (e) => {
          e.preventDefault();
          const reason = reasonEl.value.trim();
          if (reason.length < 3) {
            errEl.textContent = "Give a short reason (at least 3 characters).";
            errEl.hidden = false;
            reasonEl.focus();
            return;
          }
          errEl.hidden = true;
          confirmBtn.disabled = true;
          try {
            const updated = await api(`/api/intake/versions/${v.id}/rollback`, {
              method: "POST",
              body: { reason },
            });
            dlg.close();
            toast(`${updated.version_tag} rolled back cleanly and prior rows restored.`, "ok");
            await refreshVersions(updated.id);
          } catch (err) {
            errEl.textContent = err.message;
            errEl.hidden = false;
          } finally {
            confirmBtn.disabled = false;
          }
        },
      },
      h("p", { class: "notice warn" },
        `Rolling back restores every added, updated, and cross-linked row from ${v.version_tag} back to the pre-change state backed up in ${v.safety_backup || "the checkpoint log"}. Audit history remains recorded in the ledger.`),
      h("div", { class: "field" }, h("label", { for: "intake-rollback-reason" }, "Reason for rollback"), reasonEl),
      errEl,
      h("div", { class: "actions" },
        confirmBtn,
        h("button", { class: "btn", type: "button", onclick: () => dlg.close() }, "Cancel"))),
    );
  }

  function showVersionInspector(v) {
    const htmlOpenUrl = `/api/intake/versions/${v.id}/report`;
    const htmlDlUrl = `/api/intake/versions/${v.id}/report?format=html&download=1`;
    const jsonDlUrl = `/api/intake/versions/${v.id}/report?format=json&download=1`;
    const stats = v.stats || {};
    const domainRows = Object.entries(stats.by_domain || {}).map(([domain, d]) => ({
      domain,
      add: d.add || 0,
      update: d.update || 0,
      link: d.link || 0,
      total: (d.add || 0) + (d.update || 0) + (d.link || 0),
    }));

    const actions = [
      h("button", {
        class: "btn small",
        type: "button",
        onclick: () => previewFile(`${v.version_tag}-consolidated-report.html`, htmlOpenUrl, htmlDlUrl),
      }, icon("eye", 15), "Preview report"),
      h("a", { class: "btn small", href: htmlDlUrl, download: "" }, icon("download", 15), "HTML"),
      h("a", { class: "btn small", href: jsonDlUrl, download: "" }, icon("download", 15), "JSON"),
      canWrite && v.can_rollback
        ? h("button", {
          class: "btn primary small",
          type: "button",
          onclick: () => openRollbackModal(v),
        }, icon("undo", 15), t("Roll back version"))
        : null,
    ].filter(Boolean);

    const chips = [
      h("span", { class: `chip ${v.state === "active" ? "ok" : "warn"}` },
        v.state === "active" ? "Active version" : "Rolled back"),
      ...(v.domains || []).map((d) => h("span", { class: "chip" }, d)),
    ];

    const renderOverview = () => {
      const box = h("div", { class: "stack-lg" });
      box.append(
        v.state === "active"
          ? verdict(
            true,
            `${v.version_tag} saved cleanly · Safety backup ready`,
            v.can_rollback
              ? `Latest checkpoint (${v.safety_backup || "snapshot ready"}). Roll back in 1 click above if anything needs reverting.`
              : "Active checkpoint. Roll back newer active versions first so records restore in reverse order.",
          )
          : verdict(
            null,
            `${v.version_tag} was rolled back by ${v.rolled_back_by || "operator"}`,
            `${fmtTime(v.rolled_back_at)} · Reason: ${v.rollback_reason || "Restored to previous snapshot"}`,
          ),
        figures([
          { label: "Processed rows", value: stats.total_read ?? 0, meta: [v.file_format?.toUpperCase() || "SNAPSHOT"] },
          { label: "Records added", value: stats.added ?? 0, kind: "ok", meta: ["New rows created"] },
          { label: "Fields updated", value: stats.updated ?? 0, meta: ["Before/after tracked"] },
          {
            label: "Links · Unchanged",
            value: `${stats.links_added ?? 0} · ${stats.unchanged ?? 0}`,
            meta: [`${stats.skipped ?? 0} skipped`],
          },
        ]),
      );

      if (domainRows.length) {
        box.append(h("section", { class: "panel flush" },
          h("div", { class: "panel-head" },
            h("div", {}, h("h3", {}, "Changes by institutional domain"), h("p", {}, "Exact counts applied during this version commit"))),
          dataTable({
            columns: [
              { key: "domain", label: "Domain", title: true },
              { key: "add", label: "Added", num: true },
              { key: "update", label: "Updated", num: true },
              { key: "link", label: "Cross-links", num: true },
              { key: "total", label: "Total applied", num: true },
            ],
            rows: domainRows,
            pageSize: 10,
          })));
      }

      box.append(h("section", { class: "panel" },
        h("h3", {}, "Provenance & verification"),
        kv([
          ["Version tag", v.version_tag],
          ["Source", `${v.filename}${v.file_size ? ` (${fileSize(v.file_size) || `${v.file_size} B`}, ${v.file_format})` : ` (${v.file_format})`}`],
          ["Committed", `${fmtTime(v.created_at)} by ${v.created_by} (mode: ${v.mode})`],
          ["SHA-256 fingerprint", v.file_sha256 ? hashText(v.file_sha256, `${v.file_sha256.slice(0, 20)}…`) : "—"],
          ["Note", v.user_note || h("span", { class: "muted" }, "None recorded")],
          ["Pre-change SQLite backup", v.safety_backup || h("span", { class: "muted" }, "Not created")],
          ["Evidence Vault", v.evidence_id
            ? h("span", { class: "actions" },
              h("span", {}, `Evidence #${v.evidence_id}`),
              h("a", { class: "btn small", href: `/api/evidence/${v.evidence_id}/download?inline=1`, target: "_blank", rel: "noopener" }, "Open source"),
              h("a", { class: "btn small", href: `/api/evidence/${v.evidence_id}/download`, download: "" }, icon("download", 14), "Save copy"))
            : "None"],
          ["Ledger entry", v.ledger_seq ? h("a", { href: "#/records" }, `Sequence #${v.ledger_seq}`) : "—"],
        ])));
      return box;
    };

    const renderChanges = () => {
      let actionFilter = "all";
      const wrap = h("div", { class: "stack" });
      const pillRow = h("div", { class: "pill-tabs" });
      const tblHost = h("div", {});
      const drawTbl = () => {
        const list = (v.changes || []).filter((c) => actionFilter === "all" || c.action === actionFilter);
        pillRow.replaceChildren(...[
          ["all", `All (${(v.changes || []).length})`],
          ["add", `Added (${stats.added ?? 0})`],
          ["update", `Updated (${stats.updated ?? 0})`],
          ["link", `Links (${stats.links_added ?? 0})`],
        ].map(([k, lbl]) => h("button", {
          type: "button",
          class: `pill-tab${actionFilter === k ? " active" : ""}`,
          onclick: () => { actionFilter = k; drawTbl(); },
        }, lbl)));
        tblHost.replaceChildren(
          list.length
            ? dataTable({
              caption: "Applied changes",
              pageSize: 12,
              columns: [
                { key: "action", label: "Change", render: (c) => actionChip(c.action) },
                { key: "domain", label: "Domain" },
                { key: "label", label: "Record & field", title: true, render: (c) => [h("strong", {}, c.label), c.field ? h("span", { class: "sub" }, c.field) : null] },
                { key: "before", label: "Before", wrap: true, render: (c) => shortVal(c.before) },
                { key: "after", label: "After", wrap: true, render: (c) => shortVal(c.after) },
                {
                  key: "location",
                  label: "Destination",
                  render: (c) => c.route
                    ? h("span", {}, h("a", { href: c.route }, "Open record"), c.location ? h("span", { class: "sub" }, c.location) : null)
                    : (c.location || ""),
                },
              ],
              rows: list,
            })
            : empty("No matching changes", "Switch filter tabs above or inspect Overview."),
        );
      };
      drawTbl();
      wrap.append(pillRow, tblHost);
      return wrap;
    };

    const renderSafety = () => h("div", { class: "stack" },
      h("section", { class: "panel stack" },
        h("h3", {}, "Dual-layer version safety"),
        h("p", {},
          "Every commit writes two independent shields before modifying institutional registers: a full pre-change SQLite checkpoint on disk and a deterministic row-by-row reverse operation log."),
        kv([
          ["Pre-apply database snapshot", v.safety_backup || "Recorded"],
          ["Rollback eligibility", v.state === "rolled_back" ? "Already rolled back" : v.can_rollback ? "Ready (latest active version)" : "Locked behind newer active commit"],
          ["Rollback ledger seq", v.rollback_ledger_seq ? `#${v.rollback_ledger_seq}` : "Not rolled back"],
        ]),
        canWrite && v.can_rollback
          ? h("div", { class: "actions" },
            h("button", { class: "btn primary", type: "button", onclick: () => openRollbackModal(v) }, icon("undo", 16), `Roll back ${v.version_tag} to previous state`))
          : null,
      ));

    bench.show(inspectorPane({
      title: `${v.version_tag} — ${v.filename}`,
      sub: `Committed ${fmtTime(v.created_at)} by ${v.created_by}`,
      back: () => { queue.clear(); showUploadInspector(); },
      chips,
      actions,
      tabs: [
        { id: "report", label: "Consolidated report", render: renderOverview },
        { id: "changes", label: `Applied changes (${(v.changes || []).length})`, render: renderChanges },
        { id: "safety", label: "Rollback & recovery", render: renderSafety },
      ],
    }));
  }

  function showUploadInspector() {
    if (!canWrite) {
      bench.show(inspectorPane({
        title: "Read-only access",
        sub: "Select a committed checkpoint from the left list to inspect its consolidated report.",
        tabs: [{
          id: "info",
          label: "Overview",
          render: () => empty("Audit read-only mode", "Inspect any checkpoint on the left, or export its HTML / JSON report."),
        }],
      }));
      return;
    }

    const activeYear = ctx.lens?.year || ctx.terms?.current?.year || "2025-26";
    const yearOpts = (ctx.terms?.years?.length ? ctx.terms.years : ["2023-24", "2024-25", "2025-26", "2026-27"]).map((y) => [y, y]);

    const renderBody = () => {
      const wrap = h("div", { class: "stack-lg" });

      // 1. Instant manual DB checkpoint + Official CSV Templates
      const cpLabelEl = h("input", {
        type: "text",
        id: "intake-cp-label",
        maxlength: 120,
        placeholder: "Checkpoint label (e.g. Before manual NAAC/NEP update)",
      });
      const cpBtn = h("button", {
        class: "btn small",
        type: "button",
        onclick: async () => {
          cpBtn.disabled = true;
          try {
            const v = await api("/api/intake/checkpoint", {
              method: "POST",
              body: { label: cpLabelEl.value.trim() || "Manual safety snapshot", note: "Pre-edit snapshot saved by operator" },
            });
            cpLabelEl.value = "";
            toast(`${v.version_tag} safety checkpoint saved.`, "ok");
            await refreshVersions(v.id);
          } catch (err) {
            toast(err.message, "bad");
          } finally {
            cpBtn.disabled = false;
          }
        },
      }, icon("shield", 15), "Save DB checkpoint now");

      const tplLinks = (state.templates || []).map((tp) => h("a", {
        class: "btn small",
        href: `/api/intake/templates/${tp.kind}?year=${encodeURIComponent(activeYear)}`,
        download: "",
        title: `Columns: ${tp.headers.join(", ")}`,
      }, icon("download", 14), tp.title));

      const toolsCard = h("section", { class: "panel stack" },
        h("div", { class: "panel-head" },
          h("div", {},
            h("h3", {}, "1. Safety checkpoints & official CSV templates"),
            h("p", {}, `Export clean templates pre-populated for ${activeYear}, edit in Excel, and upload below — or save a snapshot before manual edits.`))),
        h("div", { class: "intake-cp-row" }, cpLabelEl, cpBtn),
        h("div", { class: "actions" }, tplLinks),
      );

      // 2. Upload exact template OR archive external file safely
      const fileMetaEl = h("p", { class: "small muted intake-file-meta" },
        currentFile ? `${currentFile.name} · ${fileSize(currentFile.size)}` : "Upload an Official Template (.csv/.xlsx) for bulk preview, or any report (.pdf/.docx/.xls/.pptx) for verified Evidence Vault archival.");
      const fileInputEl = h("input", {
        type: "file",
        id: "intake-file-input",
        name: "file",
        accept: ACCEPT_EXTS,
        onchange: async () => {
          const f = fileInputEl.files?.[0] || null;
          currentFile = f;
          if (!f) { fileMetaEl.textContent = "Choose a file first."; return; }
          if (crypto.subtle) {
            try {
              const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", await f.arrayBuffer()));
              const hex = Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
              fileMetaEl.replaceChildren(`${f.name} · ${fileSize(f.size) || `${f.size} B`} · SHA-256 `, hashText(hex, `${hex.slice(0, 16)}…`));
              return;
            } catch { /* fallback below */ }
          }
          fileMetaEl.textContent = `${f.name} · ${fileSize(f.size) || `${f.size} B`}`;
        },
      });
      const noteEl = h("textarea", {
        id: "intake-note",
        name: "note",
        rows: 2,
        maxlength: 500,
        placeholder: "Operator note (for example: 'Updated 2025-26 NEP answers from template' or 'Original ABC portal report for 12.2 archive')",
        value: plan?.user_note || "",
      });
      const analyzeErr = h("p", { class: "error-text", role: "alert", hidden: true });
      const analyzeBtn = h("button", { class: "btn primary", type: "submit" }, icon("spark", 16), t("Check file & preview"));

      const smartHost = h("div", { class: "stack-lg" });
      const smartBtn = h("button", {
        class: "btn",
        type: "button",
        onclick: async () => {
          const f = fileInputEl.files?.[0] || currentFile;
          if (!f) {
            analyzeErr.textContent = "Choose a file first.";
            analyzeErr.hidden = false;
            fileInputEl.focus();
            return;
          }
          analyzeErr.hidden = true;
          smartBtn.disabled = true;
          try {
            const fd = new FormData();
            fd.append("file", f);
            const res = await api("/api/intake/smart-analyze", { method: "POST", form: fd });
            const cls = res.classification || {};
            const badgeTone = cls.badge === "HIGH" ? "ok" : cls.badge === "REVIEW" ? "warn" : "bad";
            const pagesNote = res.meta?.pages ? ` · ${res.meta.pages} page(s)` : "";
            const kwHits = cls.candidates?.[0]?.keyword_hits || [];
            const cards = [
              h("div", { class: "panel stack" },
                h("div", { class: "panel-head" },
                  h("div", {},
                    h("h3", {}, `Smart Analysis — ${res.filename}`),
                    h("p", {}, `Detected: ${res.active_domain_label} · Confidence: ${Math.round((cls.confidence || 0) * 100)}%${pagesNote} · AI: ${res.ai?.enabled ? "enabled (quote-verified)" : "offline deterministic"}`)),
                  h("span", { class: `chip ${badgeTone}` }, cls.badge || "REVIEW")),
                kwHits.length ? h("p", { class: "small muted" }, `Matched keywords: ${kwHits.join(", ")}`) : null,
                ...(res.warnings || []).map((w) => h("p", { class: "notice warn" }, w)),
            hasFuzzyOnly ? h("p", { class: "notice warn" }, "Safety Gate: Columns below 80% confidence (fuzzy) are NOT auto-filled so wrong values cannot enter your database. Only exact/alias matches (≥ 80%) are applied.") : null,
                res.extracted_facts?.facts?.length ? (() => {
                  const ef = res.extracted_facts;
                  const stageFactBtn = (ef.metric_code && (ef.option || ef.response || ef.year_values?.length)) ? h("button", {
                    class: "btn primary small",
                    type: "button",
                    onclick: async () => {
                      const escCsv = (v) => {
                        const s = String(v ?? "");
                        return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
                      };
                      const rows = ["metric,input,year,school,value,option"];
                      if (ef.year_values?.length) {
                        for (const yv of ef.year_values) {
                          rows.push([ef.metric_code, "value", yv.year, "Whole university", yv.value, ef.option || ""].map(escCsv).join(","));
                        }
                      } else {
                        rows.push([ef.metric_code, "option", activeYear, "Whole university", ef.response || "", ef.option || ""].map(escCsv).join(","));
                      }
                      const csvFile = new File([rows.join("\n") + "\n"], `naac_inputs-${ef.metric_code}.csv`, { type: "text/csv" });
                      try {
                        const fd2 = new FormData();
                        fd2.append("file", csvFile);
                        fd2.append("note", `Auto-extracted from ${res.filename} (${ef.metric_code})`);
                        const analyzed = await api("/api/intake/analyze", { method: "POST", form: fd2 });
                        if (!analyzed.matched_template && !nepOpts) {
                          nepOpts = await api("/api/intake/nep-options").catch(() => []);
                        }
                        plan = analyzed;
                        selectedOps = new Set((analyzed.operations || []).filter((o) => o.action !== "skip").map((o) => o.op_id));
                        domainFilter = "all";
                        drawPlanSection();
                        planHost.scrollIntoView({ block: "nearest" });
                        toast(`Staged extracted metric ${ef.metric_code} for diff review & commit.`, "ok");
                      } catch (err) { toast(err.message, "bad"); }
                    },
                  }, `Stage Metric ${ef.metric_code} to Fill →`) : null;
                  return h("div", { class: "stack" },
                    h("div", { class: "row", style: { justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" } },
                      h("strong", {}, `Extracted fields (${ef.facts.length})${ef.metric_code ? ` · Metric ${ef.metric_code}` : ""}`),
                      stageFactBtn),
                    dataTable({
                      caption: "Extracted structured fields",
                      rows: ef.facts.map((x) => ({ ...x, conf: `${Math.round((x.confidence || 0) * 100)}%` })),
                      columns: [
                        { key: "label", label: "Field" },
                        { key: "value", label: "Extracted value", title: true },
                        { key: "location", label: "Source" },
                        { key: "conf", label: "Conf." },
                      ],
                    }),
                  );
                })() : null,
                ...(res.tables || []).map((tb) => {
                  const hm = tb.header_map || {};
                  const mapRows = Object.entries(hm.mapping || {}).map(([col, info]) => ({
                    col,
                    target: info.target || "— unmapped —",
                    conf: info.target ? `${Math.round(info.confidence * 100)}%` : "—",
                    mode: info.mode,
                    reason: info.reason,
                  }));
                  const saveProfBtn = h("button", {
                    class: "btn small",
                    type: "button",
                    onclick: async () => {
                      const cleanMap = {};
                      Object.entries(hm.mapping || {}).forEach(([k, v]) => { if (v.target) cleanMap[k] = v.target; });
                      if (!res.active_domain || !Object.keys(cleanMap).length) { toast("No mapped columns to save.", "warn"); return; }
                      const name = `${res.active_domain}-${tb.name}`.slice(0, 80);
                      try {
                        await api("/api/intake/profiles", { method: "POST", body: { name, domain: res.active_domain, header_map: cleanMap } });
                        toast(`Saved reusable mapping profile '${name}'.`, "ok");
                      } catch (err) { toast(err.message, "bad"); }
                    },
                  }, "Save mapping profile");
                  const stageableDomains = new Set(["figures", "nep_answers", "naac_inputs", "resolutions", "courses"]);
                  const stageBtn = (res.active_domain && stageableDomains.has(res.active_domain)) ? h("button", {
                    class: "btn primary small",
                    type: "button",
                    onclick: async () => {
                      const colMap = {};
                      Object.entries(hm.mapping || {}).forEach(([k, v]) => { if (v.target) colMap[k] = v.target; });
                      const targetFields = Object.values(colMap);
                      if (!targetFields.length) { toast("No mapped columns to stage.", "warn"); return; }
                      const escCsv = (v) => {
                        const s = String(v ?? "");
                        return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
                      };
                      const csvLines = [targetFields.map(escCsv).join(",")];
                      for (const r of (tb.sample_rows || [])) {
                        const outRow = Object.entries(colMap).map(([src]) => escCsv(r.data?.[src] ?? ""));
                        csvLines.push(outRow.join(","));
                      }
                      const csvFile = new File([csvLines.join("\n") + "\n"], `${res.active_domain}-from-${res.filename}.csv`, { type: "text/csv" });
                      try {
                        const fd2 = new FormData();
                        fd2.append("file", csvFile);
                        fd2.append("note", `Smart-mapped from ${res.filename} (${tb.name})`);
                        const analyzed = await api("/api/intake/analyze", { method: "POST", form: fd2 });
                        if (!analyzed.matched_template && !nepOpts) {
                          nepOpts = await api("/api/intake/nep-options").catch(() => []);
                        }
                        plan = analyzed;
                        selectedOps = new Set((analyzed.operations || []).filter((o) => o.action !== "skip").map((o) => o.op_id));
                        domainFilter = "all";
                        drawPlanSection();
                        planHost.scrollIntoView({ block: "nearest" });
                        toast(`Staged ${analyzed.filename} for diff review & safe commit.`, "ok");
                      } catch (err) { toast(err.message, "bad"); }
                    },
                  }, "Stage for diff & commit") : null;
                  return h("div", { class: "stack" },
                    h("div", { class: "row", style: { justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" } },
                      h("strong", {}, `${tb.name} (${tb.row_count} rows, header row ${tb.header_row_index})`),
                      h("div", { class: "actions" }, res.active_domain ? saveProfBtn : null, stageBtn)),
                    dataTable({
                      caption: `Column mapping for ${tb.name}`,
                      rows: mapRows,
                      columns: [
                        { key: "col", label: "Source column", title: true },
                        { key: "target", label: "Maps to field" },
                        { key: "conf", label: "Conf." },
                        { key: "mode", label: "Mode" },
                        { key: "reason", label: "Reason" },
                      ],
                    }),
                  );
                }),
                res.prose_resolutions?.length ? h("div", { class: "stack" },
                  h("strong", {}, `Extracted candidate resolutions (${res.prose_resolutions.length})`),
                  dataTable({
                    caption: "Candidate resolutions",
                    rows: res.prose_resolutions,
                    columns: [
                      { key: "item", label: "Item" },
                      { key: "text", label: "Extracted text", title: true },
                      { key: "location", label: "Source" },
                      { key: "badge", label: "Status" },
                    ],
                  }),
                ) : null,
              ),
            ];
            smartHost.replaceChildren(...cards);
            smartHost.scrollIntoView({ block: "nearest" });
          } catch (err) {
            analyzeErr.textContent = err.message;
            analyzeErr.hidden = false;
          } finally {
            smartBtn.disabled = false;
          }
        },
      }, icon("search", 16), "Smart Analyze (All 12 Domains)");

      const uploadForm = h("form", {
        class: "panel stack intake-upload-box",
        onsubmit: async (e) => {
          e.preventDefault();
          const f = fileInputEl.files?.[0] || currentFile;
          if (!f) {
            analyzeErr.textContent = "Choose a file first.";
            analyzeErr.hidden = false;
            fileInputEl.focus();
            return;
          }
          analyzeErr.hidden = true;
          analyzeBtn.disabled = true;
          try {
            const fd = new FormData();
            fd.append("file", f);
            fd.append("note", noteEl.value.trim());
            const analyzed = await api("/api/intake/analyze", { method: "POST", form: fd });
            if (!analyzed.matched_template && !nepOpts) {
              nepOpts = await api("/api/intake/nep-options").catch(() => []);
            }
            plan = analyzed;
            selectedOps = new Set((analyzed.operations || []).filter((o) => o.action !== "skip").map((o) => o.op_id));
            domainFilter = "all";
            drawPlanSection();
            planHost.scrollIntoView({ block: "nearest" });
          } catch (err) {
            analyzeErr.textContent = err.message;
            analyzeErr.hidden = false;
          } finally {
            analyzeBtn.disabled = false;
          }
        },
      },
      h("div", { class: "panel-head" },
        h("div", {},
          h("h3", {}, "2. Upload template update or reference document"),
          h("p", {}, "Use Check file & preview for exact CSV/XLSX templates, or Smart Analyze to inspect any university .xlsx, .docx, .pdf, .csv, or .json across all 12 HEI domains."))),
      h("div", { class: "field" }, h("label", { for: "intake-file-input" }, "File to verify"), fileInputEl, fileMetaEl),
      h("div", { class: "field" }, h("label", { for: "intake-note" }, "Operator note (optional)"), noteEl),
      analyzeErr,
      h("div", { class: "actions" }, analyzeBtn, smartBtn));

      const planHost = h("div", { class: "stack-lg" });

      function drawPlanSection() {
        planHost.replaceChildren();
        if (!plan) return;

        const ps = plan.stats || {};
        const ops = plan.operations || [];
        const isTemplate = Boolean(plan.matched_template);

        planHost.append(
          h("div", { class: "panel stack" },
            h("div", { class: "panel-head" },
              h("div", {},
                h("h3", {}, `3. Review staged checkpoint — ${plan.filename}`),
                h("p", {}, isTemplate
                  ? `Official template: ${plan.matched_template} · Format: ${plan.format.toUpperCase()}`
                  : `Reference document (${plan.format.toUpperCase()}) · Not an official bulk-update template`)),
              isTemplate
                ? h("span", { class: "chip ok" }, `Exact template: ${plan.matched_template}`)
                : h("span", { class: "chip seal" }, "Evidence Vault archive")),
            !isTemplate
              ? h("p", { class: "notice" },
                "Zero automated data guesses were made on this custom file. You can commit it cleanly to the Evidence Vault below, and optionally attach it directly to one NEP 2020 parameter with your own verified summary.")
              : null,
            plan.existing_evidence_id
              ? h("p", { class: "notice" }, `Identical SHA-256 file is already in Evidence Vault (#${plan.existing_evidence_id}). Committing reuses it without duplicate storage.`)
              : null,
            isTemplate ? figures([
              { label: "Total parsed", value: ps.total_read ?? 0, meta: ["Valid rows"] },
              { label: "To add", value: ps.added ?? 0, kind: "ok", meta: ["New records"] },
              { label: "To update", value: ps.updated ?? 0, meta: ["Values changed"] },
              { label: "Links · Preserved", value: `${ps.links_added ?? 0} · ${ps.unchanged ?? 0}`, meta: [`${ps.skipped ?? 0} skipped`] },
            ]) : null,
          ),
        );

        const diffCard = h("section", { class: "panel stack" });
        const applyErr = h("p", { class: "error-text", role: "alert", hidden: true });
        const commitBtn = h("button", { class: "btn primary", type: "button" }, icon("check", 16), "");
        const archiveBtn = h("button", { class: "btn", type: "button" }, icon("records", 16), "Archive file only");
        const discardBtn = h("button", { class: "btn link", type: "button", onclick: () => { plan = null; drawPlanSection(); } }, "Discard");

        // Optional manual NEP parameter attachment for reference documents
        let nepPidSel = null, nepYearSel = null, nepValEl = null;
        if (!isTemplate) {
          const optsList = [["", "Do not update a NEP parameter (archive file only)"], ...(nepOpts || []).map((o) => [o.id, `${o.id} · ${o.short}: ${o.text.slice(0, 72)}`])];
          nepPidSel = select("attach_nep_pid", optsList, "");
          nepYearSel = select("attach_nep_year", yearOpts, activeYear);
          nepValEl = h("input", {
            type: "text",
            name: "attach_nep_value",
            maxlength: 1500,
            placeholder: "Verified answer / summary to save with this evidence (for example: 'ABC statement attached: 2,477 enrolled, 2,393 ABC IDs created')",
          });
          diffCard.append(
            h("div", { class: "stack" },
              h("div", { class: "field" }, h("label", { for: nepPidSel.id }, "Attach to NEP 2020 parameter (optional)"), nepPidSel),
              h("div", { class: "grid-2" },
                h("div", { class: "field" }, h("label", { for: nepYearSel.id }, "Academic year"), nepYearSel),
                h("div", { class: "field" }, h("label", { for: nepValEl.id }, "Verified answer / summary"), nepValEl))),
          );
        } else {
          const actionable = ops.filter((o) => o.action !== "skip");
          const domains = ["all", ...new Set(ops.map((o) => o.domain))];
          const filterRow = h("div", { class: "pill-tabs" });
          const tableBox = h("div", { class: "table-wrap" });

          const syncCounts = () => {
            const count = selectedOps.size;
            commitBtn.replaceChildren(icon("check", 16), count ? `Create checkpoint & apply (${count})` : "Apply selected (0)");
            commitBtn.disabled = actionable.length > 0 && count === 0;
          };

          const renderDiffTable = () => {
            filterRow.replaceChildren(...domains.map((d) => h("button", {
              type: "button",
              class: `pill-tab${domainFilter === d ? " active" : ""}`,
              onclick: () => { domainFilter = d; renderDiffTable(); },
            }, d === "all" ? `All (${ops.length})` : `${d} (${ops.filter((x) => x.domain === d).length})`)));

            if (!ops.length) {
              tableBox.replaceChildren(h("p", { class: "notice" },
                "Every row in this template matched existing records (0 changes needed). You can still archive the file as a checkpoint."));
            } else {
              const shown = ops.filter((o) => domainFilter === "all" || o.domain === domainFilter);
              const visAct = shown.filter((o) => o.action !== "skip");
              const masterCb = h("input", {
                type: "checkbox",
                "aria-label": "Select all shown rows",
                checked: visAct.length > 0 && visAct.every((o) => selectedOps.has(o.op_id)),
                disabled: !visAct.length,
                onchange: () => {
                  visAct.forEach((o) => (masterCb.checked ? selectedOps.add(o.op_id) : selectedOps.delete(o.op_id)));
                  renderDiffTable();
                  syncCounts();
                },
              });
              tableBox.replaceChildren(h("table", { class: "table compact intake-diff-table" },
                h("thead", {}, h("tr", {},
                  h("th", {}, masterCb),
                  h("th", { scope: "col" }, "Change"),
                  h("th", { scope: "col" }, "Domain"),
                  h("th", { scope: "col" }, "Record"),
                  h("th", { scope: "col" }, "Before"),
                  h("th", { scope: "col" }, "After"),
                  h("th", { scope: "col" }, "Row"))),
                h("tbody", {}, shown.map((o) => {
                  const isSkip = o.action === "skip";
                  const cb = h("input", {
                    type: "checkbox",
                    "aria-label": `Include ${o.label}`,
                    checked: !isSkip && selectedOps.has(o.op_id),
                    disabled: isSkip,
                    onchange: () => {
                      if (cb.checked) selectedOps.add(o.op_id);
                      else selectedOps.delete(o.op_id);
                      syncCounts();
                    },
                  });
                  return h("tr", { class: isSkip ? "muted" : null },
                    h("td", {}, cb),
                    h("td", {}, actionChip(o.action, { preview: true })),
                    h("td", {}, o.domain),
                    h("td", { class: "col-title" }, h("strong", {}, o.label)),
                    h("td", { class: "wrap" }, shortVal(o.before)),
                    h("td", { class: "wrap" }, shortVal(o.after)),
                    h("td", {}, o.location || o.table));
                }))));
            }
            syncCounts();
          };
          renderDiffTable();
          diffCard.append(filterRow, tableBox);
        }

        const commitStage = async (archiveOnly) => {
          applyErr.hidden = true;
          commitBtn.disabled = true;
          archiveBtn.disabled = true;
          try {
            let attachNep = null;
            if (!isTemplate && !archiveOnly && nepPidSel?.value) {
              if (!nepValEl.value.trim()) {
                throw new Error("Enter the verified answer or summary to attach with this NEP parameter.");
              }
              attachNep = {
                parameter: nepPidSel.value,
                year: nepYearSel.value,
                value: nepValEl.value.trim(),
                note: plan.user_note || `Attached ${plan.filename}`,
              };
            }
            const committed = await api("/api/intake/apply", {
              method: "POST",
              body: {
                stage_id: plan.stage_id,
                selected_ids: archiveOnly || !isTemplate ? [] : [...selectedOps],
                archive_only: isTemplate ? archiveOnly : !attachNep,
                attach_nep: attachNep,
              },
            });
            plan = null;
            currentFile = null;
            toast(`${committed.version_tag} committed safely with consolidated report.`, "ok");
            await refreshVersions(committed.id);
          } catch (err) {
            applyErr.textContent = err.message;
            applyErr.hidden = false;
            commitBtn.disabled = false;
          } finally {
            archiveBtn.disabled = false;
          }
        };

        if (!isTemplate) {
          commitBtn.replaceChildren(icon("check", 16), "Save checkpoint & archive to Vault");
          commitBtn.disabled = false;
        }
        commitBtn.onclick = () => commitStage(false);
        archiveBtn.onclick = () => commitStage(true);
        diffCard.append(
          applyErr,
          h("div", { class: "actions" }, commitBtn, isTemplate ? archiveBtn : null, discardBtn),
        );
        planHost.append(diffCard);
      }

      drawPlanSection();
      // v15 Clean 1-Step Auto-Analyze Drop Zone + Local Folder Scanner
      const autoHost = h("div", { class: "stack" });
      const autoErr = h("p", { class: "error-text", role: "alert", hidden: true });
      const autoStatus = h("p", { class: "small muted", style: { margin: "4px 0 0" } }, "Drop any .pdf, .xlsx, .docx, .csv, or .json — analysis starts automatically with zero extra clicks.");

      function renderSmartResult(res, sourceFile = null) {
        const cls = res.classification || {};
        const ef = res.extracted_facts || {};
        const badgeTone = (cls.badge === "READY" || cls.badge === "HIGH") ? "ok" : cls.badge === "REVIEW" ? "warn" : "bad";
        const pagesNote = res.meta?.pages ? ` · ${res.meta.pages} page(s)` : "";
        const stageableDomains = new Set(["figures", "nep_answers", "naac_inputs", "resolutions", "courses"]);
        const confidentMapCount = (tb) => Object.values(tb.header_map?.mapping || {}).filter((m) => m.target && m.confidence >= 0.80).length;
        const hasFuzzyOnly = (res.tables || []).some((tb) => Object.values(tb.header_map?.mapping || {}).some((m) => m.target && m.confidence < 0.80));
        const canApplyTable = res.active_domain && stageableDomains.has(res.active_domain) && (res.tables || []).some((tb) => confidentMapCount(tb) >= 2);
        const canApplyFact = Boolean(ef.metric_code && (ef.option || ef.response || ef.year_values?.length));

        const applyNowBtn = (canApplyTable || canApplyFact) ? h("button", {
          class: "btn primary",
          type: "button",
          onclick: async () => {
            applyNowBtn.disabled = true;
            applyNowBtn.textContent = "Applying safely…";
            try {
              const escCsv = (v) => {
                const s = String(v ?? "");
                return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
              };
              let csvFile = null;
              if (canApplyFact) {
                const rows = ["metric,input,year,school,value,option"];
                if (ef.year_values?.length) {
                  for (const yv of ef.year_values) rows.push([ef.metric_code, "", yv.year, "", yv.value, ef.option || ""].map(escCsv).join(","));
                } else {
                  rows.push([ef.metric_code, "", activeYear, "", ef.response || "", ef.option || ""].map(escCsv).join(","));
                }
                csvFile = new File([rows.join("\n") + "\n"], `naac_inputs-${ef.metric_code}.csv`, { type: "text/csv" });
              } else {
                const tb = res.tables.find((t) => confidentMapCount(t) >= 2);
                const colMap = {};
                Object.entries(tb.header_map.mapping).forEach(([k, v]) => { if (v.target && v.confidence >= 0.80) colMap[k] = v.target; });
                const csvLines = [Object.values(colMap).map(escCsv).join(",")];
                for (const r of (tb.sample_rows || [])) csvLines.push(Object.keys(colMap).map((src) => escCsv(r.data?.[src] ?? "")).join(","));
                csvFile = new File([csvLines.join("\n") + "\n"], `${res.active_domain}-from-${res.filename}.csv`, { type: "text/csv" });
              }
              const fd2 = new FormData();
              fd2.append("file", csvFile);
              fd2.append("note", `1-step auto-extracted from ${res.filename}`);
              const analyzed = await api("/api/intake/analyze", { method: "POST", form: fd2 });
              const selIds = (analyzed.operations || []).filter((o) => o.action !== "skip").map((o) => o.op_id);
              if (selIds.length === 0) {
                throw new Error("0 metric rows matched this metric's schema (check whether this metric expects an Option A–E or a numeric count). Nothing was written.");
              }
              const opsSummary = (analyzed.operations || [])
                .filter((o) => selIds.includes(o.op_id))
                .map((o) => `${o.label}: ${o.before ?? "empty"} → ${o.after}`)
                .join(" | ");
              const committed = await api("/api/intake/apply", {
                method: "POST",
                body: { stage_id: analyzed.stage_id, selected_ids: selIds, archive_only: false, attach_nep: null },
              });
              toast(`Applied ${committed.version_tag} — ${opsSummary}`, "ok");
              await refreshVersions(committed.id);
            } catch (err) {
              autoErr.textContent = err.message;
              autoErr.hidden = false;
              applyNowBtn.disabled = false;
              applyNowBtn.textContent = "Apply & Save to Console";
            }
          },
        }, "Apply & Save to Console") : null;

        const archiveBtn = sourceFile ? h("button", {
          class: "btn small",
          type: "button",
          onclick: async () => {
            archiveBtn.disabled = true;
            try {
              const fd2 = new FormData();
              fd2.append("file", sourceFile);
              fd2.append("note", `Archived from 1-step intake (${res.active_domain_label})`);
              const analyzed = await api("/api/intake/analyze", { method: "POST", form: fd2 });
              const committed = await api("/api/intake/apply", {
                method: "POST",
                body: { stage_id: analyzed.stage_id, selected_ids: [], archive_only: true, attach_nep: null },
              });
              toast(`Archived as ${committed.version_tag} in Evidence Vault.`, "ok");
              await refreshVersions(committed.id);
            } catch (err) {
              autoErr.textContent = err.message;
              autoErr.hidden = false;
              archiveBtn.disabled = false;
            }
          },
        }, "Archive in Evidence Vault") : null;

        autoHost.replaceChildren(
          h("div", { class: "panel stack", style: { borderColor: "var(--seal, #4A3AA8)" } },
            h("div", { class: "panel-head" },
              h("div", {},
                h("h3", {}, `${res.active_domain_label}${ef.metric_code ? ` · Metric ${ef.metric_code}` : ""}`),
                h("p", {}, `${res.filename} · ${Math.round((cls.confidence || 0) * 100)}% confidence${pagesNote}`)),
              h("span", { class: `chip ${badgeTone}` }, cls.badge || "REVIEW")),
            ...(res.warnings || []).map((w) => h("p", { class: "notice warn" }, w)),
            hasFuzzyOnly ? h("p", { class: "notice warn" }, "Safety Gate: Columns below 80% confidence (fuzzy) are NOT auto-filled so wrong values cannot enter your database. Only exact/alias matches (≥ 80%) are applied.") : null,
            ef.facts?.length ? dataTable({
              caption: "Extracted fields",
              rows: ef.facts.map((x) => ({ ...x, conf: `${Math.round((x.confidence || 0) * 100)}%` })),
              columns: [
                { key: "label", label: "Field" },
                { key: "value", label: "Extracted value", title: true },
                { key: "location", label: "Source" },
                { key: "conf", label: "Conf." },
              ],
            }) : null,
            (res.tables || []).map((tb) => {
              const mapRows = Object.entries(tb.header_map?.mapping || {}).map(([col, info]) => ({
                col,
                target: info.target || "— unmapped —",
                conf: info.target ? `${Math.round(info.confidence * 100)}%` : "—",
                mode: info.mode,
              }));
              return h("div", { class: "stack" },
                h("strong", {}, `Detected table: ${tb.name} (${tb.row_count} rows)`),
                dataTable({
                  caption: `Mapping for ${tb.name}`,
                  rows: mapRows,
                  columns: [
                    { key: "col", label: "Source column", title: true },
                    { key: "target", label: "Maps to" },
                    { key: "conf", label: "Conf." },
                    { key: "mode", label: "Mode" },
                  ],
                }));
            }),
            h("div", { class: "actions" }, applyNowBtn, archiveBtn),
          ),
        );
        autoHost.scrollIntoView({ block: "nearest" });
      }

      async function runAutoAnalyze(f) {
        if (!f) return;
        currentFile = f;
        autoErr.hidden = true;
        autoStatus.textContent = `Reading & understanding ${f.name}…`;
        autoHost.replaceChildren();
        try {
          const fd = new FormData();
          fd.append("file", f);
          const res = await api("/api/intake/smart-analyze", { method: "POST", form: fd });
          autoStatus.textContent = `Ready: ${f.name} (${fileSize(f.size)})`;
          renderSmartResult(res, f);
        } catch (err) {
          autoErr.textContent = err.message;
          autoErr.hidden = false;
          autoStatus.textContent = "Could not read that file.";
        }
      }

      const dropInput = h("input", {
        type: "file",
        accept: ACCEPT_EXTS,
        style: { display: "none" },
        onchange: () => { if (dropInput.files?.[0]) runAutoAnalyze(dropInput.files[0]); },
      });
      const dropZone = h("div", {
        style: {
          border: "2px dashed var(--edge-strong, #CBD5E1)",
          borderRadius: "10px",
          padding: "20px",
          textAlign: "center",
          background: "var(--well, #F8FAFC)",
          cursor: "pointer",
        },
        onclick: () => dropInput.click(),
        ondragover: (e) => { e.preventDefault(); dropZone.style.borderColor = "var(--seal, #4A3AA8)"; },
        ondragleave: () => { dropZone.style.borderColor = "var(--edge-strong, #CBD5E1)"; },
        ondrop: (e) => {
          e.preventDefault();
          dropZone.style.borderColor = "var(--edge-strong, #CBD5E1)";
          if (e.dataTransfer?.files?.[0]) runAutoAnalyze(e.dataTransfer.files[0]);
        },
      },
        dropInput,
        h("strong", { style: { display: "block", fontSize: "15px" } }, "Drop any document here (or click to choose)"),
        autoStatus,
      );

      const folderInput = h("input", {
        type: "text",
        placeholder: "Or paste local folder path, e.g. D:\\Karnavati University\\NAAC\\re-dvv",
        style: { flex: "1", minWidth: "240px" },
      });
      const browseBtn = h("button", {
        class: "btn",
        type: "button",
        onclick: async () => {
          browseBtn.disabled = true;
          autoErr.hidden = true;
          try {
            const r = await api("/api/intake/browse-folder", { method: "POST" });
            if (r.path) folderInput.value = r.path;
          } catch (err) {
            autoErr.textContent = err.message;
            autoErr.hidden = false;
          } finally {
            browseBtn.disabled = false;
          }
        },
      }, "Browse…");
      const SCAN_STORE_KEY = "bu-v15-last-scan";
      const LOG_STORE_KEY = "bu-v15-last-logs";
      const folderHost = h("div", { class: "stack" });
      const liveStatusHost = h("div", { class: "stack" });

      function renderFolderScanResult(scan, initialLogs = null) {
        const allItems = scan.items || [];
        let filterMode = "all";
        const tableHost = h("div", { class: "table-wrap intake-scan-scroll", style: { maxHeight: "62vh", overflow: "auto", border: "1px solid var(--edge-strong, #CBD5E1)", borderRadius: "3px" } });
        const logHost = h("div", { class: "stack" });
        const readyItems = allItems.filter((x) => x.badge === "READY_TO_FILL");

        if (initialLogs?.length) {
          logHost.replaceChildren(h("div", { class: "notice ok" }, h("strong", {}, "Previous Apply Log (persisted):"), h("pre", { style: { margin: "6px 0 0", whiteSpace: "pre-wrap", fontSize: "12px" } }, initialLogs.join("\n"))));
        }

        const filterButtons = [
          ["all", `All (${allItems.length})`],
          ["READY_TO_FILL", `Ready to Fill (${readyItems.length})`],
          ["APPLIED", `Already Applied (${allItems.filter((x) => x.badge === "APPLIED").length})`],
          ["NEEDS_OCR", `Scanned / OCR (${allItems.filter((x) => x.badge === "NEEDS_OCR").length})`],
          ["EVIDENCE_ONLY", `Evidence Only (${allItems.filter((x) => x.badge === "EVIDENCE_ONLY").length})`],
        ].map(([k, lbl]) => h("button", {
          class: `btn small${k === "all" ? " primary" : ""}`,
          type: "button",
          onclick: (e) => {
            filterMode = k;
            filterButtons.forEach((b) => b.classList.remove("primary"));
            e.currentTarget.classList.add("primary");
            drawScanTable();
          },
        }, lbl));

        const evidenceItems = allItems.filter((x) => x.badge === "EVIDENCE_ONLY" || x.badge === "NEEDS_OCR");
        const linkEvBtn = evidenceItems.length ? h("button", {
          class: "btn small",
          type: "button",
          onclick: async () => {
            linkEvBtn.disabled = true;
            linkEvBtn.textContent = `Linking ${evidenceItems.length}…`;
            try {
              const res = await api("/api/intake/link-evidence-bulk", {
                method: "POST",
                body: {
                  items: evidenceItems.map((x) => ({
                    file: x.file,
                    name: x.name || x.file.split(/[/\\]/).pop(),
                    metric: x.metric,
                    year: x.year,
                    size: x.size || 0,
                    full_path: x.full_path || "",
                  })),
                },
              });
              evidenceItems.forEach((x) => { x.badge = "APPLIED"; x.db_status = "Linked (Evidence Vault)"; });
              try { localStorage.setItem(SCAN_STORE_KEY, JSON.stringify(scan)); } catch {}
              logHost.replaceChildren(
                h("div", { class: "notice ok" },
                  h("strong", {}, `Evidence Vault Linked — ${res.added} added, ${res.updated} updated (${res.total_corpus} total files indexed in corpus_files).`)));
              drawScanTable();
              linkEvBtn.textContent = `Linked (${res.added + res.updated})`;
              toast(`Linked ${res.added} new & ${res.updated} updated evidence files to metrics.`, "ok");
            } catch (err) {
              autoErr.textContent = err.message;
              autoErr.hidden = false;
              linkEvBtn.textContent = `Link Evidence (${evidenceItems.length})`;
            } finally {
              linkEvBtn.disabled = false;
            }
          },
        }, `Link Evidence (${evidenceItems.length})`) : null;

        const clearScanBtn = h("button", {
          class: "btn small",
          type: "button",
          onclick: () => {
            try { localStorage.removeItem(SCAN_STORE_KEY); localStorage.removeItem(LOG_STORE_KEY); } catch {}
            folderHost.replaceChildren();
            toast("Cleared saved folder scan.", "ok");
          },
        }, "Clear scan");

        const bulkBtn = readyItems.length ? h("button", {
          class: "btn primary small",
          type: "button",
          onclick: async () => {
            bulkBtn.disabled = true;
            bulkBtn.textContent = `Applying ${readyItems.length}…`;
            const logs = [];
            for (const item of readyItems) {
              try {
                const detail = await api("/api/intake/smart-analyze-path", { method: "POST", body: { path: item.full_path } });
                const ef = detail.extracted_facts || {};
                const escCsv = (v) => { const s = String(v ?? ""); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
                let csvFile = null;
                if (ef.metric_code && (ef.option || ef.response || ef.year_values?.length)) {
                  const rows = ["metric,input,year,school,value,option"];
                  if (ef.year_values?.length) {
                    for (const yv of ef.year_values) rows.push([ef.metric_code, "", yv.year, "", yv.value, ef.option || ""].map(escCsv).join(","));
                  } else {
                    rows.push([ef.metric_code, "", item.year !== "—" ? item.year : activeYear, "", ef.response || "", ef.option || ""].map(escCsv).join(","));
                  }
                  csvFile = new File([rows.join("\n") + "\n"], `naac_inputs-${ef.metric_code}.csv`, { type: "text/csv" });
                } else if (detail.tables?.length) {
                  const tb = detail.tables.find((t) => Object.values(t.header_map?.mapping || {}).filter((m) => m.target && m.confidence >= 0.80).length >= 2);
                  if (tb) {
                    const colMap = {};
                    Object.entries(tb.header_map.mapping).forEach(([k, v]) => { if (v.target && v.confidence >= 0.80) colMap[k] = v.target; });
                    const csvLines = [Object.values(colMap).map(escCsv).join(",")];
                    for (const r of (tb.sample_rows || [])) csvLines.push(Object.keys(colMap).map((src) => escCsv(r.data?.[src] ?? "")).join(","));
                    csvFile = new File([csvLines.join("\n") + "\n"], `${detail.active_domain}-from-${item.name}.csv`, { type: "text/csv" });
                  }
                }
                if (!csvFile) { logs.push(`SKIPPED: ${item.name} (no high-confidence fillable fields)`); continue; }
                const fd2 = new FormData();
                fd2.append("file", csvFile);
                fd2.append("note", `Bulk auto-applied from ${item.file}`);
                const analyzed = await api("/api/intake/analyze", { method: "POST", form: fd2 });
                const selIds = (analyzed.operations || []).filter((o) => o.action !== "skip").map((o) => o.op_id);
                if (selIds.length === 0) { logs.push(`SKIPPED: ${item.name} (0 matching metric schema rows)`); continue; }
                const valSummary = (analyzed.operations || [])
                  .filter((o) => selIds.includes(o.op_id))
                  .map((o) => `${o.label}: ${o.before ?? "empty"} → ${o.after}`)
                  .join("; ");
                const committed = await api("/api/intake/apply", {
                  method: "POST",
                  body: { stage_id: analyzed.stage_id, selected_ids: selIds, archive_only: false, attach_nep: null },
                });
                item.badge = "APPLIED";
                item.db_status = `Applied (${committed.version_tag})`;
                logs.push(`APPLIED: ${item.name} → ${committed.version_tag} | ${valSummary}`);
              } catch (err) {
                logs.push(`ERROR: ${item.name} — ${err.message}`);
              }
            }
            try {
              localStorage.setItem(SCAN_STORE_KEY, JSON.stringify(scan));
              localStorage.setItem(LOG_STORE_KEY, JSON.stringify(logs));
            } catch {}
            const appliedCnt = logs.filter((l) => l.startsWith("APPLIED")).length;
            const skippedCnt = logs.filter((l) => l.startsWith("SKIPPED")).length;
            const errCnt = logs.filter((l) => l.startsWith("ERROR")).length;
            logHost.replaceChildren(
              h("div", { class: `notice ${appliedCnt ? "ok" : "warn"}` },
                h("strong", {}, `Bulk Apply Log — ${appliedCnt} applied, ${skippedCnt} skipped, ${errCnt} failed:`),
                h("pre", { style: { margin: "6px 0 0", whiteSpace: "pre-wrap", fontSize: "12px" } }, logs.join("\n") || "No rows processed.")));
            drawScanTable();
            bulkBtn.disabled = false;
            bulkBtn.textContent = `Done (${appliedCnt} applied)`;
            toast(`Bulk apply finished: ${appliedCnt} applied, ${skippedCnt} skipped, ${errCnt} failed.`, appliedCnt ? "ok" : "warn");
            if (appliedCnt > 0) await refreshVersions();
          },
        }, `Bulk Apply Ready (${readyItems.length})`) : null;

        function drawScanTable() {
          const rows = filterMode === "all" ? allItems : allItems.filter((x) => x.badge === filterMode);
          const badgeTone = (b) => b === "READY_TO_FILL" ? "ok" : b === "APPLIED" ? "seal" : b === "NEEDS_OCR" ? "warn" : "";
          tableHost.replaceChildren(
            h("table", { style: { width: "100%", borderCollapse: "collapse", fontSize: "13px" } },
              h("thead", {}, h("tr", { style: { position: "sticky", top: 0, background: "var(--well, #F8FAFC)", zIndex: 1 } },
                ["File", "Metric", "Year", "Extracted Summary", "DB Status", "Action"].map((t) => h("th", { style: { padding: "8px 10px", textAlign: "left", borderBottom: "1px solid var(--edge-strong, #CBD5E1)" } }, t)))),
              h("tbody", {}, rows.map((x) => h("tr", {},
                h("td", { style: { padding: "7px 10px", borderBottom: "1px solid var(--rule-soft, #ECEFF2)", fontWeight: "500" } }, x.file),
                h("td", { style: { padding: "7px 10px", borderBottom: "1px solid var(--rule-soft, #ECEFF2)" } }, x.metric),
                h("td", { style: { padding: "7px 10px", borderBottom: "1px solid var(--rule-soft, #ECEFF2)", whiteSpace: "nowrap" } }, x.year),
                h("td", { style: { padding: "7px 10px", borderBottom: "1px solid var(--rule-soft, #ECEFF2)" } }, x.summary),
                h("td", { style: { padding: "7px 10px", borderBottom: "1px solid var(--rule-soft, #ECEFF2)", whiteSpace: "nowrap" } }, h("span", { class: `chip ${badgeTone(x.badge)}` }, x.db_status)),
                h("td", { style: { padding: "7px 10px", borderBottom: "1px solid var(--rule-soft, #ECEFF2)", whiteSpace: "nowrap" } }, h("button", {
                  class: "btn small",
                  type: "button",
                  onclick: async () => {
                    autoErr.hidden = true;
                    try {
                      const detail = await api("/api/intake/smart-analyze-path", { method: "POST", body: { path: x.full_path } });
                      renderSmartResult(detail, null);
                    } catch (err) {
                      autoErr.textContent = err.message;
                      autoErr.hidden = false;
                    }
                  },
                }, x.can_fill ? "Inspect & Fill →" : "Inspect")),
              )))),
          );
        }
        drawScanTable();

        folderHost.replaceChildren(
          h("div", { class: "panel stack" },
            h("div", { class: "panel-head" },
              h("div", {},
                h("h3", {}, `Folder Scan — Showing all ${allItems.length} of ${scan.total_found} file(s)`),
                h("p", {}, `${scan.root} · ${scan.fillable_count || 0} fillable · ${scan.scanned_pdfs || 0} scanned/OCR`)),
              h("div", { class: "actions" }, bulkBtn, linkEvBtn, clearScanBtn)),
            h("div", { class: "actions", style: { flexWrap: "wrap", gap: "6px" } }, ...filterButtons),
            logHost,
            tableHost,
          ),
        );
      }

      // Restore previous scan automatically across page refreshes!
      try {
        const savedScan = JSON.parse(localStorage.getItem(SCAN_STORE_KEY) || "null");
        const savedLogs = JSON.parse(localStorage.getItem(LOG_STORE_KEY) || "null");
        if (savedScan?.items?.length) {
          folderInput.value = savedScan.root || "";
          setTimeout(() => renderFolderScanResult(savedScan, savedLogs), 0);
        }
      } catch {}

      const folderBtn = h("button", {
        class: "btn",
        type: "button",
        onclick: async () => {
          const p = folderInput.value.trim();
          if (!p) { folderInput.focus(); return; }
          folderBtn.disabled = true;
          folderBtn.textContent = "Scanning…";
          autoErr.hidden = true;
          try {
            const scan = await api("/api/intake/smart-folder", { method: "POST", body: { path: p, max_files: 0 } });
            try { localStorage.setItem(SCAN_STORE_KEY, JSON.stringify(scan)); localStorage.removeItem(LOG_STORE_KEY); } catch {}
            renderFolderScanResult(scan, null);
          } catch (err) {
            autoErr.textContent = err.message;
            autoErr.hidden = false;
          } finally {
            folderBtn.disabled = false;
            folderBtn.textContent = "Scan folder";
          }
        },
      }, "Scan folder");

      const liveStatusBtn = h("button", {
        class: "btn small",
        type: "button",
        onclick: async () => {
          liveStatusBtn.disabled = true;
          try {
            const d = await api("/api/reports/dossier");
            const rows = (d.criteria || d.extended_profile || []).slice(0, 40).map((r) => ({
              section: r.section || r.criterion || "—",
              name: r.name || r.label || r.code || "—",
              latest: (r.series || []).slice(-1)[0]?.value ?? r.value ?? "—",
              period: (r.series || []).slice(-1)[0]?.period ?? d.periods?.slice(-1)[0] ?? activeYear,
            }));
            liveStatusHost.replaceChildren(
              h("div", { class: "panel stack" },
                h("div", { class: "panel-head" },
                  h("div", {}, h("h3", {}, "Live Metric & Criterion Status"), h("p", {}, `Current DB snapshot compiled from recorded figures & active versions (${activeYear}).`)),
                  h("a", { class: "btn small", href: "#/quality/naac" }, "Open NAAC Readiness →")),
                rows.length ? dataTable({
                  caption: "Live DB metric snapshot",
                  rows,
                  columns: [
                    { key: "section", label: "Section / Criterion" },
                    { key: "name", label: "Indicator", title: true },
                    { key: "latest", label: "Latest Value" },
                    { key: "period", label: "Year" },
                  ],
                }) : h("p", { class: "small muted" }, "No live metric rows found yet."),
              ),
            );
          } catch (err) {
            autoErr.textContent = err.message;
            autoErr.hidden = false;
          } finally {
            liveStatusBtn.disabled = false;
          }
        },
      }, "Live Metric Status");

      let isWide = document.body.classList.contains("intake-focus-mode");
      const expandBtn = h("button", {
        class: "btn small primary",
        type: "button",
        onclick: () => {
          isWide = !isWide;
          document.body.classList.toggle("intake-focus-mode", isWide);
          expandBtn.textContent = isWide ? "Exit Full Screen" : "Full Screen Mode";
        },
      }, isWide ? "Exit Full Screen" : "Full Screen Mode");

      const stepBar = h("div", { class: "intake-step-bar" },
        h("div", { class: "intake-step-pill" }, h("strong", {}, "1. Drop File or Scan Folder"), h("span", {}, "PDF, XLSX, DOCX, CSV, JSON (no file-count limit / 100 MB each)")),
        h("div", { class: "intake-step-pill" }, h("strong", {}, "2. Review Honest Status & Values"), h("span", {}, "Year, Metric, DB Status & ≥ 80% confidence gate")),
        h("div", { class: "intake-step-pill" }, h("strong", {}, "3. Apply with Safety Backup"), h("span", {}, "Exact before → after log, ledger seal & 1-click Undo")),
      );

      const smartTopCard = h("section", { class: "panel stack" },
        h("div", { class: "panel-head" },
          h("div", {},
            h("h3", {}, "Universal Smart Intake — Command Workspace"),
            h("p", {}, "Auto-classifies across all 12 HEI domains, extracts structured values with source page/line, and prevents silent overwrites.")),
          h("div", { class: "actions" }, liveStatusBtn, expandBtn)),
        stepBar,
        dropZone,
        h("div", { class: "row", style: { gap: "8px", alignItems: "center", flexWrap: "wrap" } }, folderInput, browseBtn, folderBtn),
        autoErr,
      );

      const manualDrawer = h("details", { class: "panel" },
        h("summary", { style: { cursor: "pointer", fontWeight: "600", padding: "4px 0" } }, "Manual / Advanced: Official CSV templates & safety snapshots"),
        h("div", { class: "stack", style: { marginTop: "12px" } }, toolsCard, uploadForm, smartHost, planHost),
      );
      wrap.append(smartTopCard, liveStatusHost, autoHost, folderHost, manualDrawer);
      return wrap;
    };

    bench.show(inspectorPane({
      title: t("Data & checkpoints"),
      sub: "Save DB safety snapshots, use exact Official CSV Templates for bulk updates, and archive documents cleanly in Evidence Vault.",
      tabs: [{ id: "stage", label: "Templates & checkpoints", render: renderBody }],
    }));
  }

  bench = workbench(queue, null);

  if (ctx.query.ver || ctx.query.id) {
    const match = (state.items || []).find((x) => String(x.id) === String(ctx.query.id) || x.version_tag === ctx.query.ver);
    if (match) queue.pick(String(match.id));
    else showUploadInspector();
  } else {
    showUploadInspector();
  }

  return h("div", { class: "page fit intake-page" },
    pageHead("Data & checkpoints", "Maintain exact CSV template updates, versioned database checkpoints with 1-click rollback, and verifiable Evidence Vault reports."),
    stripHost,
    bench.el,
  );
}
