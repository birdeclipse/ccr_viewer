import { createCcrViewer, render } from "../src/index";
import { groups, samples } from "./samples";

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "") =>
  Object.assign(document.createElement(tag), { textContent: text });

// "?all" lays every sample out on one page.
if (location.search === "?all") {
  document.body.className = "gallery";
  document.body.replaceChildren(
    ...Object.entries(groups).flatMap(([group, items]) => {
      const section = el("section");
      for (const [name, ccr] of Object.entries(items)) {
        const figure = el("figure");
        try {
          figure.innerHTML = render(ccr).svg;
        } catch (e) {
          figure.textContent = String(e);
        }
        figure.prepend(el("figcaption", name));
        section.append(figure);
      }
      return [el("h2", group), section];
    }),
  );
} else {
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const select = $<HTMLSelectElement>("sample");
  const json = $<HTMLTextAreaElement>("json");
  const status = $("status");

  for (const [group, items] of Object.entries(groups)) {
    const options = Object.assign(el("optgroup"), { label: group });
    options.append(...Object.keys(items).map(name => new Option(name)));
    select.append(options);
  }
  const viewer = createCcrViewer($("view"), samples[select.value], {
    onSelect: s => (status.textContent = `${s.kind}: ${s.path}`),
  });

  const show = () => {
    json.value = JSON.stringify(samples[select.value], null, 2);
    viewer.update(samples[select.value]);
  };
  select.onchange = show;
  json.oninput = () => {
    try {
      viewer.update(JSON.parse(json.value));
      status.textContent = "";
    } catch (e) {
      status.textContent = String(e);
    }
  };
  show();
}
