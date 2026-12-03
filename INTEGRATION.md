# Integrating the CCR viewer

The viewer draws the driving path of one net of a channel-connected region (CCR) as a transistor
schematic. It has two sides to integrate with:

- **Upstream**, the tool that traces the CCR, writes a JSON dump. [Dump format](#dump-format) is the contract.
- **The host**, an IDE webview or any web page, hands that dump to the module. See [Host API](#host-api).

## Host API

```ts
import { createCcrViewer, render, type Ccr, type Selection } from "ccr-viewer";

const viewer = createCcrViewer(element, dump, {
  onSelect(selection: Selection) {
    // { kind: "device" | "net", id: key in the dump, path: full hierarchical name }
  },
});
viewer.update(nextDump); // redraw with another dump, zoom is kept
viewer.destroy(); // remove listeners and content
```

- `createCcrViewer` draws into `element`, sets `overflow: auto` on it, and owns its content. Give the
  element a size; a schematic larger than it scrolls.
- Built-in interaction: Ctrl/Cmd + wheel zooms, hovering a net highlights every pin on it, tooltips
  show full paths and values, clicking a device or net calls `onSelect`.
- A dump that cannot be drawn is replaced by a one-line text message in the element (see
  [Errors](#errors)). Nothing is thrown to the host.
- `render(dump)` is the DOM-free core: it returns `{ svg, w, h }` with a standalone SVG string, and
  throws an `Error` with the same messages. Use it for export or server-side rendering.

### Loading the module

The package is not published. Either consume the TypeScript source through a bundler (the package
`exports` points at `src/index.ts`; add this repository as a workspace or git dependency), or run
`bun run build` and load `dist/index.js`, an ES module with no dependencies. The build emits no
`.d.ts` files, so types are only available on the source route.

### Theming

Colours and font come from CSS variables, with fallbacks for use outside an IDE:

| Role | Variable | Fallback |
|---|---|---|
| Lines and text | `--vscode-editor-foreground` | `CanvasText` |
| Font | `--vscode-editor-font-family` | `ui-monospace, Menlo, Consolas, monospace` |
| Conducting path | `--vscode-charts-green` | `#2f9e44` |
| Hovered net | `--vscode-charts-orange` | `#e8590c` |

Devices that are off are drawn at reduced opacity. Devices that are on but not part of a conducting
path keep the plain foreground colour. To override the two accent colours, set `--lit` and `--hl` on
`.ccr` with a selector more specific than `.ccr`.

### VS Code webview

A sketch of the wiring; it has not been run inside VS Code yet.

Extension side:

```ts
const panel = vscode.window.createWebviewPanel("ccrViewer", "CCR", vscode.ViewColumn.Beside, {
  enableScripts: true,
  localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, "dist")],
});
const script = panel.webview.asWebviewUri(vscode.Uri.joinPath(context.extensionUri, "dist", "webview.js"));
panel.webview.html = `<!doctype html>
<meta http-equiv="Content-Security-Policy"
      content="default-src 'none'; script-src ${panel.webview.cspSource}; style-src 'unsafe-inline';">
<body style="margin:0"><div id="view" style="height:100vh"></div>
<script type="module" src="${script}"></script></body>`;

panel.webview.onDidReceiveMessage(message => {
  if (message.type === "ready") panel.webview.postMessage({ type: "ccr", data: dump });
  if (message.type === "select") revealInNetlist(message.kind, message.path);
});
```

Webview side (`webview.ts`, bundled to `dist/webview.js`):

```ts
import { createCcrViewer, type Ccr, type CcrViewer } from "ccr-viewer";

const vscode = acquireVsCodeApi();
const element = document.getElementById("view")!;
let viewer: CcrViewer | undefined;

window.addEventListener("message", ({ data: message }: MessageEvent<{ type: string; data: Ccr }>) => {
  if (message.type !== "ccr") return;
  if (viewer) viewer.update(message.data);
  else viewer = createCcrViewer(element, message.data, {
    onSelect: selection => vscode.postMessage({ type: "select", ...selection }),
  });
});
vscode.postMessage({ type: "ready" });
```

Two things the host must allow:

- **Inline styles.** The SVG carries its own `<style>` element, so the content security policy needs
  `style-src 'unsafe-inline'`.
- **A "ready" handshake.** A message posted before the webview script has loaded is lost, so the
  webview asks for the dump.

## Dump format

One JSON object describes the driving path of **one** net. `src/model.ts` holds the same shape as
TypeScript types.

```json
{
  "version": 1,
  "net": "Y",
  "nets": {
    "Y":    { "path": "top.u_dec.Y",        "logic": "0", "v": 0.0 },
    "A":    { "path": "top.u_dec.A",        "logic": "0", "v": 0.0 },
    "B":    { "path": "top.u_dec.B",        "logic": "1", "v": 0.8 },
    "n1":   { "path": "top.u_dec.u_nor.n1", "logic": "X", "v": 0.28 },
    "VDDM": { "path": "VDDM",               "logic": "1", "v": 0.8 },
    "VSS":  { "path": "VSS",                "logic": "0", "v": 0.0 }
  },
  "devices": {
    "MP1": { "path": "top.u_dec.u_nor.MP1", "type": "pmos", "d": "Y",  "g": "A", "s": "n1" },
    "MP2": { "path": "top.u_dec.u_nor.MP2", "type": "pmos", "d": "n1", "g": "B", "s": "VDDM" },
    "MN1": { "path": "top.u_dec.u_nor.MN1", "type": "nmos", "d": "Y",  "g": "A", "s": "VSS" },
    "MN2": { "path": "top.u_dec.u_nor.MN2", "type": "nmos", "d": "Y",  "g": "B", "s": "VSS" }
  },
  "drivers": [
    { "pull": "up",   "tree": { "s": ["MP1", "MP2"] } },
    { "pull": "down", "tree": { "p": ["MN1", "MN2"] } }
  ]
}
```

That is a 2-input NOR with A=0, B=1, dumped with its off devices. The usual dump for the same state
holds only what conducts: `MN2`, its three nets, and `"drivers": [{ "pull": "down", "tree": "MN2" }]`.

### Fields

| Field | Type | Meaning |
|---|---|---|
| `version` | `1` | Format version. |
| `net` | net key | The driven net. |
| `nets[key].path` | string | Full hierarchical net name. |
| `nets[key].logic` | `"0"`, `"1"`, `"X"`, `"Z"`, optional | Logic value, shown next to the net name. |
| `nets[key].v` | number, optional | Voltage in volts. |
| `devices[key].path` | string | Full hierarchical device name. |
| `devices[key].type` | `"pmos"` or `"nmos"` | Selects the symbol. |
| `devices[key].d`, `.g`, `.s` | net key | Drain, gate and source nets. |
| `devices[key].on` | boolean, optional | Overrides the on/off state derived from the gate logic. |
| `drivers[].pull` | `"up"` or `"down"` | Up drives `net` to logic 1 and is drawn on top; down drives it to 0 and is drawn below. |
| `drivers[].tree` | Tree | The channel network between `net` and one supply. |

`Tree = deviceKey | { "s": Tree[] } | { "p": Tree[] }`

### Dumping rules

1. **Tables, not copies.** `nets` and `devices` are flat tables keyed by any unique short id. `net`,
   every `d`/`g`/`s`, and every tree leaf refer to those keys. Every key referred to must exist.
2. **One driver per terminating supply.** Each `drivers` entry is the channel (source/drain) network
   from `net` to one supply or other constant net. The terminal is the net the tree ends on; it is
   not named in the driver. The viewer draws a power symbol there for `up` and a ground symbol for
   `down`, labelled with that net.
3. **`s` is series, ordered from `net` toward the supply.** Each element must share a net with the
   next one.
4. **`p` is parallel, in any order.** All branches start on one net and end on one net. Branches
   that end on different supplies are separate drivers.
5. **Keep the tree canonical:** no `s` directly inside `s`, no `p` inside `p`, no one-element groups.
6. **Bridge networks.** A network that is not series-parallel is dumped as a `p` of `s` paths, one
   per route, repeating device keys. The viewer draws a repeated device once per route.
7. **Source and drain may be swapped.** The viewer follows whichever of the two continues the path.
8. **Off devices are optional.** If present they must follow the netlist like any other device. A
   device is drawn off when `on` is `false`, or when `on` is absent and its gate logic says so
   (`nmos` gate `"0"`, `pmos` gate `"1"`). Set `on: true` for a device that conducts although its
   gate reads the other way, such as a diode-connected device or a cascode biased from a mid supply.
9. **At most 50 device symbols.** A device repeated in the trees counts each time it is drawn.
   Larger dumps are refused.

Gates are not part of the tree. A gate is drawn as a labelled stub, and a device whose gate net is
also one of its own channel nets is drawn diode-connected.

### Errors

The viewer checks the dump while drawing and reports the first problem as text:

| Message | Cause |
|---|---|
| `big ccr cannot display (more than 50 devices)` | Rule 9. |
| `no drivers` | `drivers` is empty. |
| `unknown net "X"` / `unknown device "X"` | Rule 1. |
| `device "X" is not connected to net "N"` | A series order that does not follow the netlist (rule 3). |
| `parallel branches end on different nets ("A" and "B")` | Rule 4. |
| `bad tree node …` | A tree element that is not a key, an `s` list or a `p` list, or an empty list. |

## Sample dumps

`bun run dev` serves a demo with 135 dumps derived from 52 circuits (SRAM cells and sense amplifiers,
standard cells, level shifters); `?all` shows them on one page, and the JSON pane shows each dump as
the viewer receives it. `demo/netlist.ts` is a small reference dumper that derives a dump from a flat
netlist, including the series-parallel reduction and the bridge fallback of rule 6.
