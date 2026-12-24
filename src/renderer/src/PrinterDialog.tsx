import { useEffect, useRef, useState } from "react";
import { PrinterSchema, type Printer } from "../../core/model";
import { PrinterForm } from "./PrinterForm";

type Props = { printer: Printer; onSave: (printer: Printer) => void; onClose: () => void };

/** Edits a copy of the settings. Nothing changes until Save. */
export function PrinterDialog({ printer, onSave, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(printer);
  const parsed = PrinterSchema.safeParse(draft);
  const invalid = new Set(parsed.error?.issues.map((issue) => String(issue.path[0])) ?? []);

  useEffect(() => ref.current!.showModal(), []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="printer-title"
      onClose={onClose}
      className="m-auto w-110 rounded-xl bg-white p-6 text-sm text-slate-900 shadow-xl backdrop:bg-slate-900/50"
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!parsed.success) return;
          onSave(parsed.data);
          ref.current!.close();
        }}
      >
        <h2 id="printer-title" className="text-lg font-semibold">
          Printer settings
        </h2>
        <PrinterForm printer={draft} invalid={invalid} onChange={setDraft} />
        {!parsed.success && <p className="text-red-700">Fix the highlighted settings to save.</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => ref.current!.close()}>
            Cancel
          </button>
          <button
            type="submit"
            disabled={!parsed.success}
            className="border-blue-700 bg-blue-700 text-white enabled:hover:bg-blue-800"
          >
            Save
          </button>
        </div>
      </form>
    </dialog>
  );
}
