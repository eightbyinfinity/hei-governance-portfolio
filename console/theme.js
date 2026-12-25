// Theme: Register (light) by default since 12.13; Executive (dark) on request. Remembered on this device only.
export function currentTheme() { return document.documentElement.dataset.theme === "dark" ? "dark" : "light"; }
export function storedTheme() { try { return localStorage.getItem("bu-theme"); } catch { return null; } }
export function applyTheme(t) {
  if (t === "dark") document.documentElement.dataset.theme = "dark"; else delete document.documentElement.dataset.theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "dark" ? "#0B1120" : "#F1F3F5");
  document.querySelectorAll(".theme-switch").forEach((b) => b.dispatchEvent(new CustomEvent("themechange")));
}
export function setTheme(t) {
  applyTheme(t);
  try { localStorage.setItem("bu-theme", t); } catch { /* private window: the choice lasts this visit */ }
}

// 15.2: High-Contrast AAA mode, Statutory Audit density, and Reduced-Motion kill-switch.
export function currentContrast() { return document.documentElement.dataset.contrast === "hc" ? "hc" : "normal"; }
export function storedContrast() { try { return localStorage.getItem("bu-contrast"); } catch { return null; } }
export function applyContrast(c) {
  if (c === "hc") document.documentElement.dataset.contrast = "hc"; else delete document.documentElement.dataset.contrast;
}
export function setContrast(c) {
  applyContrast(c);
  try { localStorage.setItem("bu-contrast", c); } catch { /* private */ }
}

export function currentDensity() { return document.documentElement.dataset.density === "audit" ? "audit" : "briefing"; }
export function storedDensity() { try { return localStorage.getItem("bu-density"); } catch { return null; } }
export function applyDensity(d) {
  if (d === "audit") document.documentElement.dataset.density = "audit"; else delete document.documentElement.dataset.density;
}
export function setDensity(d) {
  applyDensity(d);
  try { localStorage.setItem("bu-density", d); } catch { /* private */ }
}

export function currentMotion() { return document.documentElement.dataset.reducedMotion === "true" ? "reduced" : "full"; }
export function storedMotion() { try { return localStorage.getItem("bu-motion"); } catch { return null; } }
export function applyMotion(m) {
  if (m === "reduced") document.documentElement.dataset.reducedMotion = "true"; else delete document.documentElement.dataset.reducedMotion;
}
export function setMotion(m) {
  applyMotion(m);
  try { localStorage.setItem("bu-motion", m); } catch { /* private */ }
}

export function motionReduced() {
  return document.documentElement.dataset.reducedMotion === "true" || matchMedia("(prefers-reduced-motion: reduce)").matches;
}
