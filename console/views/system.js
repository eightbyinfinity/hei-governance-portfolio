// System (Registrar and Chief AI Officer): set-up checklist, accounts, devices signed in, backups, reminders, network.
import { hashText, api, dataTable, drawer, empty, field, figures, fmtDate, fmtTime, form, h, icon, num, select, src, statusChip, titleCell, toast } from "../ui.js";
import { hub, tabOf } from "./shared.js";

const TABS = [
  { id: "setup", label: "Set-up" },
  { id: "pulse", label: "Audit cadence" },
  { id: "accounts", label: "Accounts" },
  { id: "devices", label: "Devices" },
  { id: "backups", label: "Backups" },
  { id: "reminders", label: "Reminders" },
  { id: "health", label: "Data health" },
  { id: "measures", label: "Measures" },
];
const ROLE_OPTIONS = [["registrar", "Registrar"], ["caio", "Chief AI Officer"], ["chair", "Chair of Council (Vice-Chancellor)"],
  ["iqac", "Director, IQAC"], ["dean", "Dean of Academic Affairs"], ["coe", "Controller of Examinations"], ["officer", "Office staff"], ["auditor", "Statutory auditor"]];
const chip = (kind, text) => h("span", { class: `chip ${kind}` }, text);
const when = (iso) => (iso ? fmtTime(iso) : "");
const mb = (n) => `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0)} MB`;

export async function systemView(ctx) {
  const tab = tabOf(ctx, TABS, "setup");
  const s = await api("/api/system");
  let body;
  if (tab === "setup") body = setupTab(ctx, s);
  else if (tab === "pulse") body = await pulseTab(ctx, s);
  else if (tab === "accounts") body = await accountsTab(ctx, s);
  else if (tab === "devices") body = await devicesTab(ctx, s);
  else if (tab === "backups") body = await backupsTab(ctx, s);
  else if (tab === "health") body = await healthTab(ctx);
  else if (tab === "measures") body = await measuresTab(ctx);
  else body = await remindersTab(ctx, s);
  const done = s.checklist.filter((c) => c.done).length;
  return hub(ctx, {
    area: "system", title: "System", current: tab, tabs: TABS,
    purpose: "Set-up, accounts, the devices signed in, nightly backups with restore tests, and reminders.",
    figuresEl: figures([
      { value: `${done} of ${s.checklist.length}`, label: "Set-up steps done", meta: [`${s.checklist.filter((c) => c.needs_it && !c.done).length} wait for the university's IT`] },
      { value: s.last_backup ? fmtDate(s.last_backup.made_at) : "None yet", label: "Last backup", meta: [s.last_backup ? `${s.last_backup.ledger_entries} ledger entries` : `Nightly after ${s.config.backup_hour}:00`] },
      { value: s.https ? "HTTPS" : "HTTP", label: "Connection", meta: [s.lan.length ? "Open to this network" : "This computer only"] },
      { value: mb(s.db_bytes), label: "Database", meta: [s.demo ? "Demonstration records" : "Live records"] },
    ]),
    body,
  });
}

