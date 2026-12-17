/**
 * 计算 textarea 指定字符位置相对于 textarea 左上角的像素坐标（使用镜像 div 法）。
 * 在单测 miniDom 等无完整布局环境下安全回退。
 */
export interface CaretCoords {
  top: number;
  left: number;
  lineHeight: number;
}

const MIRROR_PROPS = [
  'direction',
  'boxSizing',
  'width',
  'overflowX',
  'overflowY',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'fontStyle',
  'fontVariant',
  'fontWeight',
  'fontStretch',
  'fontSize',
  'lineHeight',
  'fontFamily',
  'textAlign',
  'textTransform',
  'textIndent',
  'letterSpacing',
  'wordSpacing',
  'tabSize',
] as const;

export function getCaretCoordinates(textarea: HTMLTextAreaElement, position: number): CaretCoords {
  const fallback: CaretCoords = { top: 0, left: 0, lineHeight: 22 };
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return fallback;
  }
  try {
    const computed = window.getComputedStyle(textarea);
    const div = document.createElement('div');
    const style = div.style;
    style.whiteSpace = 'pre-wrap';
    style.wordWrap = 'break-word';
    style.overflowWrap = 'break-word';
    style.position = 'absolute';
    style.visibility = 'hidden';
    style.pointerEvents = 'none';
    style.top = '0';
    style.left = '-9999px';

    for (const prop of MIRROR_PROPS) {
      style[prop] = computed[prop];
    }

    div.textContent = textarea.value.slice(0, position);
    const marker = document.createElement('span');
    marker.textContent = textarea.value.slice(position) || '.';
    div.appendChild(marker);
    document.body.appendChild(div);

    const parsedLineHeight = parseFloat(computed.lineHeight);
    const parsedFontSize = parseFloat(computed.fontSize) || 14;
    const lineHeight = Number.isFinite(parsedLineHeight) ? parsedLineHeight : Math.round(parsedFontSize * 1.55);

    const top = marker.offsetTop - textarea.scrollTop;
    const left = marker.offsetLeft - textarea.scrollLeft;

    document.body.removeChild(div);
    return {
      top: Number.isFinite(top) ? top : 0,
      left: Number.isFinite(left) ? left : 0,
      lineHeight,
    };
  } catch {
    return fallback;
  }
}
