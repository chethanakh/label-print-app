import { useEffect, useId, useState, type ReactNode } from "react";
import type { Printer } from "../../core/model";

function Field({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-0.5 block text-xs text-slate-600">
        {label}
      </label>
      {children(id)}
    </div>
  );
}

/** Passes NaN up while the text is not a number, so the form counts as invalid. */
function NumberField(props: {
  label: string;
  value: number | null;
  invalid: boolean;
  onChange: (value: number | null) => void;
  optional?: boolean;
}) {
  const [text, setText] = useState(props.value === null ? "" : String(props.value));
  return (
    <Field label={props.label}>
      {(id) => (
        <input
          id={id}
          inputMode="decimal"
          value={text}
          aria-invalid={props.invalid}
          placeholder={props.optional ? "Printer default" : undefined}
          onChange={(e) => {
            const next = e.target.value;
            setText(next);
            const blank = next.trim() === "";
            props.onChange(blank ? (props.optional ? null : NaN) : Number(next));
          }}
        />
      )}
    </Field>
  );
}

type Props = { printer: Printer; invalid: Set<string>; onChange: (printer: Printer) => void };

export function PrinterForm({ printer, invalid, onChange }: Props) {
  const [systemPrinters, setSystemPrinters] = useState<string[]>([]);
  useEffect(() => {
    window.api.listSystemPrinters().then(setSystemPrinters, () => setSystemPrinters([]));
  }, []);

  const set = (change: Partial<Printer>) => onChange({ ...printer, ...change });
  const connection = printer.connection;
  const number = (key: "maxWidthMm" | "density" | "offsetXmm" | "offsetYmm", label: string) => (
    <NumberField
      label={label}
      value={printer[key]}
      invalid={invalid.has(key)}
      onChange={(v) => set({ [key]: v })}
    />
  );

  return (
    <div className="space-y-3">
      <Field label="Connection">
        {(id) => (
          <select
            id={id}
            value={connection.type}
            onChange={(e) =>
              set({
                connection:
                  e.target.value === "network"
                    ? { type: "network", host: "", port: 9100 }
                    : { type: "spooler", printerName: systemPrinters[0] ?? "" },
              })
            }
          >
            <option value="network">Network</option>
            <option value="spooler">USB (Windows printer)</option>
          </select>
        )}
      </Field>
      {connection.type === "network" ? (
        <div className="grid grid-cols-[2fr_1fr] gap-2">
          <Field label="Printer address">
            {(id) => (
              <input
                id={id}
                value={connection.host}
                placeholder="192.168.1.50"
                onChange={(e) => set({ connection: { ...connection, host: e.target.value } })}
              />
            )}
          </Field>
          <NumberField
            label="Port"
            value={connection.port}
            invalid={invalid.has("connection")}
            onChange={(v) => set({ connection: { ...connection, port: v ?? NaN } })}
          />
        </div>
      ) : (
        <Field label="Windows printer">
          {(id) => (
            <select
              id={id}
              value={connection.printerName}
              onChange={(e) => set({ connection: { ...connection, printerName: e.target.value } })}
            >
              <option value="">Choose a printer</option>
              {[...new Set([...systemPrinters, connection.printerName])]
                .filter(Boolean)
                .map((name) => (
                  <option key={name}>{name}</option>
                ))}
            </select>
          )}
        </Field>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Field label="Resolution">
          {(id) => (
            <select
              id={id}
              value={printer.dpi}
              onChange={(e) => set({ dpi: Number(e.target.value) as Printer["dpi"] })}
            >
              {[203, 300, 600].map((dpi) => (
                <option key={dpi} value={dpi}>
                  {dpi} dpi
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Direction">
          {(id) => (
            <select
              id={id}
              value={printer.direction}
              onChange={(e) => set({ direction: Number(e.target.value) as 0 | 1 })}
            >
              <option value={1}>1</option>
              <option value={0}>0 (turned 180°)</option>
            </select>
          )}
        </Field>
        {number("maxWidthMm", "Maximum width (mm)")}
        {number("density", "Density (0-15)")}
        <NumberField
          label="Speed (in/s)"
          value={printer.speed}
          invalid={invalid.has("speed")}
          optional
          onChange={(speed) => set({ speed })}
        />
        <span />
        {number("offsetXmm", "Offset X (mm)")}
        {number("offsetYmm", "Offset Y (mm)")}
      </div>
    </div>
  );
}