// ------------------------------------------------ set-up checklist, network, memberships
function setupTab(ctx, s) {
  const items = s.checklist;
  const net = h("section", { class: "panel stack" }, h("h2", {}, "How devices connect"),
    s.lan.length ? [h("p", {}, "Other laptops, tablets and phones on this network open:"),
      h("ul", { class: "plain" }, s.lan.map((ip) => h("li", {}, h("code", { class: "big-code" }, `${s.https ? "https" : "http"}://${ip}:${s.port || location.port}`)))),
      h("p", { class: "small muted" }, "Each device signs in with its own account. If a device cannot connect, allow Python through this computer's firewall for private networks.",
        s.https ? " The certificate is made by this computer, so each device warns once; choose to continue." : " Start with --https to encrypt the connection on the network.")]
      : h("p", {}, "The console listens on this computer only. To test with other devices on your Wi-Fi, start it with ", h("code", {}, "start-network.bat"),
        " (or ", h("code", {}, "run.py --lan --https"), "). Every device then signs in with a password."));
  const canCorpus = s.can_manage || ctx.user.role === "caio";
  const corpusPanel = canCorpus ? h("section", { class: "panel stack" },
    h("h2", {}, "Evidence corpus & AI gateway"),
    h("p", { class: "small muted" }, "Bind the Cycle 1 NAAC evidence folder on this server to stream raw files directly in Preview/Download."),
    (() => {
      const inp = h("input", { name: "path", placeholder: "e.g. D:/NAAC/Cycle1/naac", maxlength: 400 });
      const statusEl = h("p", { class: "small muted" }, "Loading current folder status…");
      const outEl = h("div", {});
      api("/api/system/corpus-dir").then((d) => {
        inp.value = d.path || "";
        statusEl.textContent = d.exists
          ? `Mounted: ${d.matched} of ${d.total} indexed corpus files verified on disk. AI provider: ${d.ai?.provider || "anthropic"} (${d.ai?.active ? d.ai.model : "template fallback"}).`
          : `Not mounted (${d.total} indexed records currently use signed Index Certificate PDFs). AI provider: ${d.ai?.provider || "anthropic"} (${d.ai?.active ? d.ai.model : "template fallback"}).`;
      }).catch(() => { statusEl.textContent = "Status check unavailable."; });
      const runCheck = async (dry) => {
        try {
          const r = await api("/api/system/corpus-dir", { method: "POST", body: { path: inp.value, dry_run: dry } });
          outEl.replaceChildren(h("p", { class: `notice ${r.exists ? "ok" : ""}` },
            dry ? `Test result: ${r.matched} of ${r.total} indexed corpus files found at ${r.path || "(empty)"}.`
              : `Saved. ${r.matched} of ${r.total} indexed corpus files are now live.`));
          if (!dry) statusEl.textContent = `Mounted: ${r.matched} of ${r.total} indexed corpus files verified on disk.`;
        } catch (err) { toast(err.message, "bad"); }
      };
      return h("div", { class: "stack" },
        statusEl,
        field("Corpus directory path", inp, "Leave blank to fall back to Index Certificate PDFs."),
        h("div", { class: "actions" },
          h("button", { class: "btn small", type: "button", onclick: () => runCheck(true) }, "Test path"),
          h("button", { class: "btn small primary", type: "button", onclick: () => runCheck(false) }, "Save & bind")),
        outEl);
    })()) : null;

  const bodies = s.bodies;
  // Two panes (12.13): the checklist on the left; how devices connect and the memberships on the right.
  return h("div", { class: "workstation" },
    h("div", { class: "main" }, h("section", { class: "panel flush" },
      h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Set-up checklist"), h("p", {}, "What a real installation needs. Items marked IT wait for the university's server, mail account or certificate."))),
      h("ul", { class: "worklist" }, items.map((c) => h("li", {},
        h("div", { class: "what" },
          h("div", { class: "meta" }, c.done ? chip("ok", "Done") : c.needs_it ? chip("warn", "Needs IT") : c.needs_you ? chip("seal", "Needs the statutes") : chip("bad", "To do")),
          h("strong", {}, c.title), h("span", { class: "sub" }, c.detail)),
        h("div", { class: "end" }, c.route && !c.done ? (c.route === "#/councils/bodies"
          ? h("button", { class: "btn small", type: "button", onclick: () => document.getElementById("memberships")?.scrollIntoView({ behavior: "smooth" }) }, "Open")
          : h("a", { class: "btn small", href: c.route }, "Open")) : null)))))),
    h("div", { class: "side" }, net, corpusPanel,
    h("section", { class: "panel flush", id: "memberships" },
      h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Council and committee memberships"),
        h("p", {}, "Quorum is worked out from these numbers. Enter them from the statutes, with the clause, to replace the demonstration numbers."))),
      dataTable({ caption: "Memberships", rows: bodies, onOpen: s.can_manage ? (b) => bodyDrawer(ctx, b) : undefined, columns: [
        { key: "name", label: "Body", title: true, render: (b) => titleCell(b.name, b.kind) },
        { key: "member_count", label: "Members", num: true },
        { key: "quorum", label: "Quorum", render: (b) => b.quorum_rule === "PERCENT" ? `${b.quorum_value}% of members` : `${b.quorum_value} members` },
        { key: "source_id", label: "Source", render: (b) => b.source_id === "ENTERED" ? src("entered", "Entered from the statutes")
          : b.source_id === "INSTITUTION-DOCS" ? src("official", "Named at the latest sitting in the signed minutes; quorum rule still from the console default")
          : src("demonstration", "Demonstration number; replace from the statutes") }] }))));
}

function bodyDrawer(ctx, b) {
  const { close } = drawer(b.name, form([
    h("div", { class: "cols" },
      field("Members", h("input", { name: "member_count", type: "number", min: 1, max: 500, value: b.member_count, required: true })),
      field("Quorum is", select("quorum_rule", [["PERCENT", "A percentage of members"], ["ABSOLUTE", "A number of members"]], b.quorum_rule))),
    field("Quorum", h("input", { name: "quorum_value", type: "number", min: 1, max: 500, value: b.quorum_value, required: true })),
    field("Statute or ordinance clause", h("input", { name: "reference", required: true, minlength: 3, maxlength: 200, placeholder: "For example, Statute 12(3)" })),
  ], "Save from the statutes", async (fd) => {
    await api(`/api/bodies/${encodeURIComponent(b.id)}`, { method: "PUT", body: { member_count: Number(fd.get("member_count")), quorum_rule: fd.get("quorum_rule"),
      quorum_value: Number(fd.get("quorum_value")), reference: fd.get("reference") } });
    close(); toast("Saved. Quorum for future sittings uses these numbers; the ledger records the clause."); ctx.reload();
  }), { subtitle: "Membership and quorum" });
}

