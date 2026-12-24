// Nine elements per character, bar first, alternating bar/space. 1 = wide.
const PATTERNS: Record<string, string> = {
  "0": "000110100", "1": "100100001", "2": "001100001", "3": "101100000",
  "4": "000110001", "5": "100110000", "6": "001110000", "7": "000100101",
  "8": "100100100", "9": "001100100", A: "100001001", B: "001001001",
  C: "101001000", D: "000011001", E: "100011000", F: "001011000",
  G: "000001101", H: "100001100", I: "001001100", J: "000011100",
  K: "100000011", L: "001000011", M: "101000010", N: "000010011",
  O: "100010010", P: "001010010", Q: "000000111", R: "100000110",
  S: "001000110", T: "000010110", U: "110000001", V: "011000001",
  W: "111000000", X: "010010001", Y: "110010000", Z: "011010000",
  "-": "010000101", ".": "110000100", " ": "011000100", $: "010101000",
  "/": "010100010", "+": "010001010", "%": "000101010", "*": "010010100",
};

export const isCode39 = (value: string): boolean => /^[0-9A-Z \-.$/+%]+$/.test(value);

/**
 * TSPL2 printers treat code type "39" as full ASCII, where these four characters
 * are shift codes. They may print wider, or scan differently, than expected.
 */
export const hasCode39ShiftChars = (value: string): boolean => /[$/+%]/.test(value);

export const code39Width = (length: number, narrow: number, wide: number): number =>
  (length + 2) * (6 * narrow + 3 * wide) + (length + 1) * narrow;

export const isCode39Ratio = (narrow: number, wide: number): boolean =>
  wide === 2 * narrow || wide === 3 * narrow || 2 * wide === 5 * narrow;

/** Element widths in dots, bar first, alternating bar/space, with start and stop. */
export function code39Runs(value: string, narrow: number, wide: number): number[] {
  if (!isCode39(value)) throw new Error("Value cannot be encoded as Code 39");
  const runs: number[] = [];
  for (const char of `*${value}*`) {
    if (runs.length) runs.push(narrow);
    for (const bit of PATTERNS[char]!) runs.push(bit === "1" ? wide : narrow);
  }
  return runs;
}
