import { useEffect, useMemo, useState } from "react";
import watalappanJson from "../../../resources/templates/watalappan.label.json";
import lokuJson from "../../../resources/templates/watalappan-loku.label.json";
import tatiJson from "../../../resources/templates/tati-dates.label.json";
import tatiPriceJson from "../../../resources/templates/tati-price.label.json";
import { buildLabel } from "../../core/build";
import { checkField, sampleRecord } from "../../core/data";
import { PrinterSchema, TemplateSchema, type Printer } from "../../core/model";
import { SEED_STOCKS } from "../../core/seeds";
import type { JobResult, PrintRequest } from "../../shared/ipc";
import { Preview } from "./Preview";
import { FieldForm } from "./FieldForm";
import { PrinterForm } from "./PrinterForm";
import { StartupScreen } from "./StartupScreen";
import { loadFonts, rasterizeText } from "./text";

const TEMPLATES = [watalappanJson, lokuJson, tatiJson, tatiPriceJson].map((json) => TemplateSchema.parse(json));
// Load every font file up front: Latin, Sinhala and Tamil.
const FONT_SAMPLE = "Aආஅ";
// Loading is nearly instant; without a minimum the startup screen would only flicker.
const STARTUP_MS = 1200;

type Status = { tone: "info" | "good" | "bad"; text: string };

function describe(action: "print" | "virtual" | "export", result: JobResult): Status {
  if (result.state === "cancelled") return { tone: "info", text: "Export cancelled" };
  if (result.state === "failed") return { tone: "bad", text: result.error };
  if (action === "print")
    return { tone: "good", text: `Sent to printer (${result.bytes} bytes). Check that the label came out.` };
  return { tone: "good", text: `Saved ${result.bytes} bytes to ${result.path}` };
}