// ------------------------------------------------ accounts
async function accountsTab(ctx, s) {
  const users = await api("/api/system/access-review");
  const flagged = users.filter((u) => u.flag).length;
  return h("section", { class: "panel flush" },
    h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Accounts and access review"),
      h("p", {}, `Who can do what, when they last signed in, and whether they use two-step sign-in. ${flagged ? `${flagged} accounts need a look.` : "Nothing needs a look."} Review this each quarter and keep the export as the record.`)),
      h("div", { class: "actions" },
        h("a", { class: "btn", href: "/api/system/access-review.csv", download: "access-review.csv" }, "Export the review"),
        s.can_manage ? h("button", { class: "btn primary", type: "button", onclick: () => newUser(ctx) }, icon("plus", 18), "Add an account") : null)),
    dataTable({ caption: "Accounts", rows: users, onOpen: s.can_manage ? (u) => userDrawer(ctx, u) : undefined, columns: [
      { key: "login", label: "Account", title: true, render: (u) => titleCell(u.login, u.display_name) },
      { key: "can_change", label: "Can change" },
      { key: "totp_enabled", label: "Two-step", render: (u) => u.totp_enabled ? chip("ok", "On") : h("span", { class: "muted" }, "Off") },
      { key: "last_sign_in", label: "Last sign-in", sort: (u) => u.last_sign_in || "", render: (u) => u.last_sign_in ? when(u.last_sign_in) : h("span", { class: "muted" }, "Never") },
      { key: "active", label: "State", render: (u) => !u.active ? chip("bad", "Deactivated") : u.flag ? chip("warn", u.flag) : u.must_change ? chip("warn", "One-time password") : chip("ok", "Active") }] }));
}

function newUser(ctx) {
  const office = h("div", {}, field("Office", select("office", ctx.offices.map((o) => [o.code, o.name]), ctx.offices[0]?.code)));
  const role = select("role", ROLE_OPTIONS, "officer", { onchange: () => { office.hidden = role.value !== "officer"; } });
  const { close } = drawer("Add an account", form([
    field("User ID", h("input", { name: "login", required: true, pattern: "[A-Za-z0-9._\\-]{3,40}", maxlength: 40, autocomplete: "off" }), "Letters, digits, dots, dashes. For example dean.academics2."),
    field("Name or role shown", h("input", { name: "display_name", required: true, maxlength: 120 })),
    field("Role", role), office,
    field("Email for reminders", h("input", { name: "email", type: "email", maxlength: 120 }), "Optional. Used only when email reminders are switched on."),
  ], "Add the account", async (fd) => {
    const body = { login: fd.get("login"), display_name: fd.get("display_name"), role: fd.get("role") };
    if (body.role === "officer") body.office = fd.get("office");
    if (fd.get("email")) body.email = fd.get("email");
    const r = await api("/api/users", { method: "POST", body });
    close(); ctx.reload();
    drawer(`One-time password for ${r.login}`, h("div", { class: "stack" },
      h("p", {}, "Give this to the officer in person. It is shown only once and must be changed at the first sign-in."),
      h("p", {}, h("code", { class: "big-code" }, r.one_time_password))));
  }), { subtitle: "Registrar" });
}

function userDrawer(ctx, u) {
  const me = u.login === ctx.user.login;
  drawer(u.login, h("div", { class: "stack-lg" },
    h("dl", { class: "kv" }, h("dt", {}, "Role"), h("dd", {}, u.display_name), h("dt", {}, "Created"), h("dd", {}, fmtDate(u.created_at)),
      h("dt", {}, "State"), h("dd", {}, u.active ? "Active" : "Deactivated")),
    me ? h("p", { class: "muted" }, "Change your own password from your account menu.") : h("div", { class: "actions" },
      h("button", { class: "btn", type: "button", onclick: async () => {
        try { const r = await api(`/api/users/${u.id}/reset`, { method: "POST" });
          drawer(`One-time password for ${r.login}`, h("div", { class: "stack" }, h("p", {}, "Shown only once. The officer is signed out everywhere and must choose a new password."),
            h("p", {}, h("code", { class: "big-code" }, r.one_time_password)))); ctx.reload(); }
        catch (err) { toast(err.message, "bad"); }
      } }, "Reset password"),
      u.totp_enabled ? h("button", { class: "btn", type: "button", onclick: async () => {
        try { await api(`/api/users/${u.id}/two-step-reset`, { method: "POST" }); toast("Two-step sign-in reset. The officer sets it up again at the next sign-in."); ctx.reload(); }
        catch (err) { toast(err.message, "bad"); }
      } }, "Reset two-step sign-in") : null,
      h("button", { class: "btn", type: "button", onclick: async () => {
        try { await api(`/api/users/${u.id}`, { method: "PUT", body: { active: !u.active } });
          toast(u.active ? "Deactivated and signed out on every device." : "Reactivated."); ctx.reload(); document.querySelector(".drawer .close")?.click(); }
        catch (err) { toast(err.message, "bad"); }
      } }, u.active ? "Deactivate" : "Reactivate"))), { subtitle: "Account" });
}

