import { formatDate } from '@/lib/date';

type ChartFilters = {
  month: string;
  status: string;
  origin?: string;
};

type DownloadChartPngOptions = {
  svg: SVGSVGElement;
  title: string;
  subtitle: string;
  filtersText: string;
  footerNote: string;
  filename: string;
  scale?: number;
};

const STYLE_PROPERTIES = ['fill', 'stroke', 'stroke-width', 'font-family', 'font-size', 'font-weight', 'text-anchor', 'opacity'];

export function buildChartFiltersText({ month, status, origin = 'Semua' }: ChartFilters): string {
  const displayStatus = status === 'Semua status' ? 'Semua' : status;
  const displayOrigin = origin === 'Semua origin' ? 'Semua' : origin;
  return `Bulan: ${month} | Status: ${displayStatus} | Origin: ${displayOrigin}`;
}

export function buildChartFilename(slug: string, date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${slug}_${year}-${month}-${day}.png`;
}

function wrapText(context: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';

  words.forEach((word) => {
    const candidate = line ? `${line} ${word}` : word;
    if (line && context.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  });

  if (line) lines.push(line);
  return lines;
}

function inlineComputedStyles(source: SVGSVGElement, clone: SVGSVGElement): void {
  const sourceNodes = [source, ...Array.from(source.querySelectorAll<SVGElement>('*'))];
  const cloneNodes = [clone, ...Array.from(clone.querySelectorAll<SVGElement>('*'))];

  sourceNodes.forEach((sourceNode, index) => {
    const computed = getComputedStyle(sourceNode);
    const cloneNode = cloneNodes[index];
    STYLE_PROPERTIES.forEach((property) => {
      const value = computed.getPropertyValue(property);
      if (value) cloneNode.style.setProperty(property, value);
    });
  });
}

function loadImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not render the chart SVG as an image.'));
    image.src = source;
  });
}

export async function renderChartToPngBytes({
  svg,
  title,
  subtitle,
  filtersText,
  footerNote,
  scale = 2,
}: DownloadChartPngOptions): Promise<Uint8Array> {
  await document.fonts.ready;

  const bounds = svg.getBoundingClientRect();
  const viewBox = svg.viewBox.baseVal;
  const width = Math.ceil(bounds.width || viewBox.width);
  const height = Math.ceil(bounds.height || viewBox.height);
  if (!width || !height) throw new Error('The chart has no renderable dimensions.');

  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  inlineComputedStyles(svg, clone);

  const markup = new XMLSerializer().serializeToString(clone);
  const svgUrl = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml;charset=utf-8' }));
  let image: HTMLImageElement;
  try {
    image = await loadImage(svgUrl);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not create a canvas context for the chart image.');

  const fontFamily = getComputedStyle(document.documentElement).getPropertyValue('--font-sans').trim() || 'sans-serif';
  const contentWidth = width;
  const textWidth = Math.max(1, contentWidth - 40);
  context.font = `600 18px ${fontFamily}`;
  const titleLines = wrapText(context, title, textWidth);
  context.font = `400 13px ${fontFamily}`;
  const subtitleLines = wrapText(context, subtitle, textWidth);
  context.font = `400 12px ${fontFamily}`;
  const filterLines = wrapText(context, filtersText, textWidth);
  const headerHeight = 18 + titleLines.length * 22 + subtitleLines.length * 18 + filterLines.length * 17 + 14;
  const footerHeight = 36;

  canvas.width = width * scale;
  canvas.height = (headerHeight + height + footerHeight) * scale;
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.fillStyle = '#FFFFFF';
  context.fillRect(0, 0, width, headerHeight + height + footerHeight);

  let y = 22;
  context.fillStyle = '#023664';
  context.font = `600 18px ${fontFamily}`;
  titleLines.forEach((line) => {
    context.fillText(line, 20, y);
    y += 22;
  });
  context.fillStyle = '#506273';
  context.font = `400 13px ${fontFamily}`;
  subtitleLines.forEach((line) => {
    context.fillText(line, 20, y);
    y += 18;
  });
  context.font = `400 12px ${fontFamily}`;
  filterLines.forEach((line) => {
    context.fillText(line, 20, y);
    y += 17;
  });

  context.drawImage(image, 0, headerHeight, width, height);

  const footerTop = headerHeight + height;
  context.strokeStyle = '#E5EAF0';
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(20, footerTop + 1);
  context.lineTo(width - 20, footerTop + 1);
  context.stroke();
  context.fillStyle = '#687785';
  context.font = `400 11px ${fontFamily}`;
  const footerText = footerNote ? `${formatDate(new Date().toISOString())} · ${footerNote}` : formatDate(new Date().toISOString());
  context.fillText(footerText, 20, footerTop + 23);

  const png = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not encode the chart canvas as PNG.'));
    }, 'image/png');
  });

  return new Uint8Array(await png.arrayBuffer());
}

export async function downloadChartPng(options: DownloadChartPngOptions): Promise<void> {
  const png = await renderChartToPngBytes(options);
  const blob = new Blob([png], { type: 'image/png' });
  const pngUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = pngUrl;
  link.download = options.filename;
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(pngUrl), 0);
}
