/** SVG transform for `d` quarter turns about the centre of a 100x100 cell. */
export const turn = (d: number): string => `rotate(${d * 90} 50 50)`;