// ------------------------------------------------ devices
async function devicesTab(ctx, s) {
  const rows = await api("/api/sessions");
  return h("section", { class: "panel flush" },
    h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Devices signed in"),
      h("p", {}, "Every browser session with its device, network address and last activity. Signing a device out ends that session only."))),
    rows.length ? dataTable({ caption: "Devices signed in", rows, columns: [
      { key: "login", label: "Account", title: true, render: (r) => titleCell(r.login, r.display_name) },
      { key: "device_label", label: "Device" },
      { key: "ip", label: "Address", render: (r) => r.ip ? h("code", {}, r.ip) : "" },
      { key: "last_seen", label: "Last active", sort: (r) => r.last_seen || r.created_at, render: (r) => when(r.last_seen || r.created_at) },
      { key: "act", label: "", render: (r) => s.can_manage && r.login !== ctx.user.login ? h("button", { class: "btn small", type: "button", onclick: async () => {
        try { await api(`/api/sessions/${r.id}`, { method: "DELETE" }); toast("Signed out."); ctx.reload(); } catch (err) { toast(err.message, "bad"); }
      } }, "Sign out") : "" }] })
      : h("div", { style: { padding: "0 24px 24px" } }, empty("No device is signed in.", "")));
}

// ------------------------------------------------ backups
async function backupsTab(ctx, s) {
  const list = await api("/api/backups");
  const verifyOut = h("div", {});
  return h("div", { class: "stack-lg" },
    h("section", { class: "panel stack" },
      h("div", { class: "row between" }, h("div", {}, h("h2", {}, "Backups"),
        h("p", { class: "muted" }, `A backup runs every night after ${s.config.backup_hour}:00 and when this computer next starts if it was off. The last ${s.config.keep} nightly backups are kept.`)),
        s.can_manage ? h("button", { class: "btn primary", type: "button", onclick: async (e) => {
          e.target.disabled = true;
          try { const b = await api("/api/backups", { method: "POST" }); toast(`Backup made: ${b.ledger_entries} ledger entries, ${b.evidence_files} evidence files.`); ctx.reload(); }
          catch (err) { toast(err.message, "bad"); e.target.disabled = false; }
        } }, "Back up now") : null),
      s.can_manage ? h("div", { class: "row" }, h("button", { class: "btn", type: "button", onclick: async (e) => {
        e.target.disabled = true;
        try {
          const r = await api("/api/backups/verify", { method: "POST" });
          verifyOut.replaceChildren(h("ul", { class: "plain-list" }, r.steps.map((x) => h("li", {}, chip(x.ok ? "ok" : "bad", x.ok ? "Passed" : "Failed"), ` ${x.step}: ${x.detail}.`))));
          toast(r.ok ? "Backup and restore verified end to end." : "The backup did not verify. Read the steps below.", r.ok ? undefined : "bad");
        } catch (err) { toast(err.message, "bad"); }
        e.target.disabled = false;
      } }, "Verify backup and restore end to end"), h("span", { class: "small muted" }, "Backs up, restores into a scratch folder, compares every table, and proves a tampered copy is refused.")) : null,
      verifyOut,
      h("p", { class: "notice" }, "Keep a copy of the signing key (signing.key in the data folder) somewhere safe and separate, such as a sealed USB drive. Backups do not contain it, and without it the ledger in a restored backup cannot be verified.")),
    h("section", { class: "panel flush" },
      list.length ? dataTable({ caption: "Backups", rows: list, columns: [
        { key: "made_at", label: "Made", title: true, sort: (b) => b.made_at, render: (b) => titleCell(when(b.made_at), b.made_by === "schedule" ? "Nightly" : `By ${b.made_by}`) },
        { key: "bytes", label: "Size", num: true, render: (b) => mb(b.bytes) },
        { key: "ledger_entries", label: "Ledger entries", num: true },
        { key: "copy_ok", label: "Copy", render: (b) => b.copy_ok === 1 ? chip("ok", "Copied") : b.copy_ok === 0 ? chip("bad", "Copy failed") : h("span", { class: "muted" }, "Not set") },
        { key: "restore", label: "Restore test", render: (b) => b.restore_at ? h("span", {}, b.restore_ok ? chip("ok", "Passed") : chip("bad", "Failed"),
          h("span", { class: "sub" }, b.restore_ok ? fmtDate(b.restore_at) : (b.restore_detail?.problems || [])[0] || "")) : h("span", { class: "muted" }, "Not tested") },
        { key: "act", label: "", render: (b) => h("div", { class: "actions nowrap" },
          b.present ? h("button", { class: "btn small", type: "button", onclick: async (e) => {
            e.target.disabled = true;
            try { const r = await api(`/api/backups/${b.id}/test-restore`, { method: "POST" });
              toast(r.ok ? `Restored and verified: ${r.ledger_entries} ledger entries, ${r.files_checked} files.` : `Restore test failed: ${r.problems[0]}`, r.ok ? "" : "bad"); ctx.reload(); }
            catch (err) { toast(err.message, "bad"); e.target.disabled = false; }
          } }, "Test a restore") : null,
          b.present && s.can_manage ? h("a", { class: "btn small", href: `/api/backups/${b.id}/file`, download: b.file }, "Download") : null) }] })
        : h("div", { style: { padding: "24px" } }, empty("No backup yet.", "Make the first one now; after that one runs every night."))));
}

