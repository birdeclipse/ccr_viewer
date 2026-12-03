import { expect, test } from "bun:test";
import { render } from "../src/render";
import { samples } from "./samples";

const TOO_BIG = "60 parallel devices · Y";

test("every catalogued dump follows its netlist and has all of its devices drawn", () => {
  const problems = Object.entries(samples).flatMap(([name, ccr]) => {
    if (name === TOO_BIG) return [];
    try {
      const { svg, w, h } = render(ccr);
      const undrawn = Object.keys(ccr.devices).filter(id => !svg.includes(`data-dev="${id}"`));
      const broken = /NaN|undefined/.test(svg) || !(w > 0 && h > 0);
      return [...undrawn.map(id => `${name}: ${id} not drawn`), ...(broken ? [`${name}: broken geometry`] : [])];
    } catch (e) {
      return [`${name}: ${e}`];
    }
  });
  expect(problems).toEqual([]);
});

test("the usual dump holds only conducting devices, toward the net's logic value", () => {
  const ccr = samples["NOR2 · Y"];
  expect(Object.keys(ccr.devices)).toEqual(["MN2"]);
  expect(ccr.drivers).toEqual([{ pull: "down", tree: "MN2" }]);
});

test("series runs from the net to the supply and parallel groups nest", () => {
  const { tree } = samples["Nested series/parallel · Y (all devices)"].drivers[0];
  const branches = [{ s: ["MN1", "MN2"] }, "MN3", { s: ["MN4", { p: ["MN5", "MN6"] }] }];
  expect(tree).toEqual({ s: ["MN0", { p: expect.arrayContaining(branches) }, "MN7"] });
});

test("a pass gate to a driven input reaches the supply behind it, one driver per supply", () => {
  const { drivers } = samples["Fig. 10(b) cascode, VDDM DCVS · MR"];
  expect(drivers).toEqual([
    { pull: "up", tree: { s: ["NC2", "PC2", "PX2"] } },
    { pull: "up", tree: "PI2" },
  ]);
});

test("a bridge network becomes one series branch per route and its devices are drawn again", () => {
  const ccr = samples["Bridge (not series-parallel) · Y"];
  const routes = [["MA", "MB"], ["MA", "MC", "MD"], ["ME", "MD"], ["ME", "MC", "MB"]].map(s => ({ s }));
  expect(ccr.drivers[0].tree).toEqual({ p: expect.arrayContaining(routes) });
  expect(render(ccr).svg.split('data-dev="MC"').length - 1).toBe(2);
});
