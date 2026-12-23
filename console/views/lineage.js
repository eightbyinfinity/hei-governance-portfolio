// Figure lineage (12.14): select a headline figure to see how it is worked out, the value from every source in every
// year, where the same figure is reported in other frameworks, and the ledger entry that sealed it into the record.
import { api, chartBlock, drawer, fmtTime, h, hashText, num, toast } from "../ui.js";

export async function openLineage(code) {
  let l;
  try { l = await api(`/api/lineage/${encodeURIComponent(code)}`); } catch (err) { toast(err.message, "bad"); return; }
  const latest = l.years[l.years.length - 1];
  const fmtV = (v) => (v === null || v === undefined ? "None" : l.unit === "ratio" ? `${Number(v).toFixed(2)} : 1` : num(v));
  const parts = [
    h("div", { class: "calc-result" }, h("span", { class: "calc-value" }, latest ? fmtV(latest.value) : "None"),
      h("span", { class: "muted" }, latest ? `${latest.year}${l.unit && l.unit !== "ratio" && l.unit !== "count" ? `, ${l.unit}` : ""}` : "No value recorded")),
  ];
  if (l.formula) {
    const [a, b] = l.inputs;
    parts.push(h("section", { class: "stack" }, h("h3", {}, "How it is worked out"),
      h("div", { class: "formula" }, `${l.name} = ${a?.name || "?"} ÷ ${b?.name || "?"}`),
      latest && a && b ? h("div", { class: "audit-steps" },
        h("div", { class: "audit-step" }, h("span", { class: "k" }, `${a.name}, ${latest.year}`), h("span", { class: "v" }, num(a.years[latest.year]?.value)), h("span", { class: "sub" }, a.years[latest.year]?.source || "")),
        h("div", { class: "audit-step" }, h("span", { class: "k" }, `${b.name}, ${latest.year}`), h("span", { class: "v" }, num(b.years[latest.year]?.value)), h("span", { class: "sub" }, b.years[latest.year]?.source || "")),
        h("div", { class: "audit-step agree" }, h("span", { class: "k" }, "Result"), h("span", { class: "v" }, fmtV(latest.value)), h("span", { class: "sub" }, "Computed by the console"))) : null));
  }
  if (l.years.length > 1) {
    parts.push(chartBlock({ title: `${l.name}, by year`, unit: l.unit === "ratio" ? "Students per teacher" : l.unit, caption: false, width: 560, height: 200,
      series: [{ name: l.name, points: l.years.map((y) => ({ period: y.year, value: y.value })) }], source: l.formula ? "computed from the two sourced figures" : "the sources listed below" }));
  }
  parts.push(h("section", { class: "stack" }, h("h3", {}, "Every source, every year"),
    h("div", { class: "table-wrap" }, h("table", {},
      h("thead", {}, h("tr", {}, h("th", {}, "Year"), h("th", { class: "num" }, "Value"), h("th", {}, "Source"))),
      h("tbody", {}, l.years.flatMap((y) => y.entries.map((e, i) => h("tr", {},
        h("td", {}, i ? "" : y.year),
        h("td", { class: "num" }, fmtV(e.value)),
        h("td", { class: "wrap" }, e.url ? h("a", { href: e.url, target: "_blank", rel: "noopener" }, e.title || e.source_id) : (e.title || e.source_id),
          h("span", { class: "sub" }, [e.section, e.in_use ? (y.resolved ? `In use: settled by ${y.resolved.by}. ${y.resolved.note}` : "In use") : "Also reported",
            y.mismatch && i ? "Differs from the value in use" : null].filter(Boolean).join(". ")))))))))));
  if (l.uses.length) {
    parts.push(h("section", { class: "stack" }, h("h3", {}, "Reported in"),
      h("ul", { class: "plain" }, l.uses.map((u) => h("li", {}, h("span", { class: "chip seal" }, u.framework), " ", h("strong", { style: { fontWeight: 500 } }, u.field),
        h("span", { class: "sub" }, [u.ref, u.note, u.via ? `Through ${u.via.replace(/_/g, " ")}` : null].filter(Boolean).join(". ")))))));
  }
  if (l.seal) {
    parts.push(h("section", { class: "stack" }, h("h3", {}, "Sealed in the ledger"),
      h("p", { class: "small muted" }, `Entry #${l.seal.seq}, ${l.seal.action}, by ${l.seal.actor}, ${fmtTime(l.seal.at)}. ${l.seal.note || ""}`),
      hashText(l.seal.entry_hash), h("a", { class: "btn small", href: "#/records/ledger" }, "Verify the ledger in your browser")));
  }
  drawer(l.name, h("div", { class: "stack-lg" }, parts), { subtitle: `Kept by ${l.office_name || l.office}. Select a source to open it.`, wide: true });
}
