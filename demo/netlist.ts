/**
 * Demo and test tooling only: a stand-in for the upstream dumper. Takes a flat transistor
 * netlist plus the value of each net and derives the dump the viewer consumes.
 */
import { isOff, type Ccr, type Device, type Driver, type Logic, type Net, type Tree } from "../src/model";

export interface Netlist {
  nets: Record<string, Net>;
  devices: Record<string, Device>;
}

const VDD = /^VDD/;
const VSS = /^VSS/;
const SUPPLY = /^V(DD|SS)/;
const SUPPLY_VOLTS: Record<string, number> = { VDD: 0.8, VDDH: 1, VDDM: 0.7, VDDL: 0.4 };

/**
 * `devs`: one device per line, "id p|n drain gate source [on|off]".
 * `values`: "net=logic[:volts]" tokens. Nets named VDD* / VSS* are supplies and get defaults;
 * a "1" without volts sits at the highest supply.
 */
export function netlist(scope: string, devs: string, values: string): Netlist {
  const nets: Netlist["nets"] = {};
  const devices: Netlist["devices"] = {};
  for (const line of devs.split("\n").map(l => l.trim()).filter(Boolean)) {
    const [id, type, d, g, s, on] = line.split(/\s+/);
    if (!s || !/^[pn]$/.test(type) || !/^(on|off)?$/.test(on ?? "") || devices[id])
      throw new Error(`${scope}: bad device line "${line}"`);
    devices[id] = { path: `${scope}.${id}`, type: type === "p" ? "pmos" : "nmos", d, g, s, ...(on ? { on: on === "on" } : {}) };
    for (const n of [d, g, s]) nets[n] ??= { path: SUPPLY.test(n) ? n : `${scope}.${n}` };
  }

  const given = new Map(values.split(/\s+/).filter(Boolean).map(token => token.split("=") as [string, string]));
  for (const id of given.keys()) if (!nets[id]) throw new Error(`${scope}: value for unknown net "${id}"`);
  const text = (id: string) =>
    given.get(id) ?? (VSS.test(id) ? "0:0" : VDD.test(id) ? `1:${SUPPLY_VOLTS[id] ?? 1}` : "");
  const high = Math.max(0, ...Object.keys(nets).filter(n => VDD.test(n)).map(n => +text(n).split(":")[1])) || 1;
  for (const [id, net] of Object.entries(nets)) {
    const [logic, volts] = text(id).split(":");
    if (!logic) continue;
    net.logic = logic as Logic;
    if (volts != null) net.v = +volts;
    else if (logic === "1" || logic === "0") net.v = logic === "1" ? high : 0;
  }
  return { nets, devices };
}

/**
 * The driving path of `target`. By default only conducting devices, toward the net's logic
 * value (both ways when it is X). With `all`, every device and both directions.
 */
export function dump({ nets, devices }: Netlist, target: string, all = false): Ccr {
  if (!nets[target]) throw new Error(`unknown net "${target}"`);
  const usable = Object.entries(devices).filter(([, d]) => all || !isOff(d, nets[d.g].logic));

  const drivers: Driver[] = [];
  for (const pull of ["up", "down"] as const) {
    if (!all && nets[target].logic === (pull === "up" ? "0" : "1")) continue;
    for (const supply of Object.keys(nets).filter(n => (pull === "up" ? VDD : VSS).test(n))) {
      const paths = simplePaths(usable, target, supply);
      if (paths.length) drivers.push({ pull, tree: reduce(paths, devices, target, supply) });
    }
  }
  if (!drivers.length) throw new Error(`net "${target}" has no driving path`);

  const leaves = (t: Tree): string[] => (typeof t === "string" ? [t] : ("s" in t ? t.s : t.p).flatMap(leaves));
  const ids = [...new Set(drivers.flatMap(d => leaves(d.tree)))];
  const used = new Set([target, ...ids.flatMap(id => [devices[id].d, devices[id].g, devices[id].s])]);
  return {
    version: 1,
    net: target,
    nets: Object.fromEntries([...used].map(n => [n, nets[n]])),
    devices: Object.fromEntries(ids.map(id => [id, devices[id]])),
    drivers,
  };
}

/** Every channel path from `from` to `to` that visits no net twice and crosses no other supply. */
function simplePaths(edges: [string, Device][], from: string, to: string): string[][] {
  const paths: string[][] = [];
  const seen = new Set([from]);
  const walk = (at: string, path: string[]) => {
    for (const [id, d] of edges) {
      const next = d.d === at ? d.s : d.s === at ? d.d : undefined;
      if (next == null || seen.has(next) || (SUPPLY.test(next) && next !== to)) continue;
      if (next === to) {
        paths.push([...path, id]);
        continue;
      }
      seen.add(next);
      walk(next, [...path, id]);
      seen.delete(next);
    }
  };
  walk(from, []);
  return paths;
}

/** Series-parallel reduction of the devices on `paths`; a bridge network stays one branch per path. */
function reduce(paths: string[][], devices: Netlist["devices"], from: string, to: string): Tree {
  interface Edge {
    a: string;
    b: string;
    tree: Tree; // ordered a -> b
  }
  const flip = (t: Tree): Tree =>
    typeof t === "string" ? t : "s" in t ? { s: t.s.map(flip).reverse() } : { p: t.p.map(flip) };
  const startingAt = (e: Edge, a: string): Edge => (e.a === a ? e : { a: e.b, b: e.a, tree: flip(e.tree) });
  const joins = (e: Edge, a: string, b: string) => (e.a === a && e.b === b) || (e.a === b && e.b === a);
  const members = (t: Tree, kind: "s" | "p"): Tree[] =>
    typeof t === "string" ? [t] : kind === "s" && "s" in t ? t.s : kind === "p" && "p" in t ? t.p : [t];

  let edges: Edge[] = [...new Set(paths.flat())].map(id => ({ a: devices[id].d, b: devices[id].s, tree: id }));
  for (;;) {
    const twin = edges.find(e => edges.some(o => o !== e && joins(o, e.a, e.b)));
    if (twin) {
      const group = edges.filter(o => joins(o, twin.a, twin.b));
      const p = group.flatMap(o => members(startingAt(o, twin.a).tree, "p"));
      edges = [...edges.filter(o => !group.includes(o)), { a: twin.a, b: twin.b, tree: { p } }];
      continue;
    }
    const touching = (n: string) => edges.filter(e => e.a === n || e.b === n);
    const mid = [...new Set(edges.flatMap(e => [e.a, e.b]))].find(
      n => n !== from && n !== to && touching(n).length === 2,
    );
    if (mid == null) break;
    const [x, y] = touching(mid);
    const first = startingAt(x, x.a === mid ? x.b : x.a);
    const second = startingAt(y, mid);
    const s = [...members(first.tree, "s"), ...members(second.tree, "s")];
    edges = [...edges.filter(e => e !== x && e !== y), { a: first.a, b: second.b, tree: { s } }];
  }
  if (edges.length === 1) return startingAt(edges[0], from).tree;
  return { p: paths.map(path => (path.length === 1 ? path[0] : { s: path })) };
}
