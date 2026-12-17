/**
 * 将 Electron accelerator 字符串格式化为平台友好的快捷键展示文案。
 */
export function formatAccelerator(accelerator: string, isMac?: boolean): string {
  const mac = isMac ?? (typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform || ''));
  const parts = accelerator
    .split('+')
    .map(p => p.trim())
    .filter(Boolean);

  if (mac) {
    return parts
      .map(part => {
        switch (part) {
          case 'CommandOrControl':
          case 'Command':
          case 'Meta':
            return '⌘';
          case 'Control':
          case 'Ctrl':
            return '⌃';
          case 'Alt':
          case 'Option':
            return '⌥';
          case 'Shift':
            return '⇧';
          default:
            return part.length === 1 ? part.toUpperCase() : part;
        }
      })
      .join(' ');
  }

  return parts
    .map(part => {
      switch (part) {
        case 'CommandOrControl':
        case 'Control':
        case 'Ctrl':
          return 'Ctrl';
        case 'Command':
        case 'Meta':
          return 'Win';
        case 'Option':
          return 'Alt';
        default:
          return part.length === 1 ? part.toUpperCase() : part;
      }
    })
    .join(' + ');
}
