import type { FieldDef } from "../../core/model";
import type { Entry } from "../../shared/ipc";

type Props = { fields: FieldDef[]; entries: Entry[]; onPick: (values: Record<string, string>) => void };

/** Values used before with this label, newest first. */
export function EntryList({ fields, entries, onPick }: Props) {
  return (
    <section aria-labelledby="entries-title">
      <h2 id="entries-title" className="font-semibold">
        Previous entries
      </h2>
      {entries.length === 0 ? (
        <p className="mt-1 text-slate-600">Values are saved here when you print or export.</p>
      ) : (
        <>
          <p className="mt-1 mb-2 text-slate-600">Click one to use its values again.</p>
          <ul className="max-h-72 space-y-1 overflow-y-auto">
            {entries.map((entry) => (
              <li key={entry.usedAt + JSON.stringify(entry.values)}>
                <button className="w-full text-left font-normal" onClick={() => onPick(entry.values)}>
                  <span className="block text-xs text-slate-600">
                    Used {new Date(entry.usedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
                  </span>
                  <span className="flex flex-wrap gap-x-3">
                    {fields.map(({ key, label }) => (
                      <span key={key}>
                        <span className="text-slate-600">{label.replace(/ \(.*\)$/, "")}</span> {entry.values[key]}
                      </span>
                    ))}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
