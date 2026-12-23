// Sign-in (12.14): the gateway. Left, the institution: its seal, what the console holds and the state of the signed
// ledger (its length and last entry, which anyone may see; verifying it needs a signed-in officer). Right, the
// sign-in card: user ID and password, and in demonstration mode on this computer, a role or any post in the
// organisation, so each level of the reporting line can be tried.
import { t } from "../i18n.js";
import { api, field, fmtTime, form, h, icon, s } from "../ui.js";

// An original seal for the console: two rings, twenty-four marks for the hours of the record, and an open register.
function crest() {
  const ticks = Array.from({ length: 24 }, (_, i) => {
    const a = (i * Math.PI) / 12, r1 = 40, r2 = i % 2 ? 43 : 45;
    return s("line", { x1: 50 + r1 * Math.cos(a), y1: 50 + r1 * Math.sin(a), x2: 50 + r2 * Math.cos(a), y2: 50 + r2 * Math.sin(a), stroke: "currentColor", "stroke-width": 1.4, "stroke-linecap": "round" });
  });
  return s("svg", { viewBox: "0 0 100 100", class: "crest", role: "img", "aria-label": "Seal of the console" },
    s("defs", {}, s("linearGradient", { id: "crest-line", x1: "0", y1: "0", x2: "1", y2: "1" },
      s("stop", { offset: "0", "stop-color": "#F1F5F9" }), s("stop", { offset: "0.5", "stop-color": "#94A3B8" }), s("stop", { offset: "1", "stop-color": "#E2E8F0" }))),
    s("circle", { cx: 50, cy: 50, r: 48, fill: "none", stroke: "url(#crest-line)", "stroke-width": 2 }),
    s("circle", { cx: 50, cy: 50, r: 37, fill: "none", stroke: "currentColor", "stroke-width": 1.2, "stroke-opacity": 0.7 }),
    ...ticks,
    s("path", { d: "M30 60 L50 54 L70 60 L70 38 L50 32 L30 38 Z", fill: "none", stroke: "currentColor", "stroke-width": 1.8, "stroke-linejoin": "round" }),
    s("path", { d: "M50 32 L50 54", stroke: "currentColor", "stroke-width": 1.8 }),
    s("path", { d: "M36 42 L45 39.5 M36 47 L45 44.5 M55 39.5 L64 42 M55 44.5 L64 47", stroke: "currentColor", "stroke-width": 1.2, "stroke-linecap": "round", "stroke-opacity": 0.8 }),
    s("path", { d: "M44 67 L50 71 L56 67", fill: "none", stroke: "currentColor", "stroke-width": 1.6, "stroke-linecap": "round", "stroke-linejoin": "round" }));
}

