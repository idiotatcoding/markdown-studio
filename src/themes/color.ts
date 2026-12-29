type Rgb = readonly [red: number, green: number, blue: number];

const NUMBER = String.raw`([+-]?(?:\d+\.?\d*|\.\d+))`;
const SEPARATOR = String.raw`(?:\s*,\s*|\s+)`;
const RGB = new RegExp(
  String.raw`^rgb\(\s*${NUMBER}(%?)${SEPARATOR}${NUMBER}(%?)${SEPARATOR}${NUMBER}(%?)\s*\)$`,
  'i',
);
const HSL = new RegExp(
  String.raw`^hsl\(\s*${NUMBER}(?:deg)?${SEPARATOR}${NUMBER}%${SEPARATOR}${NUMBER}%\s*\)$`,
  'i',
);

const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value));
const toHex = (rgb: Rgb): string =>
  `#${rgb.map((value) => Math.round(value).toString(16).padStart(2, '0')).join('')}`;

const fromHex = (hex: string): Rgb => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

function fromHsl(hue: number, saturation: number, lightness: number): Rgb {
  const s = clamp(saturation, 100) / 100;
  const l = clamp(lightness, 100) / 100;
  const channel = (offset: number) => {
    const k = (((offset + hue / 30) % 12) + 12) % 12;
    return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [channel(0), channel(8), channel(4)];
}

/**
 * Convierte `hex`, `rgb()` o `hsl()` a `#rrggbb`, o devuelve null. Solo admite colores opacos: con
 * transparencia no se podría calcular el contraste.
 */
export function parseColor(raw: string): string | null {
  // Ningún color válido es tan largo, y las expresiones trabajan sobre texto ajeno.
  if (raw.length > 100) return null;
  const text = raw.trim();
  if (/^#[\da-f]{6}$/i.test(text)) return text.toLowerCase();
  if (/^#[\da-f]{3}$/i.test(text)) return text.toLowerCase().replace(/[\da-f]/g, '$&$&');
  const rgb = RGB.exec(text);
  if (rgb) {
    const channel = (at: number) => clamp(rgb[at + 1] ? (Number(rgb[at]) * 255) / 100 : Number(rgb[at]), 255);
    return toHex([channel(1), channel(3), channel(5)]);
  }
  const hsl = HSL.exec(text);
  return hsl ? toHex(fromHsl(Number(hsl[1]), Number(hsl[2]), Number(hsl[3]))) : null;
}

function luminance(hex: string): number {
  const [red, green, blue] = fromHex(hex).map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as unknown as Rgb;
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** Contraste de WCAG entre dos colores `#rrggbb`: de 1 a 21. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** ¿Contrasta más el blanco que el negro sobre este fondo? */
export const isDark = (hex: string): boolean => contrast(hex, '#ffffff') > contrast(hex, '#000000');

/** `amount` de 0 (solo `a`) a 1 (solo `b`). */
export function mix(a: string, b: string, amount: number): string {
  const other = fromHex(b);
  return toHex(
    fromHex(a).map((value, at) => value + ((other[at] ?? 0) - value) * amount) as unknown as Rgb,
  );
}

/** Acerca el color al negro o al blanco lo justo para que se lea sobre el fondo. */
export function readable(color: string, background: string, ratio = 4.5): string {
  const target = isDark(background) ? '#ffffff' : '#000000';
  let result = color;
  for (let step = 1; step <= 20 && contrast(result, background) < ratio; step++) {
    result = mix(color, target, step / 20);
  }
  return result;
}
