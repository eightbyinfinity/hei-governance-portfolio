// Research: grants, publications, patents and incubated ventures. Every figure is counted from the
// registers, which start empty and fill only with records that carry their proof.
import { api, h, num } from "../ui.js";
import { strip } from "../kit.js";
import { hub, office, regOf, registerSection, tabOf } from "./shared.js";

const TABS = [
  { id: "grants", label: "Grants" },
  { id: "publications", label: "Publications" },
  { id: "patents", label: "Patents" },
  { id: "incubation", label: "Incubation" },
];

export async function researchView(ctx) {
  const tab = tabOf(ctx, TABS, "grants");
  const r = await office(ctx, "RESEARCH");
  const grants = regOf(r, "grants").entries, pubs = regOf(r, "publications").entries, pats = regOf(r, "patents").entries, inc = regOf(r, "incubation").entries;
  // 14.1: research counted twice, or counted without its proof, is named here before NAAC's validation finds it.
  const checks = await api(`/api/research/checks?${new URLSearchParams({ year: ctx.lens.year || "", ...(ctx.scope ? { school: ctx.scope } : {}) })}`).catch(() => ({ rules: [] }));
  const flags = checks.rules.filter((x) => x.count);
  const sanctioned = grants.filter((e) => ["sanctioned", "ongoing", "completed"].includes(e.status)).reduce((n, e) => n + (Number(e.data.amount_lakh) || 0), 0);
  return hub(ctx, {
    area: "research", title: "Research", current: tab,
    purpose: "Grants, publications, patents and ventures, each entered with its proof, for the year in the ribbon.",
    tabs: TABS.map((t) => ({ ...t, n: { grants: grants.length, publications: pubs.length, patents: pats.length, incubation: inc.length }[t.id] })),
    figuresEl: strip([
      { label: "Grants sanctioned", value: `₹${num(Math.round(sanctioned * 100) / 100)} lakh`, meta: `${grants.length} grants`, href: ctx.href("research/grants") },
      { label: "Publications with a DOI", value: String(pubs.filter((e) => e.data.doi).length), meta: `${pubs.length} entered`, href: ctx.href("research/publications") },
      { label: "Patents granted of filed", value: `${pats.filter((e) => e.status === "granted").length} of ${pats.length}`, href: ctx.href("research/patents") },
      { label: "Ventures in incubation", value: String(inc.filter((e) => e.status === "incubated").length), meta: `${inc.length} entered`, href: ctx.href("research/incubation") },
    ]),
    body: h("div", { class: "stack" },
      flags.length ? h("div", { class: "notice warn", role: "status" }, flags.map((x) => h("p", {}, `${x.title}: ${x.count}. ${x.explain} `,
        x.items.slice(0, 3).map((i) => `"${i.title}"${i.with ? ` and "${i.with}" (${i.by})` : ""}`).join("; ")))) : null,
      registerSection(ctx, r, tab === "grants" ? "grants" : tab === "publications" ? "publications" : tab === "patents" ? "patents" : "incubation",
      { sortKey: { grants: null, publications: null, patents: "filed_on", incubation: "admitted_on" }[tab] || undefined })),
  });
}