export function signinView({ profile, onSignedIn }) {
  const inst = profile.institution;
  const students = profile.metrics.find((m) => m.code === "students");
  const src0 = students?.source;
  const alertBox = h("p", { class: "error-text", role: "alert", hidden: true });

  const codeInput = h("input", { name: "code", inputmode: "numeric", autocomplete: "one-time-code", pattern: "\\d{6}", maxlength: 6, placeholder: "6 digits" });
  const codeField = field("Code from your authenticator app", codeInput, "The six-digit code changes every 30 seconds.");
  codeField.hidden = true;
  const signIn = form([
    field("User ID", h("input", { name: "login", autocomplete: "username", required: true, autocapitalize: "none", spellcheck: "false" })),
    field("Password", h("input", { name: "password", type: "password", autocomplete: "current-password", required: true })),
    codeField,
  ], "Sign in", async (fd) => {
    const body = { login: String(fd.get("login")).trim(), password: fd.get("password") };
    if (!codeField.hidden && fd.get("code")) body.code = String(fd.get("code")).trim();
    try { await api("/api/auth/login", { method: "POST", body }); }
    catch (err) {
      if (err.data?.two_step) { codeField.hidden = false; codeInput.required = true; codeInput.value = ""; setTimeout(() => codeInput.focus(), 0); }
      throw err;
    }
    await onSignedIn();
  });

  const demoSignIn = async (btn, body) => {
    btn.disabled = true;
    try { await api("/api/demo/sign-in", { method: "POST", body }); await onSignedIn(); }
    catch (err) { btn.disabled = false; alertBox.textContent = err.message; alertBox.hidden = false; }
  };
  const posts = profile.demo_posts || [];
  const postSel = h("select", { "aria-label": "Post to sign in as" },
    groupPosts(posts).map(([label, list]) => h("optgroup", { label }, list.map((p) => h("option", { value: p.login }, p.short)))));
  const postBtn = h("button", { class: "btn", type: "button", onclick: () => demoSignIn(postBtn, { login: postSel.value }) }, "Sign in as this post");
  const roleGrid = h("div", { class: "role-grid" }, profile.demo_roles.map((r) => {
    const b = h("button", { class: "btn", type: "button", onclick: () => demoSignIn(b, { role: r.role }) }, r.label);
    return b;
  }));
  postSel.id = "demo-post"; postSel.name = "post";
  const led = profile.ledger;

  // 12.17: one calm card. The officer's sign-in is the card; the demonstration sandbox is a quiet link beneath it
  // that turns the card over, and the note on where the sample figures come from lives inside the sandbox only.
  const credPane = h("div", { class: "stack", id: "pane-cred" },
    h("div", { class: "stack", style: { gap: "4px" } }, h("h2", { id: "signin-title" }, t("Sign in")),
      h("p", { class: "small muted" }, "With the user ID and password the Registrar issued you.")),
    signIn);
  const demoPane = profile.demo_available ? h("div", { class: "stack", id: "pane-demo", hidden: true },
    h("div", { class: "stack", style: { gap: "4px" } }, h("h2", {}, "Demonstration sandbox"),
      h("p", { class: "small muted" }, "Sample council records on this computer only. Enter as a role, or as any post to see its own work and its team.")),
    roleGrid,
    posts.length ? h("div", { class: "row", style: { flexWrap: "nowrap" } }, h("div", { class: "grow" }, postSel), postBtn) : null,
    alertBox,
    h("p", { class: "small muted source-note" }, inst.demonstration_notice, " ",
      src0?.url ? h("a", { href: src0.url, target: "_blank", rel: "noopener noreferrer" }, "Read the published report") : null)) : null;
  const flip = (toDemo) => { credPane.hidden = toDemo; demoPane.hidden = !toDemo; switchLink.textContent = toDemo ? "Back to officer sign-in" : "Explore the demonstration sandbox";
    (toDemo ? demoPane.querySelector("button") : credPane.querySelector("input"))?.focus(); };
  const switchLink = demoPane ? h("button", { class: "btn link small", type: "button", onclick: () => flip(credPane.hidden === false) }, "Explore the demonstration sandbox") : null;

  return h("div", { class: "signin gateway" },
    h("div", { class: "gate-inner" },
      h("section", { class: "gate-about", "aria-labelledby": "about-title" },
        crest(),
        h("div", { class: "stack", style: { gap: "4px" } }, h("span", { class: "inst-name" }, inst.name), h("h1", { id: "about-title" }, inst.product)),
        h("p", { class: "lead" }, "Every resolution, figure and signature on one sealed record, traced to its source."),
        h("ul", { class: "gate-points" },
          point("councils", "Councils to gazette", "Minutes stand only when the Registrar and the Chair both sign."),
          point("team", "Work that climbs the line", "Each supervisor verifies in turn; the assigner closes it."),
          point("ledger", "A record that cannot be quietly changed", "Every change is signed and chained to the one before.")),
        led ? h("span", { class: "gate-status" }, h("span", { class: "dot", "aria-hidden": "true" }),
          `Signed ledger: ${led.entries.toLocaleString("en-IN")} entries${led.last ? `, last ${fmtTime(led.last)}` : ""}`) : null),
      h("section", { class: "gate-card-wrap", "aria-labelledby": "signin-title" },
        h("div", { class: "gate-card" }, credPane, demoPane),
        h("div", { class: "gate-foot" }, switchLink,
          h("span", { class: "small muted row", style: { gap: "6px" } }, icon("shield", 16), `Console ${profile.version || ""}, on the university's own computer`)))));
}

function groupPosts(posts) {
  const groups = [["Apex", (p) => p.tier <= 2], ["Central officers and staff", (p) => p.tier === 3 || (p.tier === 6 && !p.unit?.match(/^(DEN|DES|TEC|LAW|MGT|LIB|RESEARCH)$/))],
    ["Deans", (p) => p.tier === 4], ["Academic Administrators", (p) => p.tier === 5], ["Coordinators", (p) => p.tier === 6 && /^(DEN|DES|TEC|LAW|MGT|LIB|RESEARCH)$/.test(p.unit || "")]];
  return groups.map(([label, test]) => [label, posts.filter(test)]).filter(([, list]) => list.length);
}

function point(iconName, title, text) {
  return h("li", {}, icon(iconName, 22), h("div", {}, h("strong", {}, title), h("span", {}, text)));
}
