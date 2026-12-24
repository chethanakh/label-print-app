import { useMemo } from "react";
import { buildLabel } from "../../core/build";
import type { Template } from "../../core/model";
import { DEFAULT_PRINTER, SEED_STOCKS } from "../../core/seeds";
import { Preview } from "./Preview";
import { rasterizeText } from "./text";

type Props = { templates: Template[]; selected: string; onSelect: (id: string) => void };

/** One card per label, with a small picture made from the sample values. */
export function TemplatePicker({ templates, selected, onSelect }: Props) {
  const cards = useMemo(
    () =>
      templates.map((template) => {
        const stock = SEED_STOCKS.find((s) => s.id === template.stockId)!;
        return { template, stock, label: buildLabel(template, stock, DEFAULT_PRINTER, rasterizeText) };
      }),
    [templates],
  );
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">Choose a label</legend>
      <div className="grid grid-cols-2 gap-2">
        {cards.map(({ template, stock, label }) => (
          <label
            key={template.id}
            className="flex cursor-pointer flex-col items-center gap-1.5 rounded-lg border-2 border-slate-200 bg-white p-2 text-center font-medium hover:border-slate-400 has-checked:border-blue-700 has-checked:bg-blue-50 has-checked:text-blue-900 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue-700"
          >
            <input
              type="radio"
              name="template"
              className="sr-only"
              checked={template.id === selected}
              onChange={() => onSelect(template.id)}
            />
            <span className="flex size-20" aria-hidden>
              <Preview {...label} upright={template.rotate === 90} actualSize={false} round={stock.shape === "round"} thumbnail />
            </span>
            {template.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
