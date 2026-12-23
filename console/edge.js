// Scroll edges (12.15). A row of tabs or a wide table that overflows sideways fades on the side that has more, and a
// tab row gets small buttons to nudge it along; a cockpit panel with more below shows a soft shadow at its foot.
// Attached once per element, kept current on scroll and resize. Pure presentation: nothing here changes data.
import { icon } from "./ui.js";

function horizontal(el) {
  if (el.dataset.edge) return;
  el.dataset.edge = "h";
  const isTabs = el.classList.contains("tabs");
  let wrap = null, left = null, right = null;
  if (isTabs) {
    wrap = document.createElement("div");
    wrap.className = "edge-wrap";
    el.parentNode.insertBefore(wrap, el);
    wrap.append(el);
    const mk = (side) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = `nudge ${side}`; b.tabIndex = -1; b.setAttribute("aria-hidden", "true");
      b.append(icon("chevron", 16));
      if (side === "left") b.firstChild.style.transform = "rotate(180deg)";
      b.addEventListener("click", () => el.scrollBy({ left: (side === "left" ? -1 : 1) * el.clientWidth * 0.6, behavior: "smooth" }));
      wrap.append(b);
      return b;
    };
    left = mk("left"); right = mk("right");
  }
  const update = () => {
    const more = el.scrollWidth > el.clientWidth + 1;
    const l = more && el.scrollLeft > 2, r = more && el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    el.classList.toggle("can-left", l); el.classList.toggle("can-right", r);
    if (wrap) { wrap.classList.toggle("show-left", l); wrap.classList.toggle("show-right", r); }
  };
  el.addEventListener("scroll", update, { passive: true });
  new ResizeObserver(update).observe(el);
  update();
}

function vertical(el) {
  if (el.dataset.edge) return;
  el.dataset.edge = "v";
  const panel = el.closest(".cockpit-panel");
  const update = () => panel?.classList.toggle("more-below", el.scrollTop + el.clientHeight < el.scrollHeight - 4);
  el.addEventListener("scroll", update, { passive: true });
  new ResizeObserver(update).observe(el);
  update();
}

export function watchEdges(root = document.body) {
  const scan = () => {
    root.querySelectorAll(".tabs, .table-wrap").forEach(horizontal);
    root.querySelectorAll(".cockpit-body").forEach(vertical);
  };
  let pending = false;
  new MutationObserver(() => { if (!pending) { pending = true; requestAnimationFrame(() => { pending = false; scan(); }); } })
    .observe(root, { childList: true, subtree: true });
  scan();
}