// ------------------------------------------------ reminders
async function remindersTab(ctx, s) {
  const log = await api("/api/reminders/log");
  const last = s.reminders_last_run;
  return h("div", { class: "stack-lg" },
    h("section", { class: "panel stack" },
      h("div", { class: "row between" }, h("div", {}, h("h2", {}, "Reminders"),
        h("p", { class: "muted" }, `Every day after ${s.config.reminder_hour}:00, each officer is reminded of what falls due in the next seven days: statutory duties, action-taken reports, directives, deadlines and council sittings. Each item reminds once per due date.`)),
        s.can_manage ? h("button", { class: "btn primary", type: "button", onclick: async () => {
          try { const r = await api("/api/reminders/run", { method: "POST" }); toast(`${r.new} new reminders for ${r.users} officers.`); ctx.reload(); }
          catch (err) { toast(err.message, "bad"); }
        } }, "Send reminders now") : null),
      h("p", {}, last ? `Last run ${when(last.at)}: ${last.new} new reminders.` : "Not run yet."),
      h("p", { class: s.email ? "notice ok" : "notice" }, s.email ? "Email is on: each officer with an email address also gets one message listing their reminders."
        : "Email is off, so reminders appear in the console (in the inbox). To send them by email, the university's IT provides a mail account; it goes in institution.toml under [email], with the password in the data folder as smtp.password.")),
    h("section", { class: "panel flush" },
      log.length ? dataTable({ caption: "Reminders sent", rows: log, columns: [
        { key: "title", label: "Reminder", title: true, render: (r) => titleCell(r.title, `To ${r.login}`) },
        { key: "due_on", label: "Due", sort: (r) => r.due_on, render: (r) => fmtDate(r.due_on) },
        { key: "read_at", label: "Seen", render: (r) => r.read_at ? chip("ok", "Seen") : chip("", "Not yet") },
        { key: "email_state", label: "Email", render: (r) => statusChip(r.email_state) }] })
        : h("div", { style: { padding: "24px" } }, empty("No reminder yet.", "Send them now, or wait for the daily run."))));
}

// ------------------------------------------------ My work: my reminders
export async function remindersPanel(ctx) {
  let r;
  try { r = await api("/api/reminders"); } catch { return null; }
  const open = r.reminders.filter((x) => !x.read_at);
  if (!open.length) return null;
  return h("section", { class: "panel flush", "aria-labelledby": "rem-title" },
    h("div", { class: "panel-head" }, h("div", {}, h("h2", { id: "rem-title" }, `Reminders: ${open.length} due within ${r.days} days`),
      h("p", {}, "Mark a reminder seen once you have it in hand; the work itself stays on your list until it is done."))),
    h("ul", { class: "worklist" }, open.slice(0, 8).map((x) => h("li", {},
      h("div", { class: "what" }, h("div", { class: "meta" }, h("span", { class: "kind" }, x.kind), chip(x.due_on < new Date().toISOString().slice(0, 10) ? "bad" : "warn", `Due ${fmtDate(x.due_on)}`)),
        h("strong", { class: "clamp" }, x.title), x.detail ? h("span", { class: "sub clamp" }, x.detail) : null),
      h("div", { class: "end actions nowrap" },
        h("a", { class: "btn small", href: x.route }, "Open"),
        h("button", { class: "btn small", type: "button", onclick: async (e) => {
          try { await api(`/api/reminders/${x.id}/read`, { method: "POST" }); e.target.closest("li").remove(); } catch (err) { toast(err.message, "bad"); }
        } }, "Seen"))))));
}


