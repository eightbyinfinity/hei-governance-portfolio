// The console's map (12.18). Ten headings follow the work of a university; each opens, on click, to its pages. A page
// is one screen of the console (an area and its section); when a page gathers several sections, they show inside it
// as one row of tabs, and nothing else. One map drives the menu, the tabs, the heading and the breadcrumb, so they
// cannot disagree. A page or a tab may be limited to some posts with `only`.
const P = (label, routes, only) => ({ label, routes: routes.map((r) => (typeof r === "string" ? { route: r } : r)), only });
const R = (route, label, only) => ({ route, label, only });
const SENIOR = (u) => ["caio", "chair", "registrar", "iqac", "auditor"].includes(u.role) || (u.post && u.post.tier <= 3);
const SEES_ALL = (u) => ["caio", "auditor"].includes(u.role);
const CUSTODY = (u) => ["caio", "registrar", "chair", "auditor", "iqac"].includes(u.role);

export const MENU = [
  { code: "home", label: "Home", icon: "home", single: P("Home", [R("", "At a glance"), R("brief", "Leadership brief", SENIOR)]) },
  { code: "desk", label: "My desk", icon: "inbox", pages: [
    P("Inbox", [R("inbox", "Inbox")]),
    P("Tasks", [R("team/waiting", "Waiting for me"), R("team/mine", "Assigned to me"), R("team/assigned", "Assigned by me"),
      R("team/team", "My team"), R("team/all", "All tasks", SEES_ALL)]),
    P("Assign a task", [R("assign", "Assign a task")], (u) => u.role !== "auditor" && (u.role === "caio" || (u.post && u.post.tier < 6))),
    P("Data & checkpoints", [R("intake", "Data & checkpoints")], (u) => u.role !== "auditor" && (u.role === "caio" || (u.post && u.post.tier < 6))),
  ] },
  { code: "governance", label: "Governance", icon: "councils", pages: [
    P("Statutory bodies", [R("councils/bodies", "Bodies"), R("councils/committees", "Committees")]),
    P("Sittings", [R("councils/calendar", "Sittings"), R("councils/agenda", "Agenda proposals")]),
    P("Resolutions and action taken", [R("councils/resolutions", "Resolutions"), R("councils/actions", "Action taken")]),
    P("Statutes and policies", [R("compliance/policies", "Statutes and policies")]),
    P("Monthly report", [R("councils/report", "Monthly report")]),
  ] },
  { code: "academics", label: "Academics", icon: "academics", pages: [
    P("Programmes and courses", [R("academics/programmes", "Programmes"), R("academics/courses", "Courses"), R("academics/outcomes", "Outcomes")]),
    P("NEP 2020", [R("academics/credits", "Credit structure"), R("academics/iks", "Indian Knowledge Systems"), R("students/abc", "Credits and ABC"),
      R("academics/nep", "NEP return"), R("quality/links", "Links to NAAC")]),
    P("Timetable", [R("academics/timetable", "Timetable")]),
    P("Examinations and results", [R("students/examinations", "Examinations"), R("students/grades", "Course grades"), R("students/results", "Results and degrees")]),
  ] },
  { code: "students", label: "Students", icon: "students", pages: [
    P("Admissions", [R("students/admissions", "Admissions"), R("outreach/enquiries", "Enquiries"), R("outreach/campaigns", "Campaigns")]),
    P("Enrolment and records", [R("students/records", "Student records")]),
    P("Placements and alumni", [R("students/placements", "Placements"), R("students/alumni", "Alumni")]),
  ] },
  { code: "research", label: "Faculty and research", icon: "research", pages: [
    P("Faculty", [R("academics/faculties", "Faculties"), R("academics/faculty", "Faculty roster")]),
    P("Research", [R("research/grants", "Grants"), R("research/publications", "Publications"), R("research/patents", "Patents")]),
    P("Incubation and events", [R("research/incubation", "Incubation"), R("outreach/events", "Events")]),
  ] },
  { code: "quality", label: "Quality and accreditation", icon: "quality", pages: [
    P("Readiness", [R("quality/overview", "Readiness"), R("quality/directives", "Directives")]),
    P("NAAC", [R("quality/aqar", "Annual AQAR"), R("quality/naac", "Metrics by criterion"), R("quality/ssr", "SSR and DVV"), R("quality/dossier", "Evidence dossier")]),
    P("NIRF and AISHE", [R("quality/nirf", "NIRF"), R("quality/aishe", "AISHE")]),
    P("NBA and NABH", [R("quality/nba", "NBA"), R("quality/nabh", "NABH")]),
    P("One figure, every return", [R("quality/crosswalk", "One figure, every return")]),
    P("What-if simulator", [R("quality/projection", "What-if simulator")]),
  ] },
  { code: "data", label: "Data custody", icon: "shield", only: CUSTODY, pages: [
    P("Data hub", [R("data/hub", "Data hub")]),
    P("Catalogue and quality", [R("data/catalogue", "Catalogue"), R("data/quality", "Quality by school")]),
    P("Rules and lineage", [R("data/rules", "Anomaly rules"), R("data/lineage", "Lineage")]),
    P("Access, AI and connectors", [R("data/access", "Access and DPDP"), R("data/ai", "AI drafts"), R("data/sync", "Connector runs")]),
  ] },
  { code: "compliance", label: "Compliance", icon: "compliance", pages: [
    P("Statutory calendar", [R("compliance/calendar", "Calendar"), R("compliance/yearplan", "Year plan")]),
    P("Disclosures", [R("compliance/disclosures", "Disclosures")]),
    P("Data protection", [R("compliance/privacy", "Requests and breaches"), R("compliance/consent", "Consent"), R("compliance/retention", "Retention")]),
    P("Grievances", [R("compliance/grievances", "Grievances")]),
  ] },
  { code: "records", label: "Records", icon: "records", pages: [
    P("Signed ledger", [R("records/ledger", "Ledger"), R("records/security", "Security log")]),
    P("Evidence vault", [R("records/evidence", "Evidence")]),
    P("Dispatch", [R("records/dispatch", "Dispatch")]),
  ] },
  { code: "admin", label: "Administration", icon: "settings", pages: [
    P("Organisation", [R("team/organisation", "Organisation")]),
    P("Accounts and access", [R("system/accounts", "Accounts"), R("system/devices", "Devices")]),
    P("Institution settings", [R("system/setup", "Set-up"), R("system/pulse", "Audit cadence")]),
    P("Imports and backups", [R("records/import", "Import"), R("system/backups", "Backups"), R("system/health", "Data health")]),
  ] },
];
// Screens reachable by address but kept off the tabs: reminders and pilot measures sit with the set-up.
const EXTRA = { "system/reminders": "system/setup", "system/measures": "system/setup", "councils/sitting": "councils/calendar", "councils/timetable": "academics/timetable" };

