export interface TextareaAutoHeightInput {
  scrollHeight: number;
  lineHeight: number;
  paddingY: number;
  borderY?: number;
  minLines?: number;
  maxLines?: number;
}

export interface TextareaAutoHeightResult {
  heightPx: number;
  minHeightPx: number;
  maxHeightPx: number;
  scrollable: boolean;
}

export function computeTextareaAutoHeight({
  scrollHeight,
  lineHeight,
  paddingY,
  borderY = 2,
  minLines = 1,
  maxLines = 3,
}: TextareaAutoHeightInput): TextareaAutoHeightResult {
  const safeLineHeight = Number.isFinite(lineHeight) && lineHeight > 0 ? lineHeight : 20;
  const safePaddingY = Number.isFinite(paddingY) && paddingY >= 0 ? paddingY : 20;
  const safeBorderY = Number.isFinite(borderY) && borderY >= 0 ? borderY : 2;
  const safeMinLines = Math.max(1, Math.floor(minLines));
  const safeMaxLines = Math.max(safeMinLines, Math.floor(maxLines));

  const minHeightPx = Math.ceil(safeLineHeight * safeMinLines + safePaddingY + safeBorderY);
  const maxHeightPx = Math.ceil(safeLineHeight * safeMaxLines + safePaddingY + safeBorderY);
  const measuredHeight = Math.ceil((Number.isFinite(scrollHeight) ? scrollHeight : 0) + safeBorderY);
  const contentHeight = Math.max(minHeightPx, measuredHeight);

  // Small 1px tolerance prevents sub-pixel rounding from triggering an unnecessary scrollbar at exactly 3 lines.
  const scrollable = contentHeight > maxHeightPx + 1;

  return {
    heightPx: scrollable ? maxHeightPx : contentHeight,
    minHeightPx,
    maxHeightPx,
    scrollable,
  };
}
