// The institution's own words for its accreditation context (12.17), read from institution.toml through the public
// profile when the console starts. Screens call these instead of writing a manual, a cycle or a hospital into code,
// so another institution changes one file, not the screens.
let A = {};
let NAME = "the institution";
export function setInstitution(inst) { A = inst?.accreditation || {}; NAME = inst?.name || NAME; }
export const cycle = () => A.last_cycle || "the last cycle";
export const manual = () => A.naac_manual || "University";
export const hospital = () => A.hospital || "teaching hospital";
export const hospitalKind = () => A.hospital_kind || "";
export const nbaScope = () => A.nba_scope || "the engineering and technology programmes";
export const dataOwner = () => A.data_owner || NAME;
export const instName = () => NAME;
