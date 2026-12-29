import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Pictogramas, banderas y selector de emoji. Se permiten los símbolos legales de texto.
const EMOJI = /(?![\u00a9\u00ae\u2122])[\p{Extended_Pictographic}\p{Regional_Indicator}\ufe0f\u20e3]/u;
const BINARY = /\.(png|jpe?g|webp|ico|woff2?)$/i;

export function findEmojis(text) {
  return text.split('\n').flatMap((line, index) => (EMOJI.test(line) ? [index + 1] : []));
}

function main() {
  const files = execFileSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    { encoding: 'utf8' },
  )
    .split('\0')
    .filter((file) => file && !BINARY.test(file));
  const hits = files.flatMap((file) =>
    findEmojis(readFileSync(file, 'utf8')).map((line) => `${file}:${line}`),
  );
  if (hits.length > 0) {
    console.error(`Emojis encontrados:\n${hits.join('\n')}`);
    process.exitCode = 1;
  } else {
    console.log(`OK: sin emojis en ${files.length} archivos`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
