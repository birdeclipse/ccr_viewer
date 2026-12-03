# ccr_viewer

Draws the driving path of one net of a channel-connected region (CCR) as a transistor schematic, from
a JSON dump written by an upstream tool. Standalone TypeScript module with no runtime dependencies;
the target host is a VS Code-like IDE webview. `INTEGRATION.md` is the contract for both sides: the
dump format and the host API.

## Commands

- `bun install`: once, for the type checker.
- `bun run dev`: demo at http://localhost:3000. `?all` shows every sample on one page.
- `bun run check`: type check.
- `bun test`: unit tests.
- `bun run build`: ES module bundle in `dist/`.

## Layout

- `src/model.ts`: dump format types.
- `src/render.ts`: `render(dump)`, dump to SVG string. Pure, no DOM. Layout is one recursion over the
  series/parallel tree.
- `src/index.ts`: `createCcrViewer`, the DOM wrapper (hover, select, zoom). Public entry point.
- `demo/netlist.ts`: reference dumper, flat netlist to dump. Demo and test tooling, not shipped.
- `demo/samples.ts`: the sample circuits, written as netlists.
- `demo/main.ts`, `demo/index.html`: demo page.

## Rules

- No runtime dependencies, no layout or graph library, no wire router. Gates are labelled stubs.
- `src/render.ts` stays DOM-free. Events and DOM access belong in `src/index.ts`.
- `src/` never imports from `demo/`, except in tests.
- Every string from a dump that reaches markup goes through `esc`; every id used in a selector goes
  through `CSS.escape`.
- The dump format is a contract with another team. A format change updates `INTEGRATION.md`,
  `src/model.ts`, `demo/netlist.ts` and `version` together.
- Add sample circuits as netlists with `add(...)` in `demo/samples.ts`. Trees are derived, never
  written by hand.
- After a rendering change, run the tests and look at `?all` in a browser. The tests check structure,
  not how the drawing looks.
- Do not commit reference papers or other third-party PDFs; `*.pdf` is ignored.
