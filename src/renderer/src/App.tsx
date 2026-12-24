import { useEffect, useMemo, useRef, useState } from "react";
import watalappanJson from "../../../resources/templates/watalappan.label.json";
import lokuJson from "../../../resources/templates/watalappan-loku.label.json";
import tatiJson from "../../../resources/templates/tati-dates.label.json";
import tatiPriceJson from "../../../resources/templates/tati-price.label.json";
import { buildLabel } from "../../core/build";
import { checkField, sampleRecord } from "../../core/data";
import { TemplateSchema, type Printer } from "../../core/model";
import { SEED_STOCKS } from "../../core/seeds";
import { addEntry } from "../../shared/history";
import type { JobResult, PrintRequest, Settings } from "../../shared/ipc";
import { EntryList } from "./EntryList";
import { MoreActions } from "./MoreActions";
import { Preview } from "./Preview";
import { FieldForm } from "./FieldForm";
import { PrinterDialog } from "./PrinterDialog";
import { StartupScreen } from "./StartupScreen";
import { TemplatePicker } from "./TemplatePicker";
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

/** What the user chose, or null while no printer is set up. */
function printerName({ connection }: Printer): string | null {
  return (connection.type === "network" ? connection.host.trim() : connection.printerName) || null;
}

export function App() {
  const [settings, setSettings] = useState<Settings | null>(null);
  // Always the newest settings, so that a print that finishes late cannot save old values.
  const latest = useRef<Settings | null>(null);
  const [editingPrinter, setEditingPrinter] = useState(false);
  const [startupError, setStartupError] = useState<string | null>(null);
  const [templateId, setTemplateId] = useState(TEMPLATES[0]!.id);
  const [upright, setUpright] = useState(true);
  const [actualSize, setActualSize] = useState(false);
  const [copies, setCopies] = useState("1");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);

  const template = TEMPLATES.find((t) => t.id === templateId)!;
  const stock = SEED_STOCKS.find((s) => s.id === template.stockId)!;
  const printer = settings?.printer;
  const typed = settings?.values[template.id];
  const record = useMemo(() => ({ ...sampleRecord(template.fields), ...typed }), [template, typed]);

  useEffect(() => {
    Promise.all([
      window.api.getSettings(),
      loadFonts(FONT_SAMPLE),
      new Promise((done) => setTimeout(done, STARTUP_MS)),
    ]).then(
      ([loaded]) => {
        latest.current = loaded;
        setSettings(loaded);
      },
      (e: unknown) => setStartupError(String(e)),
    );
  }, []);

  const label = useMemo(
    () => printer && buildLabel(template, stock, printer, rasterizeText, record),
    [template, stock, record, printer],
  );
  const fieldErrors = Object.fromEntries(
    template.fields.map((f) => [f.key, checkField(f, record[f.key] ?? "")]),
  );

  const copyCount = /^\d+$/.test(copies.trim()) ? Number(copies) : 0;
  const copiesOk = copyCount >= 1 && copyCount <= 9999;
  const blocked = !label || !copiesOk || label.issues.some((i) => i.level === "block") || Object.values(fieldErrors).some(Boolean);

  const update = (change: (current: Settings) => Partial<Settings>) => {
    const next = { ...latest.current!, ...change(latest.current!) };
    latest.current = next;
    setSettings(next);
    window.api
      .saveSettings(next)
      .catch((e: unknown) => setStatus({ tone: "bad", text: `Settings not saved: ${String(e)}` }));
  };
  const setRecord = (next: Record<string, string>) =>
    update(({ values }) => ({ values: { ...values, [template.id]: next } }));

  const run = async (action: "print" | "virtual" | "export") => {
    if (!label || !printer) return;
    const request: PrintRequest = {
      jobName: template.name,
      printer,
      stock,
      rows: [{ ops: label.ops, copies: copyCount }],
    };
    setBusy(true);
    setStatus({ tone: "info", text: action === "print" ? "Sending…" : "Saving…" });
    try {
      const send = { print: "print", virtual: "printVirtual", export: "exportPrn" } as const;
      const result = await window.api[send[action]](request);
      setStatus(describe(action, result));
      if (result.state === "sent")
        update(({ history }) => ({
          history: {
            ...history,
            [template.id]: addEntry(history[template.id] ?? [], { usedAt: new Date().toISOString(), values: record }),
          },
        }));
    } catch (e) {
      setStatus({ tone: "bad", text: String(e) });
    } finally {
      setBusy(false);
    }
  };

  if (startupError || !settings || !label) return <StartupScreen error={startupError} />;

  const chosenPrinter = printerName(settings.printer);
  const canTurn = template.rotate === 90;

  return (
    <div className="grid h-screen grid-cols-[340px_1fr] bg-slate-100 text-sm text-slate-900">
      <aside className="flex min-h-0 flex-col border-r border-slate-300 bg-slate-50">
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4">
          <TemplatePicker
            templates={TEMPLATES}
            selected={templateId}
            onSelect={(id) => {
              setTemplateId(id);
              setStatus(null);
            }}
          />
          <section className="space-y-2">
            <h2 className="font-semibold">Label details</h2>
            <FieldForm fields={template.fields} record={record} errors={fieldErrors} onChange={setRecord} />
          </section>
          <EntryList
            fields={template.fields}
            entries={settings.history[template.id] ?? []}
            onPick={(picked) => setRecord({ ...record, ...picked })}
          />
        </div>
        <div className="flex items-center gap-3 border-t border-slate-300 bg-white p-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-slate-600">Printer</p>
            <p
              data-testid="printer-name"
              title={chosenPrinter ?? undefined}
              className={`truncate font-medium ${chosenPrinter ? "" : "text-amber-800"}`}
            >
              {chosenPrinter ?? "No printer chosen"}
            </p>
          </div>
          <button onClick={() => setEditingPrinter(true)}>Printer settings</button>
        </div>
      </aside>
      {editingPrinter && (
        <PrinterDialog
          printer={settings.printer}
          onSave={(next) => update(() => ({ printer: next }))}
          onClose={() => setEditingPrinter(false)}
        />
      )}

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
          <MoreActions
            actions={[
              { label: "Print to virtual printer", disabled: blocked || busy, run: () => void run("virtual") },
              { label: "Export .prn", disabled: blocked || busy, run: () => void run("export") },
              {
                label: "Open virtual printer folder",
                run: () =>
                  void window.api
                    .openVirtualFolder()
                    .catch((e: unknown) => setStatus({ tone: "bad", text: String(e) })),
              },
              ...(canTurn
                ? [{ label: upright ? "Show as printed" : "Show as designed", run: () => setUpright(!upright) }]
                : []),
              { label: actualSize ? "Fit to window" : "Show every dot", run: () => setActualSize(!actualSize) },
            ]}
          />
        </div>

        <div className="flex min-h-0 flex-1 overflow-auto p-6">
          <Preview {...label} upright={canTurn && upright} actualSize={actualSize} round={stock.shape === "round"} />
        </div>

        <div className="max-h-48 overflow-y-auto border-t border-slate-300 bg-white p-3">
          {label.issues.map((issue, i) => (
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
