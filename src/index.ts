import type { Ccr } from "./model";
import { render } from "./render";

export * from "./model";
export { render };

export interface Selection {
  kind: "device" | "net";
  /** Key in the dump's `devices` / `nets` table. */
  id: string;
  /** Full hierarchical name. */
  path: string;
}

export interface CcrViewer {
  update(data: Ccr): void;
  destroy(): void;
}

/**
 * Draws `data` into `el` and makes `el` scrollable. Ctrl/Cmd + wheel zooms, hovering a net
 * highlights every pin on it, clicking a device or net calls `onSelect`.
 */
export function createCcrViewer(
  el: HTMLElement,
  data: Ccr,
  opts: { onSelect?: (selection: Selection) => void } = {},
): CcrViewer {
  const listeners = new AbortController();
  const { signal } = listeners;
  let zoom = 1;
  let w = 0;
  let h = 0;

  const applyZoom = () => {
    const svg = el.querySelector("svg");
    svg?.setAttribute("width", String(w * zoom));
    svg?.setAttribute("height", String(h * zoom));
  };

  const update = (next: Ccr) => {
    data = next;
    try {
      const drawn = render(data);
      const resized = drawn.w !== w;
      ({ w, h } = drawn);
      el.innerHTML = drawn.svg;
      applyZoom();
      // A wide schematic opens on the output trunk; a redraw of the same width keeps its scroll.
      if (resized) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
    } catch (e) {
      el.textContent = e instanceof Error ? e.message : String(e);
    }
  };

  const highlight = (net: string | null | undefined) => {
    for (const n of el.querySelectorAll(".hl")) n.classList.remove("hl");
    if (net == null) return;
    for (const n of el.querySelectorAll(`[data-net="${CSS.escape(net)}"]`)) n.classList.add("hl");
  };

  const overflow = el.style.overflow;
  el.style.overflow = "auto";

  el.addEventListener(
    "mouseover",
    e => highlight((e.target as Element).closest("[data-net]")?.getAttribute("data-net")),
    { signal },
  );
  el.addEventListener("mouseleave", () => highlight(null), { signal });

  el.addEventListener(
    "click",
    e => {
      const hit = (e.target as Element).closest("[data-net],[data-dev]");
      const net = hit?.getAttribute("data-net");
      const dev = hit?.getAttribute("data-dev");
      if (net != null) opts.onSelect?.({ kind: "net", id: net, path: data.nets[net].path });
      else if (dev != null) opts.onSelect?.({ kind: "device", id: dev, path: data.devices[dev].path });
    },
    { signal },
  );

  el.addEventListener(
    "wheel",
    e => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoom = Math.min(4, Math.max(0.2, zoom * Math.exp(-e.deltaY * 0.005)));
      applyZoom();
    },
    { signal, passive: false },
  );

  update(data);
  return {
    update,
    destroy() {
      listeners.abort();
      el.replaceChildren();
      el.style.overflow = overflow;
    },
  };
}
