export const toDots = (mm: number, dpi: number): number => Math.round((mm * dpi) / 25.4);
export const toMm = (dots: number, dpi: number): number => (dots * 25.4) / dpi;
