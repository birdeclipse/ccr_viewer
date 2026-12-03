import { MAX_DEVICES, isOff, type Ccr, type Tree } from "./model";

const CHAR = 7.3; // advance of one 12px monospace glyph; labels are sized from their length
// Geometry, px. All even so centred boxes land on whole pixels.
const DEV_H = 60; // device cell height; the symbol spans +-30 around its centre
const GAP = 20; // between series elements, holds the internal net label
const PAD = 16; // parallel group: trunk stub above and below the rails
const HGAP = 16; // between parallel branches
const DRIVER_GAP = 40;
const TERM = 34; // room for a supply symbol and its label
const MARGIN = 12;

const STYLE = `
.ccr{--lit:var(--vscode-charts-green,#2f9e44);--hl:var(--vscode-charts-orange,#e8590c);
color:var(--vscode-editor-foreground,CanvasText);
font:12px var(--vscode-editor-font-family,ui-monospace,Menlo,Consolas,monospace);
fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
.ccr text{fill:currentColor;stroke:none}
.ccr rect{fill:transparent;stroke:none}
.ccr .dot{stroke-width:3.5}
.ccr .net{opacity:.7}
.ccr .lit{stroke:var(--lit)}
.ccr .off{opacity:.35}
.ccr .hl{stroke:var(--hl)}
.ccr .hl text,.ccr text.hl{fill:var(--hl)}
.ccr [data-net],.ccr [data-dev]{cursor:pointer}`;

