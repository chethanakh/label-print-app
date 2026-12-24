import { useId } from "react";
import type { FieldDef } from "../../core/model";

type Props = {
  fields: FieldDef[];
  record: Record<string, string>;
  errors: Record<string, string | null | undefined>;
  onChange: (record: Record<string, string>) => void;
};

export function FieldForm({ fields, record, errors, onChange }: Props) {
  const id = useId();
  return (
    <div className="grid grid-cols-2 gap-2">
      {fields.map(({ key, label, sampleValue }) => (
        <div key={key}>
          <label htmlFor={id + key} className="mb-0.5 block text-xs text-slate-600">
            {label}
          </label>
          <input
            id={id + key}
            value={record[key] ?? ""}
            placeholder={sampleValue}
            aria-invalid={!!errors[key]}
            aria-describedby={errors[key] ? `${id}${key}-error` : undefined}
            onChange={(e) => onChange({ ...record, [key]: e.target.value })}
          />
          {errors[key] && (
            <p id={`${id}${key}-error`} className="mt-0.5 text-xs text-red-700">
              {errors[key]}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}
