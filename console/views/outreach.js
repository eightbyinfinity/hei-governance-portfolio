// Events and outreach: institutional events, outreach campaigns and admission enquiries.
import { bars, h, src } from "../ui.js";
import { strip } from "../kit.js";
import { hub, office, regOf, registerSection, tabOf } from "./shared.js";

const TABS = [
  { id: "events", label: "Events" },
  { id: "campaigns", label: "Campaigns" },
  { id: "enquiries", label: "Enquiries" },
];
const label = (entries) => (entries.some((e) => e.source_kind === "demonstration") ? src("demonstration", "Includes sample records") : src("entered", "Counted from the register"));

export async function outreachView(ctx) {
  const tab = tabOf(ctx, TABS, "events");
  const o = await office(ctx, "OUTREACH");
  const events = regOf(o, "events").entries, camps = regOf(o, "campaigns").entries, enq = regOf(o, "enquiries").entries;
  const today = new Date().toISOString().slice(0, 10);
  const ahead = events.filter((e) => (e.data.event_date || "") >= today && e.status !== "cancelled");
  const stages = ["enquiry", "applied", "admitted"];
  const reached = (s) => enq.filter((e) => stages.indexOf(e.status) >= stages.indexOf(s)).length;
  const body = tab === "enquiries"
    ? registerSection(ctx, o, "enquiries", { sortKey: "received_on",
        overview: enq.length ? h("div", { class: "wb-section" }, h("h3", {}, "From enquiry to admission"),
          bars(stages.map((s) => ({ label: s.charAt(0).toUpperCase() + s.slice(1), value: reached(s) })), { max: enq.length }),
          h("p", { class: "small muted" }, "Each bar counts enquiries that reached at least that stage. ", label(enq))) : null })
    : registerSection(ctx, o, tab, { sortKey: tab === "events" ? "event_date" : "starts_on" });
  const events_ = tab === "events";
  return hub(ctx, {
    area: "outreach", title: "Events and outreach", current: tab, tabs: TABS,
    purpose: events_ ? "Institutional events, from proposal to completion, for the year in the ribbon."
      : "Admission enquiries and outreach campaigns, from first contact to admission.",
    figuresEl: strip(events_ ? [
      { label: "Events coming up", value: String(ahead.length), meta: ahead[0] ? `Next: ${ahead.sort((a, b) => a.data.event_date.localeCompare(b.data.event_date))[0].title}` : "None planned" },
      { label: "Indian Knowledge Systems events", value: String(events.filter((e) => e.data.event_type === "iks").length) },
      { label: "Participants", value: String(events.reduce((n, e) => n + (Number(e.data.participants) || 0), 0)) },
    ] : [
      { label: "Enquiries", value: String(enq.length) },
      { label: "Enquiries that led to admission", value: enq.length ? `${reached("admitted")} of ${enq.length}` : "None" },
      { label: "Campaigns running", value: String(camps.filter((e) => e.status === "running").length) },
    ]),
    body,
  });
}