// ------------------------------------------------ data health
async function healthTab(ctx) {
  const [checks, release, ledger, real] = await Promise.all([api("/api/system/data-health"), api("/api/system/release-checks"),
    api("/api/ledger/verify").catch(() => null), api("/api/system/real-data").catch(() => ({ imports: [] }))]);
  const bad = checks.filter((c) => c.count);
  const SEV = { high: ["bad", "High"], medium: ["warn", "Medium"], low: ["", "Low"] };
  const t = release.tests;
  const overview = h("section", { class: "panel" },
    h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Health overview"),
      h("p", {}, "Three different kinds of check: the signed ledger and the data are checked live on this server; the automated tests ran before this version was packaged."))),
    h("div", { class: "check-grid" },
      h("div", { class: "audit-step " + (ledger?.ok ? "agree" : "diff") }, h("span", { class: "k" }, "Signed ledger, checked now"),
        h("span", { class: "v" }, ledger ? (ledger.ok ? `${num(ledger.entries ?? ledger.count ?? 0)} entries verify` : "Does not verify") : "Not available to this role")),
      h("div", { class: "audit-step " + (bad.some((c) => c.severity === "high") ? "diff" : "agree") }, h("span", { class: "k" }, "Data checks, run now"),
        h("span", { class: "v" }, `${checks.length - bad.length} of ${checks.length} clear`)),
      t ? h("div", { class: "audit-step " + (t.failed ? "diff" : "agree") }, h("span", { class: "k" }, `Automated tests, version ${release.version}`),
        h("span", { class: "v" }, `${t.passed} passed${t.failed ? `, ${t.failed} failed` : ""}`),
        h("span", { class: "k" }, `${t.files} test files, ${fmtDate(release.ran_at.slice(0, 10))}`))
        : h("div", { class: "audit-step" }, h("span", { class: "k" }, "Automated tests"), h("span", { class: "v" }, "No record with this copy")),
      release.walk ? h("div", { class: "audit-step agree" }, h("span", { class: "k" }, "Browser walk"), h("span", { class: "v" }, release.walk)) : null,
      h("div", { class: "audit-step" + (real.imports.length ? " agree" : "") }, h("span", { class: "k" }, "Institution's own records"),
        h("span", { class: "v" }, real.imports.length ? `Loaded for ${real.imports[0].institution}` : "Not loaded: demonstration records"),
        real.imports.length ? h("span", { class: "k" }, `${fmtDate(real.imports[0].imported_at.slice(0, 10))}, pack ${real.imports[0].sha256.slice(0, 12)}…`) : null)),
    release.note ? h("p", { class: "small muted" }, release.note) : null);
  // Two panes (12.13): what needs fixing on the left, problems first and the clear checks folded into one line; the
  // health overview and the real-data loader on the right.
  const findings = checks.filter((c) => c.count).sort((a, b) => ["high", "medium", "low"].indexOf(a.severity) - ["high", "medium", "low"].indexOf(b.severity));
  const clear = checks.filter((c) => !c.count);
  const dataPanel = h("section", { class: "panel flush" },
    h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Data health"),
      h("p", {}, `${findings.length} of ${checks.length} checks find something. High means a wrong figure or blocked work; medium a gap; low tidiness. Examples show codes only, never personal details.`))),
    findings.length ? h("ul", { class: "worklist" }, findings.map((c) => h("li", {},
      h("div", { class: "what" },
        h("div", { class: "meta" }, chip(SEV[c.severity][0], `${SEV[c.severity][1]}: ${c.count}`)),
        h("strong", {}, c.title),
        h("span", { class: "sub" }, c.examples.length ? `For example: ${c.examples.join("; ")}. ` : "", c.fix)),
      h("div", { class: "end" }, c.route ? h("a", { class: "btn small", href: c.route }, "Fix") : null))))
      : h("div", { class: "empty" }, h("strong", {}, "Every check is clear.")),
    clear.length ? h("details", { class: "clear-checks" }, h("summary", {}, `${clear.length} ${clear.length === 1 ? "check is" : "checks are"} clear`),
      h("ul", {}, clear.map((c) => h("li", {}, c.title)))) : null);
  return h("div", { class: "workstation" },
    h("div", { class: "main" }, dataPanel),
    h("div", { class: "side" }, overview, ctx.user.role === "registrar" ? realDataPanel(ctx, real) : null));
}

