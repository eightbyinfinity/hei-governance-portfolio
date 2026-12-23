// Your account: role, what you can change, change password, sign out; officer accounts for the Registrar.
import { currentTheme, setTheme } from "../theme.js";
import { LANGS, coverage, currentLang, setLang } from "../i18n.js";
import { api, dataTable, drawer, field, form, h, pageHead, statusChip, toast } from "../ui.js";
import { signOut, signedIn } from "../app.js";

export async function accountView(ctx) {
  const u = ctx.user;
  const forced = u.must_change;
  const users = u.can_manage && !forced && !u.two_step?.due ? await api("/api/users") : null;
  const writable = u.writable_offices.map((c) => ctx.officeName(c));

  const password = form([
    field("Current password", h("input", { type: "password", name: "current", autocomplete: "current-password", required: true })),
    field("New password", h("input", { type: "password", name: "new", autocomplete: "new-password", required: true, minlength: 12 }),
      "At least 12 characters, with upper-case and lower-case letters and a digit."),
    field("Repeat the new password", h("input", { type: "password", name: "repeat", autocomplete: "new-password", required: true })),
  ], "Save new password", async (fd) => {
    if (fd.get("new") !== fd.get("repeat")) throw new Error("The two new passwords do not match. Type the new password again in both fields.");
    await api("/api/auth/password", { method: "POST", body: { current: fd.get("current"), new: fd.get("new") } });
    toast("Password saved.");
    await signedIn();
  });

  const ts = u.two_step || {};
  return h("div", { class: "page" },
    pageHead(forced ? "Set your own password" : ts.due ? "Set up two-step sign-in" : "Your account",
      forced ? "You signed in with a one-time password. Choose your own before using the console."
        : ts.due ? "Your role signs in with a password and a code from an authenticator app. Set it up below to continue."
        : `Signed in as ${u.login}, ${u.role_label}.`,
      forced ? null : h("button", { class: "btn", type: "button", onclick: signOut }, "Sign out")),
    h("div", { class: "cols" },
      forced ? null : h("section", { class: "panel stack" },
        h("h2", {}, "What you can do"),
        h("dl", { class: "kv" },
          h("dt", {}, "Role"), h("dd", {}, u.role_label),
          h("dt", {}, "You can change records in"), h("dd", {}, writable.length ? writable.join(", ") : "None. Your role reads records and verifies the ledger."),
          h("dt", {}, "Approvals"), h("dd", {}, u.can_approve ? "You can approve work submitted by other officers, never your own." : "Your role does not approve work."),
          h("dt", {}, "Council minutes"), h("dd", {}, u.can_attest ? "You are one of the two officers who attest minutes." : "Attested by the Registrar and the Chair of Council."))),
      u.demo ? h("section", { class: "panel stack" }, h("h2", {}, "Password"),
        h("p", { class: "muted" }, "This is a demonstration session signed in by role, so there is no password to change."))
        : h("section", { class: "panel stack" }, h("h2", {}, forced ? "Choose a password" : "Change password"), password)),
    forced ? null : h("section", { class: "panel stack" }, h("h2", {}, "Appearance"),
      h("p", { class: "muted" }, "Light is the university's default for daytime work; dark suits long evenings at the screen. Printing always uses light. Remembered on this device."),
      h("div", { class: "row", role: "group", "aria-label": "Theme" },
        [["light", "Light (register)"], ["dark", "Dark (executive)"]].map(([t, label]) => h("button", {
          class: `btn${currentTheme() === t ? " primary" : ""}`, type: "button", "aria-pressed": currentTheme() === t ? "true" : "false",
          onclick: () => { setTheme(t); ctx.reload(); } }, label))),
      h("h3", {}, "Language"),
      h("p", { class: "muted" }, "The menu, the top bar, page titles, tabs and page purposes. Records, figures and statutory text stay in the language they were written in. The Gujarati and Hindi wording is a draft awaiting review by native speakers in the university."),
      h("div", { class: "row", role: "group", "aria-label": "Language" },
        LANGS.map((l) => h("button", { class: `btn${currentLang() === l.code ? " primary" : ""}`, type: "button", lang: l.code,
          "aria-pressed": currentLang() === l.code ? "true" : "false", onclick: () => setLang(l.code) },
          l.name, l.code === "en" ? null : h("span", { class: "small muted", style: { marginLeft: "6px" } }, `${coverage(l.code)} phrases`))))),
    forced || u.demo ? null : twoStepPanel(u),
    users ? h("section", { class: "panel flush" },
      h("div", { class: "panel-head" }, h("div", {}, h("h2", {}, "Officer accounts"),
        h("p", {}, "Resetting a password issues a one-time password, signs the officer out and asks them to choose their own."))),
      dataTable({ caption: "Officer accounts", rows: users, columns: [
        { key: "login", label: "User ID", render: (x) => h("code", {}, x.login) },
        { key: "display_name", label: "Role", title: true },
        { key: "must_change", label: "Password", render: (x) => statusChip(x.must_change ? "one-time password" : "set by officer") },
        { key: "act", label: "", render: (x) => x.login === u.login ? null : h("button", { class: "btn small", type: "button", onclick: (e) => { e.stopPropagation(); reset(x); } }, "Reset password") },
      ] })) : null);
}

