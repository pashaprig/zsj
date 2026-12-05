/** One non-empty paragraph of a Word document, as the split proposal reads it. */
export type Paragraph = {
  text: string;
  styleId: string;
  styleName: string;
  outlineLevel: number | null;
  bold: boolean;
  allCaps: boolean;
  /** Points (w:sz is half-points). */
  fontSize: number | null;
  inTable: boolean;
};
