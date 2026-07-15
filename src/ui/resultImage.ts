// 結算分享圖：以 Canvas 繪製結算卡（不引外部套件、離線可用），
// 行動端走 Web Share API，桌面 fallback 下載 PNG。

export interface ImageLine {
  left: string;
  right?: string;
  kind?: 'title' | 'section' | 'normal' | 'total' | 'pos' | 'neg' | 'muted';
}

const STYLE = {
  width: 520,
  padX: 26,
  bg: '#0f1a14',
  card: '#16241c',
  border: '#3a5a48',
  text: '#e8f0ea',
  dim: '#9db3a6',
  accent: '#4fc38a',
  danger: '#e06c5f',
} as const;

function lineFont(kind: ImageLine['kind']): { font: string; height: number; color: string } {
  switch (kind) {
    case 'title':
      return { font: 'bold 26px -apple-system, "PingFang TC", sans-serif', height: 44, color: STYLE.text };
    case 'section':
      return { font: 'bold 17px -apple-system, "PingFang TC", sans-serif', height: 36, color: STYLE.dim };
    case 'total':
      return { font: 'bold 21px -apple-system, "PingFang TC", sans-serif', height: 40, color: STYLE.accent };
    case 'muted':
      return { font: '14px -apple-system, "PingFang TC", sans-serif', height: 26, color: STYLE.dim };
    default:
      return { font: '17px -apple-system, "PingFang TC", sans-serif', height: 30, color: STYLE.text };
  }
}

export function renderResultImage(lines: ImageLine[]): HTMLCanvasElement {
  const scale = 2; // retina
  const height = lines.reduce((h, l) => h + lineFont(l.kind).height, 0) + 56;
  const canvas = document.createElement('canvas');
  canvas.width = STYLE.width * scale;
  canvas.height = height * scale;
  const g = canvas.getContext('2d')!;
  g.scale(scale, scale);

  g.fillStyle = STYLE.bg;
  g.fillRect(0, 0, STYLE.width, height);
  g.fillStyle = STYLE.card;
  g.strokeStyle = STYLE.border;
  g.lineWidth = 1.5;
  g.beginPath();
  g.roundRect(10, 10, STYLE.width - 20, height - 20, 14);
  g.fill();
  g.stroke();

  let y = 28;
  for (const line of lines) {
    const { font, height: lh, color } = lineFont(line.kind);
    g.font = font;
    g.textBaseline = 'middle';
    const midY = y + lh / 2;
    g.fillStyle = line.kind === 'pos' ? STYLE.accent : line.kind === 'neg' ? STYLE.danger : color;
    g.textAlign = 'left';
    g.fillText(line.left, STYLE.padX, midY);
    if (line.right !== undefined) {
      g.textAlign = 'right';
      g.fillText(line.right, STYLE.width - STYLE.padX, midY);
    }
    y += lh;
  }
  return canvas;
}

export async function shareCanvas(canvas: HTMLCanvasElement, filename: string): Promise<void> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return;
  const file = new File([blob], filename, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      // 使用者取消分享 → 尊重取消，不再強塞下載；其他失敗才 fallback 下載
      if (e instanceof DOMException && e.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