// The Registrar loads the institution's real-data pack: checked first, then loaded and sealed in the ledger.
function realDataPanel(ctx, real) {
  const input = h("input", { type: "file", accept: ".json,application/json", "aria-label": "Real-data pack (.json)" });
  const out = h("div", { class: "stack" });
  const send = (commit) => { const fd = new FormData(); fd.append("file", input.files[0]); return api(`/api/system/real-data${commit ? "?commit=1" : ""}`, { method: "POST", form: fd }); };
  const check = async () => {
    if (!input.files[0]) { toast("Choose the pack's .json file first.", "bad"); return; }
    try {
      const p = await send(false);
      out.replaceChildren(h("div", { class: "notice" },
        h("p", {}, h("strong", {}, p.institution), `: ${p.bodies.map((b) => `${b.name} (${b.sittings} sittings)`).join(", ") || "no councils"}. `,
          `Rows for ${p.row_sets.join(", ") || "no metric"}; inputs for ${p.input_sets.join(", ") || "no metric"}${p.library ? "; library facts" : ""}${p.student_committees ? `; ${p.student_committees} student committees` : ""}.`),
        h("p", { class: "small" }, "Loading replaces the demonstration councils. It is refused if officers have already worked on them. Fingerprint ", hashText(p.sha256, p.sha256.slice(0, 16) + "…")),
        h("div", { class: "actions" }, h("button", { class: "btn primary", type: "button", onclick: async () => {
          try { const r = await send(true); toast(r.loaded ? "Loaded. The ledger records the pack's fingerprint." : "This pack was already loaded. Nothing changed."); ctx.reload(); }
          catch (err) { toast(err.message, "bad"); }
        } }, "Load these records"))));
    } catch (err) { out.replaceChildren(h("p", { class: "error-text", role: "alert" }, err.message)); }
  };
  return h("section", { class: "panel stack" },
    h("h2", {}, "The institution's own records"),
    h("p", { class: "muted" }, real.imports.length
      ? `Loaded ${real.imports.length === 1 ? "once" : `${real.imports.length} times`}; latest for ${real.imports[0].institution} on ${fmtDate(real.imports[0].imported_at.slice(0, 10))}. A new or corrected pack can be loaded below.`
      : "This console shows demonstration councils. Load the real-data pack read from the institution's signed documents to replace them."),
    h("div", { class: "row" }, input, h("button", { class: "btn", type: "button", onclick: check }, "Check the pack")),
    out);
}

