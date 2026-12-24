import type { FieldDef } from "./model";

export type Resolved = { ok: true; value: string } | { ok: false; error: string };

/** Checks one field's value. Returns an error message, or null if it is fine. */
export function checkField(field: FieldDef, value: string): string | null {
  const name = field.label || field.key;
  if (value === "") return field.required ? `"${name}" is required` : null;
  if (field.maxLength !== undefined && value.length > field.maxLength)
    return `"${name}" is longer than ${field.maxLength} characters`;
  if (field.pattern !== undefined) {
    let pattern: RegExp;
    try {
      pattern = new RegExp(`^(?:${field.pattern})$`);
    } catch {
      return `"${name}" has an invalid pattern in the template`;
    }
    if (!pattern.test(value)) return `"${name}" does not match the required format`;
  }
  return null;
}

/** Replaces `{{KEY}}` with field values. Record values win over field defaults. */
export function resolveValue(
  text: string,
  fields: FieldDef[],
  record: Record<string, string>,
): Resolved {
  const errors: string[] = [];
  const value = text.replace(/\{\{(.*?)\}\}/g, (_, raw: string) => {
    const key = raw.trim();
    const field = fields.find((f) => f.key === key);
    if (!field) {
      errors.push(`Unknown field "${key}"`);
      return "";
    }
    const v = Object.hasOwn(record, key) ? record[key]! : (field.defaultValue ?? "");
    const error = checkField(field, v);
    if (error) errors.push(error);
    return v;
  });
  return errors.length ? { ok: false, error: errors.join("; ") } : { ok: true, value };
}

export const sampleRecord = (fields: FieldDef[]): Record<string, string> =>
  Object.fromEntries(fields.map((f) => [f.key, f.sampleValue]));