/** A laid-out subtree in local coordinates: its two ends are (tx, 0) and (tx, h). */
interface Box {
  w: number;
  h: number;
  tx: number;
  svg: string;
  /** Net on the supply side of the subtree. */
  out: string;
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const textWidth = (s: string) => Math.ceil(s.length * CHAR);
const fail = (message: string): never => {
  throw new Error(message);
};

/** Draws a dump as a standalone SVG string. Throws an Error with a displayable message. */
export function render(ccr: Ccr): { svg: string; w: number; h: number } {
  if (!ccr.drivers.length) fail("no drivers");

  const net = (id: string) => ccr.nets[id] ?? fail(`unknown net "${id}"`);
  const dev = (id: string) => ccr.devices[id] ?? fail(`unknown device "${id}"`);

  const short = (id: string) => (net(id).logic ? `${id}=${net(id).logic}` : id);
  const long = (id: string) => {
    const v = net(id).v;
    return short(id) + (typeof v === "number" ? ` ${v.toFixed(2)}V` : "");
  };
  const netAttr = (id: string) => ` data-net="${esc(id)}"`;
  const netTitle = (id: string) => `<title>${esc(`${net(id).path}  ${long(id)}`)}</title>`;

  // The dump is untrusted JSON: check every tree node once, so the code below can assume the shape.
  // A device repeated in the trees counts once per drawn symbol.
  let symbols = 0;
  const check = (t: Tree): void => {
    if (typeof t === "string") {
      dev(t);
      if (++symbols > MAX_DEVICES) fail(`big ccr cannot display (more than ${MAX_DEVICES} devices)`);
      return;
    }
    const list = typeof t === "object" && t !== null ? ("s" in t ? t.s : t.p) : undefined;
    if (!Array.isArray(list) || !list.length) return fail(`bad tree node ${JSON.stringify(t)}`);
    list.forEach(check);
  };
  for (const driver of ccr.drivers) check(driver.tree);

  const off = (id: string) => isOff(dev(id), net(dev(id).g).logic);
  const conducts = (t: Tree): boolean =>
    typeof t === "string" ? !off(t) : "s" in t ? t.s.every(conducts) : t.p.some(conducts);

  const cls = (lit: boolean, extra = "") => {
    const c = [extra, lit ? "lit" : ""].filter(Boolean).join(" ");
    return c ? ` class="${c}"` : "";
  };
  const wire = (d: string, id: string, lit: boolean) => `<path${cls(lit)}${netAttr(id)} d="${d}"/>`;
  const dot = (x: number, y: number, id: string, lit: boolean) =>
    `<circle${cls(lit, "dot")}${netAttr(id)} cx="${x}" cy="${y}" r="1"/>`;
  const at = (x: number, y: number, svg: string) => `<g transform="translate(${x},${y})">${svg}</g>`;

  // `from` is the net on the driven-net side. `up` flips the drawing so the supply is on top.
  // `lit` marks the subtree as part of a conducting path.
  function build(t: Tree, from: string, up: boolean, lit: boolean): Box {
    if (typeof t === "string") return device(t, from, up, lit);
    return "s" in t ? series(t.s, from, up, lit) : parallel(t.p, from, up, lit);
  }

  function device(id: string, from: string, up: boolean, lit: boolean): Box {
    const d = dev(id);
    const out = d.d === from ? d.s : d.s === from ? d.d : fail(`device "${id}" is not connected to net "${from}"`);
    const [top, bottom] = up ? [out, from] : [from, out];
    const gate = short(d.g);
    const pmos = d.type === "pmos";
    const tx = 44 + textWidth(gate);
    const title = [d.path, d.type, ...(["d", "g", "s"] as const).map(k => `${k}: ${net(d[k]).path}  ${long(d[k])}`)].join("\n");
    // Diode-connected: wire the gate to whichever of its own terminals it shares a net with.
    const hook = d.g === top ? "M-30,0V-22H0" : d.g === bottom ? "M-30,0V22H0" : "";
    const svg =
      `<g${cls(lit && !off(id), off(id) ? "dev off" : "dev")} data-dev="${esc(id)}" transform="translate(${tx},${DEV_H / 2})">` +
      `<title>${esc(title)}</title><rect x="-38" y="-14" width="40" height="28"/>` +
      wire("M0,-30V-12H-10", top, false) +
      `<path d="M-10,-12V12"/>` +
      wire("M-10,12H0V30", bottom, false) +
      `<g${netAttr(d.g)}>${netTitle(d.g)}<path d="M-16,-10V10M${pmos ? -24 : -16},0H-36${hook}"/>` +
      (pmos ? `<circle cx="-20" r="4"/>` : "") +
      `<text x="-40" y="4" text-anchor="end">${esc(gate)}</text></g>` +
      `<text x="8" y="4">${esc(id)}</text></g>`;
    return { w: tx + 10 + textWidth(id), h: DEV_H, tx, svg, out };
  }

  function series(list: Tree[], from: string, up: boolean, lit: boolean): Box {
    let n = from;
    const kids = list.map(c => {
      const box = build(c, n, up, lit);
      n = box.out;
      return box;
    });
    if (up) kids.reverse();
    const tx = Math.max(...kids.map(k => k.tx));
    let right = Math.max(...kids.map(k => k.w - k.tx));
    let y = 0;
    let svg = "";
    kids.forEach((k, i) => {
      if (i) {
        const between = up ? k.out : kids[i - 1].out;
        const label = long(between);
        right = Math.max(right, 10 + textWidth(label));
        svg +=
          wire(`M${tx},${y}v${GAP}`, between, lit) +
          `<text class="net"${netAttr(between)} x="${tx + 8}" y="${y + GAP / 2 + 4}">${netTitle(between)}${esc(label)}</text>`;
        y += GAP;
      }
      svg += at(tx - k.tx, y, k.svg);
      y += k.h;
    });
    return { w: tx + right, h: y, tx, svg, out: n };
  }

  function parallel(list: Tree[], from: string, up: boolean, lit: boolean): Box {
    const live = list.map(c => lit && conducts(c));
    const kids = list.map((c, i) => build(c, from, up, live[i]));
    const out = kids[0].out;
    for (const k of kids)
      if (k.out !== out) fail(`parallel branches end on different nets ("${out}" and "${k.out}")`);
    const [top, bottom] = up ? [out, from] : [from, out];
    const tallest = Math.max(...kids.map(k => k.h));
    const h = tallest + 2 * PAD;
    const trunks: number[] = [];
    let x = 0;
    let svg = "";
    kids.forEach((k, i) => {
      const trunk = x + k.tx;
      const y = PAD + (tallest - k.h) / 2;
      svg += at(x, y, k.svg);
      if (k.h < tallest)
        svg += wire(`M${trunk},${PAD}V${y}`, top, live[i]) + wire(`M${trunk},${y + k.h}V${h - PAD}`, bottom, live[i]);
      trunks.push(trunk);
      x += k.w + HGAP;
    });
    const first = trunks[0];
    const last = trunks[trunks.length - 1];
    const tx = Math.round((first + last) / 2);
    svg += wire(`M${first},${PAD}H${last}M${tx},${PAD}V0`, top, lit) + dot(tx, PAD, top, lit);
    svg += wire(`M${first},${h - PAD}H${last}M${tx},${h - PAD}V${h}`, bottom, lit) + dot(tx, h - PAD, bottom, lit);
    return { w: x - HGAP, h, tx, svg, out };
  }

  net(ccr.net);
  // Pull-up drivers sit above the output bar, pull-down drivers below, each row left to right.
  const rows = [true, false].map(up => {
    let x = 0;
    const items = ccr.drivers
      .filter(d => (d.pull === "up") === up)
      .map(d => {
        const lit = conducts(d.tree);
        const box = build(d.tree, ccr.net, up, lit);
        const label = long(box.out);
        const item = { box, lit, label, trunk: x + box.tx };
        x += Math.max(box.w, box.tx + 22 + textWidth(label)) + DRIVER_GAP;
        return item;
      });
    const trunks = items.map(i => i.trunk);
    return {
      up,
      items,
      w: Math.max(0, x - DRIVER_GAP),
      h: Math.max(0, ...items.map(i => i.box.h)),
      anchor: items.length ? (trunks[0] + trunks[trunks.length - 1]) / 2 : 0,
    };
  });

  const anchor = Math.max(...rows.map(r => r.anchor));
  const yOut = MARGIN + (rows[0].items.length ? TERM + rows[0].h : 0);
  const xs: number[] = [];
  let right = 0;
  let svg = "";
  for (const row of rows) {
    const x0 = MARGIN + Math.round(anchor - row.anchor);
    right = Math.max(right, x0 + row.w);
    for (const { box, lit, label, trunk } of row.items) {
      const x = x0 + trunk;
      const y = row.up ? yOut - box.h : yOut + box.h; // supply end of the box
      svg +=
        at(x - box.tx, row.up ? y : yOut, box.svg) +
        `<g${cls(lit)}${netAttr(box.out)}>${netTitle(box.out)}` +
        (row.up
          ? `<path d="M${x},${y}v-12m-14,0h28"/><text x="${x + 20}" y="${y - 8}">${esc(label)}</text>`
          : `<path d="M${x},${y}v12m-14,0h28m-23,5h18m-13,5h8"/><text x="${x + 20}" y="${y + 18}">${esc(label)}</text>`) +
        `</g>`;
      xs.push(x);
    }
  }

  const xEnd = Math.max(...xs);
  const outLabel = long(ccr.net);
  svg +=
    `<g${cls(ccr.drivers.some(d => conducts(d.tree)))}${netAttr(ccr.net)}>${netTitle(ccr.net)}` +
    `<path d="M${Math.min(...xs)},${yOut}H${xEnd + 24}"/>` +
    (xs.length > 1 ? xs.map(x => dot(x, yOut, ccr.net, false)).join("") : "") +
    `<text x="${xEnd + 30}" y="${yOut + 4}">${esc(outLabel)}</text></g>`;

  const w = Math.max(right, xEnd + 30 + textWidth(outLabel)) + MARGIN;
  const h = yOut + (rows[1].items.length ? rows[1].h + TERM : 0) + MARGIN;
  return {
    w,
    h,
    svg: `<svg class="ccr" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><style>${STYLE}</style>${svg}</svg>`,
  };
}