// ------------------------------------------------ audit cadence & proactive brief
async function pulseTab(ctx, s) {
  const data = await api("/api/system/pulse");
  const sched = data.schedule || {};
  const brief = data.brief || {};
  const hist = data.history || [];
  const counts = brief.counts || {};
  const canEdit = s.can_manage || ["caio", "iqac", "chair", "registrar"].includes(ctx.user.role);

  const cadSel = select("cadence", [["weekly", "Weekly (every 7 days)"], ["fortnightly", "Fortnightly (every 14 days)"],
    ["monthly", "Monthly (every 30 days)"], ["quarterly", "Quarterly (every 90 days)"]], sched.cadence || "weekly");
  const horIn = h("input", { name: "horizon_days", type: "number", min: 7, max: 90, value: String(sched.horizon_days || 21) });
  const chk = (name, label, checked) => h("label", { class: "check" },
    h("input", { type: "checkbox", name, checked: Boolean(checked) }), h("span", {}, label));

  const schedPanel = h("section", { class: "panel stack" },
    h("div", { class: "panel-head" },
      h("div", {}, h("h2", {}, "Periodic self-audit cadence"),
        h("p", {}, "Define how often the console audits warnings, data health, crosswalk parity, and ledger integrity proactively.")),
      h("span", { class: `chip ${sched.is_due_now ? "warn" : "ok"}` }, sched.is_due_now ? "Review due" : `Next: ${fmtDate(sched.next_due_on)}`)),
    canEdit ? h("form", {
      class: "stack",
      onsubmit: async (e) => {
        e.preventDefault();
        const f = e.currentTarget;
        try {
          await api("/api/system/pulse/schedule", {
            method: "PUT",
            body: {
              enabled: f.elements.enabled.checked,
              cadence: cadSel.value,
              horizon_days: Number(horIn.value) || 21,
              include_warnings: f.elements.include_warnings.checked,
              include_health: f.elements.include_health.checked,
              include_crosswalk: f.elements.include_crosswalk.checked,
              include_ledger: f.elements.include_ledger.checked,
              auto_banner: f.elements.auto_banner.checked,
            },
          });
          toast("Audit cadence updated and recorded in ledger.");
          ctx.reload();
        } catch (err) { toast(err.message, "bad"); }
      },
    },
    h("div", { class: "cols" }, field("Audit period", cadSel), field("Advance lookahead (days)", horIn, "Warns before Council/NAAC/DPDP deadlines hit.")),
    h("div", { class: "stack", style: { gap: "6px" } },
      chk("enabled", "Enable scheduled proactive self-audit", sched.enabled !== false),
      chk("auto_banner", "Surface proactive digest on Executive Home", sched.auto_banner !== false),
      chk("include_warnings", "Early warnings & deadline horizon", sched.include_warnings !== false),
      chk("include_health", "Data health & DPDP SLA checks", sched.include_health !== false),
      chk("include_crosswalk", "Cross-portal figure crosswalk parity", sched.include_crosswalk !== false),
      chk("include_ledger", "Hash-chained ledger signature verification", sched.include_ledger !== false)),
    h("div", { class: "actions" },
      h("button", { class: "btn primary", type: "submit" }, "Save cadence"),
      h("button", { class: "btn", type: "button", onclick: async () => {
        try { await api("/api/system/pulse/run", { method: "POST", body: { note: "Manual scheduled checkpoint" } }); toast("Self-audit brief generated."); ctx.reload(); }
        catch (err) { toast(err.message, "bad"); }
      } }, "Run self-audit & save brief"),
      h("button", { class: "btn", type: "button", onclick: () => window.print() }, icon("print", 15), "Print digest")))
      : h("p", { class: "notice" }, `Current cadence: ${sched.cadence} · ${sched.horizon_days}-day horizon.`));

  const tone = brief.overall_state === "clear" ? "ok" : brief.overall_state === "action_needed" ? "bad" : "warn";
  const briefPanel = h("section", { class: "panel stack" },
    h("div", { class: "panel-head" },
      h("div", {}, h("h2", {}, "Current proactive status brief"),
        h("p", {}, `Live status across ${brief.horizon_days || 21}-day planning window.`)),
      h("span", { class: `chip ${tone}` }, brief.state_label || "Watch")),
    h("div", { class: "check-grid" },
      h("div", { class: "audit-step " + (counts.high_warnings ? "diff" : "agree") }, h("span", { class: "k" }, "High warnings"), h("span", { class: "v" }, String(counts.high_warnings ?? 0))),
      h("div", { class: "audit-step " + (counts.health_high ? "diff" : "agree") }, h("span", { class: "k" }, "High health gaps"), h("span", { class: "v" }, String(counts.health_high ?? 0))),
      h("div", { class: "audit-step " + (counts.crosswalk_mismatches ? "diff" : "agree") }, h("span", { class: "k" }, "Crosswalk conflicts"), h("span", { class: "v" }, String(counts.crosswalk_mismatches ?? 0))),
      h("div", { class: "audit-step " + (counts.ledger_ok ? "agree" : "diff") }, h("span", { class: "k" }, "Ledger check"), h("span", { class: "v" }, counts.ledger_ok ? `${num(counts.ledger_entries)} valid` : "Check failed"))),
    (brief.recommendations || []).length ? h("ul", { class: "worklist" }, brief.recommendations.map((r) => h("li", {},
      h("div", { class: "what" },
        h("div", { class: "meta" }, h("span", { class: `chip ${r.priority === "high" ? "bad" : r.priority === "medium" ? "warn" : "ok"}` }, r.source), h("strong", {}, r.title)),
        h("span", { class: "sub" }, r.why)),
      r.route ? h("div", { class: "end" }, h("a", { class: "btn small", href: r.route }, "Open")) : null))) : empty("All checkpoints clear."),
    hist.length ? h("div", { class: "stack" },
      h("h3", {}, "Recorded periodic audit checkpoints"),
      dataTable({ caption: "Audit history", rows: hist, columns: [
        { key: "at", label: "Recorded", render: (r) => fmtTime(r.at) },
        { key: "cadence", label: "Cadence" },
        { key: "state_label", label: "Verdict", render: (r) => chip(r.overall_state === "clear" ? "ok" : r.overall_state === "action_needed" ? "bad" : "warn", r.state_label) },
        { key: "by", label: "Triggered by" },
        { key: "top_action", label: "Priority note", title: true }] })) : null);

  return h("div", { class: "workstation" },
    h("div", { class: "main" }, briefPanel),
    h("div", { class: "side" }, schedPanel));
}

// ------------------------------------------------ pilot measures
async function measuresTab(ctx) {
  const days = Number(ctx.query.days) || 90;
  const m = await api(`/api/system/measures?days=${days}`);
  return h("div", { class: "stack-lg" },
    h("section", { class: "panel flush" },
      h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, `Pilot measures, last ${m.days} days`),
        h("p", {}, "Whether the console is saving effort, counted from its own records since ", fmtDate(m.since), ".")),
        h("div", { class: "actions" }, [30, 90, 365].map((d) => h("a", { class: `btn small${d === days ? " primary" : ""}`, href: ctx.href("system/measures", { days: d }) }, `${d} days`)))),
      dataTable({ caption: "Pilot measures", rows: m.rows, columns: [
        { key: "label", label: "Measure", title: true, render: (r) => titleCell(r.label, r.basis) },
        { key: "value", label: "Now", num: true, render: (r) => r.value === null ? h("span", { class: "muted" }, "No data yet") : `${r.value}${r.unit === "%" ? "%" : r.unit ? ` ${r.unit}` : ""}` },
        { key: "aim", label: "Aim" }] })),
    h("p", { class: "notice" }, m.note));
}
