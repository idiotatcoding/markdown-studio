import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

const KB = 1000;
export const LIMITS = { initial: 250 * KB, total: 900 * KB };

/** KaTeX y Mermaid quedan fuera del total, junto con lo que solo se alcance a través de ellos. */
const EXCLUDED = /node_modules\/(katex|mermaid|@mermaid-js)\//;

/** Archivos alcanzables desde las entradas del manifest de Vite. */
function reach(manifest, { dynamic, excluded = true }) {
  const files = new Set();
  const seen = new Set();
  const visit = (key) => {
    const chunk = manifest[key];
    if (!chunk || seen.has(key)) return;
    seen.add(key);
    if (excluded && EXCLUDED.test(chunk.src ?? key)) return;
    files.add(chunk.file);
    for (const css of chunk.css ?? []) files.add(css);
    for (const next of chunk.imports ?? []) visit(next);
    if (dynamic) for (const next of chunk.dynamicImports ?? []) visit(next);
  };
  const entries = Object.keys(manifest).filter((key) => manifest[key].isEntry);
  if (entries.length === 0) throw new Error('El manifest no tiene ninguna entrada');
  entries.forEach(visit);
  return files;
}

/** Entrada y todo lo que importa de forma estática. */
export function initialFiles(manifest) {
  return [...reach(manifest, { dynamic: false, excluded: false })];
}

/**
 * Parte de lo que hay en disco, porque los workers no figuran en el manifest,
 * y descuenta solo lo exclusivo de KaTeX y Mermaid.
 */
export function totalFiles(manifest, onDisk) {
  const counted = reach(manifest, { dynamic: true });
  const all = reach(manifest, { dynamic: true, excluded: false });
  return onDisk.filter((file) => counted.has(file) || !all.has(file));
}

function main() {
  const dist = 'dist';
  const manifest = JSON.parse(readFileSync(join(dist, '.vite/manifest.json'), 'utf8'));
  const size = (file) => gzipSync(readFileSync(join(dist, file)), { level: 9 }).length;
  let failed = false;

  // `sw.js` está en la raíz: un service worker solo controla lo que cuelga de su carpeta.
  const onDisk = [...readdirSync(join(dist, 'assets')).map((file) => `assets/${file}`), 'sw.js'];

  for (const [name, files] of [
    ['initial', initialFiles(manifest)],
    ['total', totalFiles(manifest, onDisk)],
  ]) {
    const sizes = files.filter((file) => /\.(js|css)$/.test(file)).map((file) => [file, size(file)]);
    const sum = sizes.reduce((acc, [, bytes]) => acc + bytes, 0);
    const ok = sum <= LIMITS[name];
    failed ||= !ok;
    console.log(
      `${ok ? 'OK' : 'EXCEDIDO'} ${name}: ${(sum / KB).toFixed(1)} KB gzip de ${LIMITS[name] / KB} KB`,
    );
    for (const [file, bytes] of sizes.sort((a, b) => b[1] - a[1])) {
      console.log(`  ${(bytes / KB).toFixed(1).padStart(6)} KB  ${file}`);
    }
  }
  if (failed) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
