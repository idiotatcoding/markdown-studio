import type { DocumentStats } from '../types';

const WORD = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;
const WORDS_PER_MINUTE = 200;

export function computeStats(text: string): DocumentStats {
  const words = text.match(WORD)?.length ?? 0;
  let characters = 0;
  // Por puntos de código: un carácter fuera del plano básico cuenta como uno.
  for (let i = 0; i < text.length; i += (text.codePointAt(i) ?? 0) > 0xffff ? 2 : 1) characters++;
  return { words, characters, readingMinutes: Math.ceil(words / WORDS_PER_MINUTE) };
}