const ok = (x, u) => !x.only || x.only(u);
const pagesOf = (m) => (m.single ? [m.single] : m.pages);

// The page an address belongs to. `area` is the first part of the path, `tab` the section.
export function locate(area, tab, u) {
  const key = area ? (tab ? `${area}/${tab}` : area) : "";
  const want = EXTRA[key] || key;
  for (const m of MENU) for (const p of pagesOf(m)) for (const r of p.routes) if (r.route === want) return { heading: m, page: p, route: r };
  // An area opened without its section: the first page that starts in that area.
  for (const m of MENU) for (const p of pagesOf(m)) for (const r of p.routes) {
    if (r.route.split("/")[0] === area && ok(r, u)) return { heading: m, page: p, route: r, implied: true };
  }
  return null;
}

// What a post may see of the map: headings, their pages and each page's tabs, with what the post may not open taken out.
export function visibleMenu(u, areaAllowed, modAllowed = () => true) {
  const okRoute = (r) => ok(r, u) && areaAllowed(r.route.split("/")[0] || "") && modAllowed(r.route);
  return MENU.map((m) => ({ ...m, pages: pagesOf(m).filter((p) => ok(p, u)).map((p) => ({ ...p, routes: p.routes.filter(okRoute) })).filter((p) => p.routes.length) }))
    .filter((m) => m.pages.length);
}
