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
