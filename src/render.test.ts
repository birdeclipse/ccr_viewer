import { expect, test } from "bun:test";
import { samples } from "../demo/samples";
import { render } from "./render";

const nor2 = samples["NOR2 · Y (all devices)"];
const aoi21 = samples["AOI21 · Y (all devices)"];

test("pull-up is flipped so the supply-side device is drawn first, and off devices are marked", () => {
  const { svg } = render(nor2);
  expect(svg.indexOf('data-dev="MP2"')).toBeLessThan(svg.indexOf('data-dev="MP1"'));
  expect(svg).toContain('class="dev off" data-dev="MN1"');
  expect(svg).toContain('class="dev lit" data-dev="MN2"');
});

test("only the conducting branch of a parallel group is lit", () => {
  const { svg } = render(samples["Nested series/parallel · Y (all devices)"]);
  const lit = [...svg.matchAll(/class="dev lit" data-dev="(\w+)"/g)].map(m => m[1]);
  expect(lit.sort()).toEqual(["MN0", "MN4", "MN6", "MN7"]);
});

test("a series tree that does not follow the netlist is rejected by name", () => {
  const bad = structuredClone(nor2);
  bad.devices.MP2.d = "A";
  expect(() => render(bad)).toThrow('device "MP2" is not connected to net "n1"');
});

test("oversized dumps are refused and ids are escaped", () => {
  expect(() => render(samples["60 parallel devices · Y"])).toThrow("big ccr cannot display");
  const odd = structuredClone(aoi21);
  odd.devices["<M>"] = { ...odd.devices.MPA };
  odd.drivers[0].tree = { s: ["MPC", { p: ["<M>", "MPB"] }] };
  expect(render(odd).svg).not.toContain("<M>");
});

test("a diode-connected device has its gate wired to the terminal it shares a net with", () => {
  const { svg } = render(samples["Fig. 3(c) current mirror · n1"]);
  const gate = (id: string) => svg.split(`data-dev="${id}"`)[1].split("</g>")[0];
  expect(gate("PM1")).toContain("M-30,0V22H0"); // pull-up: the n1 side is drawn at the bottom
  expect(gate("NM1")).not.toContain("M-30,0V");
});

test("an `on` override lights a device whose gate logic reads off", () => {
  const ccr = samples["Fig. 6 DCVS + P diodes · OUT"];
  expect(ccr.devices.PD2).toMatchObject({ type: "pmos", g: "OUT", on: true });
  expect(ccr.nets.OUT.logic).toBe("1");
  expect(render(ccr).svg).toContain('class="dev lit" data-dev="PD2"');
});

test("malformed trees are reported, and repeated devices count toward the size limit", () => {
  const tree = (t: unknown) => ({ ...nor2, drivers: [{ pull: "down", tree: t }] }) as typeof nor2;
  for (const bad of [{}, null, 7, { s: [] }, { p: ["MN1", {}] }]) expect(() => render(tree(bad))).toThrow("bad tree node");
  expect(() => render(tree({ p: Array(51).fill("MN1") }))).toThrow("big ccr cannot display");
  expect(render(tree({ p: Array(50).fill("MN1") })).svg.split('data-dev="MN1"')).toHaveLength(51);
});