export function App() {
  const [printer, setPrinter] = useState<Printer | null>(null);
  const [startupError, setStartupError] = useState<string | null>(null);
  const [templateId, setTemplateId] = useState(TEMPLATES[0]!.id);
  /** Last typed values of every label, by template id. */
  const [values, setValues] = useState<Record<string, Record<string, string>>>({});
  const [upright, setUpright] = useState(true);
  const [actualSize, setActualSize] = useState(false);
  const [copies, setCopies] = useState("1");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);

  const template = TEMPLATES.find((t) => t.id === templateId)!;
  const stock = SEED_STOCKS.find((s) => s.id === template.stockId)!;
  const record = useMemo(
    () => ({ ...sampleRecord(template.fields), ...values[template.id] }),
    [template, values],
  );

  useEffect(() => {
    Promise.all([
      window.api.getSettings(),
      loadFonts(FONT_SAMPLE),
      new Promise((done) => setTimeout(done, STARTUP_MS)),
    ]).then(
      ([settings]) => {
        setPrinter(settings.printer);
        setValues(settings.values);
      },
      (e: unknown) => setStartupError(String(e)),
    );
  }, []);

  const parsed = useMemo(() => (printer ? PrinterSchema.safeParse(printer) : null), [printer]);
  const invalid = useMemo(
    () => new Set(parsed?.error?.issues.map((issue) => String(issue.path[0])) ?? []),
    [parsed],
  );
  const validPrinter = parsed?.success ? parsed.data : null;

  const label = useMemo(
    () => validPrinter && buildLabel(template, stock, validPrinter, rasterizeText, record),
    [template, stock, record, validPrinter],
  );
  const fieldErrors = Object.fromEntries(
    template.fields.map((f) => [f.key, checkField(f, record[f.key] ?? "")]),
  );

  const copyCount = /^\d+$/.test(copies.trim()) ? Number(copies) : 0;
  const copiesOk = copyCount >= 1 && copyCount <= 9999;
  const blocked = !label || !copiesOk || label.issues.some((i) => i.level === "block") || Object.values(fieldErrors).some(Boolean);

  const save = (nextPrinter: Printer, nextValues: typeof values) => {
    if (PrinterSchema.safeParse(nextPrinter).success)
      window.api
        .saveSettings({ printer: nextPrinter, values: nextValues })
        .catch((e: unknown) => setStatus({ tone: "bad", text: `Settings not saved: ${String(e)}` }));
  };

  const run = async (action: "print" | "virtual" | "export") => {
    if (!label || !validPrinter) return;
    const request: PrintRequest = {
      jobName: template.name,
      printer: validPrinter,
      stock,
      rows: [{ ops: label.ops, copies: copyCount }],
    };
    setBusy(true);
    setStatus({ tone: "info", text: action === "print" ? "Sending…" : "Saving…" });
    try {
      const send = { print: "print", virtual: "printVirtual", export: "exportPrn" } as const;
      setStatus(describe(action, await window.api[send[action]](request)));
    } catch (e) {
      setStatus({ tone: "bad", text: String(e) });
    } finally {
      setBusy(false);
    }
  };

  if (startupError || !printer) return <StartupScreen error={startupError} />;

  const canTurn = template.rotate === 90;

  return (
    <div className="grid h-screen grid-cols-[300px_1fr] bg-slate-100 text-sm text-slate-900">
      <aside className="space-y-6 overflow-y-auto border-r border-slate-300 bg-slate-50 p-4">
        <section className="space-y-2">
          <label htmlFor="template" className="block font-semibold">
            Label
          </label>
          <select
            id="template"
            value={templateId}
            onChange={(e) => {
              setTemplateId(e.target.value);
              setStatus(null);
            }}
          >
            {TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <p className="text-slate-600">Prints on {stock.name}</p>
          <FieldForm
            fields={template.fields}
            record={record}
            errors={fieldErrors}
            onChange={(next) => {
              const nextValues = { ...values, [template.id]: next };
              setValues(nextValues);
              save(printer, nextValues);
            }}
          />
        </section>
        <section className="space-y-2">
          <h2 className="font-semibold">Printer</h2>
          <PrinterForm printer={printer} invalid={invalid} onChange={(next) => {
              setPrinter(next);
              save(next, values);
            }} />
        </section>
      </aside>

      <main className="flex min-h-0 min-w-0 flex-col">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-300 bg-white p-3">
          <label className="flex items-center gap-2">
            Copies
            <span className="w-16">
              <input
                inputMode="numeric"
                value={copies}
                aria-invalid={!copiesOk}
                onChange={(e) => setCopies(e.target.value)}
              />
            </span>
          </label>
          <button
            className="border-blue-700 bg-blue-700 text-white enabled:hover:bg-blue-800"
            disabled={blocked || busy}
            onClick={() => void run("print")}
          >
            Print
          </button>
          <button disabled={blocked || busy} onClick={() => void run("virtual")}>
            Print to virtual printer
          </button>
          <button disabled={blocked || busy} onClick={() => void run("export")}>
            Export .prn
          </button>
          <button
            onClick={() =>
              window.api
                .openVirtualFolder()
                .catch((e: unknown) => setStatus({ tone: "bad", text: String(e) }))
            }
          >
            Open virtual printer folder
          </button>
          <span className="ml-auto flex gap-2">
            {canTurn && (
              <button aria-pressed={upright} onClick={() => setUpright(!upright)}>
                {upright ? "Show as printed" : "Show as designed"}
              </button>
            )}
            <button aria-pressed={actualSize} onClick={() => setActualSize(!actualSize)}>
              {actualSize ? "Fit to window" : "Show every dot"}
            </button>
          </span>
        </div>

        <div className="flex min-h-0 flex-1 overflow-auto p-6">
          {label ? (
            <Preview {...label} upright={canTurn && upright} actualSize={actualSize} round={stock.shape === "round"} />
          ) : (
            <p className="m-auto text-slate-600">Fix the highlighted printer settings to see the label.</p>
          )}
        </div>

        <div className="max-h-48 overflow-y-auto border-t border-slate-300 bg-white p-3">
          {label?.issues.map((issue, i) => (
            <p key={i} className={issue.level === "block" ? "text-red-700" : "text-amber-800"}>
              {issue.level === "block" ? "Cannot print: " : "Warning: "}
              {issue.message}
            </p>
          ))}
          <p
            role="status"
            className={
              status?.tone === "bad"
                ? "text-red-700"
                : status?.tone === "good"
                  ? "text-green-800"
                  : "text-slate-600"
            }
          >
            {status?.text ?? "Ready"}
          </p>
        </div>
      </main>
    </div>
  );
}