async function reset(x) {
  try {
    const r = await api(`/api/users/${x.id}/reset`, { method: "POST" });
    drawer(`One-time password for ${r.login}`, h("div", { class: "stack" },
      h("p", {}, "Give this to the officer in person. It is shown only once and must be changed at their next sign-in."),
      h("p", {}, h("code", { style: { fontSize: "20px" } }, r.one_time_password))));
  } catch (err) { toast(err.message, "bad"); }
}


function twoStepPanel(u) {
  const ts = u.two_step || {};
  const host = h("div", { class: "stack" });
  const panel = h("section", { class: "panel stack", style: { marginTop: "24px" } }, h("h2", {}, "Two-step sign-in"), host);
  if (ts.enabled) {
    host.append(h("p", {}, "On. You sign in with your password and the six-digit code from your authenticator app."),
      ts.required ? h("p", { class: "muted" }, "Required for your role. If you lose your phone, the Registrar resets it and you set it up again.")
        : form([
          field("Password", h("input", { type: "password", name: "password", autocomplete: "current-password", required: true })),
          field("Current code", h("input", { name: "code", inputmode: "numeric", autocomplete: "one-time-code", maxlength: 6, required: true })),
        ], "Turn two-step sign-in off", async (fd) => {
          await api("/api/auth/two-step/off", { method: "POST", body: { password: fd.get("password"), code: fd.get("code") } });
          toast("Two-step sign-in is off."); await signedIn();
        }));
    return panel;
  }
  host.append(h("p", {}, "Adds a six-digit code from an authenticator app on your phone (Google Authenticator, Microsoft Authenticator or similar). Someone who learns your password still cannot sign in."),
    h("button", { class: "btn primary", type: "button", onclick: async (e) => {
      e.target.disabled = true;
      try {
        const st = await api("/api/auth/two-step/start", { method: "POST" });
        host.replaceChildren(
          h("p", {}, "1. In the authenticator app, add an account and scan this code."),
          st.qr_svg ? h("img", { src: `data:image/svg+xml;base64,${btoa(st.qr_svg)}`, width: 200, height: 200, alt: "Code to scan with the authenticator app" }) : null,
          h("p", { class: "small muted" }, "Cannot scan? Type this key instead: ", h("code", {}, st.secret)),
          form([field("2. Type the six-digit code the app shows", h("input", { name: "code", inputmode: "numeric", autocomplete: "one-time-code", maxlength: 6, required: true, pattern: "\\d{6}" }))],
            "Turn two-step sign-in on", async (fd) => {
              await api("/api/auth/two-step/confirm", { method: "POST", body: { code: String(fd.get("code")).trim() } });
              toast("Two-step sign-in is on. Next time, sign in with your password and a code."); await signedIn();
            }));
      } catch (err) { toast(err.message, "bad"); e.target.disabled = false; }
    } }, "Set up two-step sign-in"));
  return panel;
}
