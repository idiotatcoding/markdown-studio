import { findFrontmatter } from '../frontmatter/block';
import { parseProperties } from '../frontmatter/yaml';
import type { Locale } from '../types';

export const COVER_FIELDS = [
  'title',
  'subtitle',
  'author',
  'subject',
  'course',
  'institution',
  'date',
] as const;
export type Cover = Record<(typeof COVER_FIELDS)[number], string>;

/** Nombres de cada dato en las propiedades, sin tildes ni mayúsculas. */
const NAMES: Record<keyof Cover, readonly string[]> = {
  title: ['title', 'titulo'],
  subtitle: ['subtitle', 'subtitulo'],
  author: ['author', 'authors', 'autor', 'autora', 'autores', 'autoria'],
  subject: ['subject', 'asignatura', 'materia', 'modulo'],
  course: ['course', 'curso', 'grupo', 'group'],
  institution: ['institution', 'school', 'centro', 'instituto', 'colegio', 'universidad'],
  date: ['date', 'fecha'],
};

const plain = (key: string): string => key.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function text(value: unknown): string {
  if (Array.isArray(value)) return value.map(text).filter(Boolean).join(', ');
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
}

/** `2026-12-30` se escribe como en una portada; lo demás se deja como está. */
function longDate(value: string, locale: Locale): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(date);
}

/** Primer encabezado de nivel 1, sin las marcas más corrientes. */
export function firstTitle(markdown: string): string {
  const body = markdown.slice(findFrontmatter(markdown)?.end ?? 0);
  const title = /^#[ \t]+(.+?)[ \t]*#*$/m.exec(body.replace(/^(`{3,}|~{3,})[\s\S]*?^\1/gm, ''))?.[1];
  return (title ?? '').replace(/[*_`~]/g, '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').trim();
}

/** Datos de la portada que hay en las propiedades del documento. */
export function readCover(markdown: string, locale: Locale): Cover {
  const parsed = parseProperties(findFrontmatter(markdown)?.yaml ?? '');
  const properties = parsed.ok ? parsed.properties : [];
  const values = new Map(properties.map(({ key, value }) => [plain(key), text(value)]));
  const read = (field: keyof Cover) =>
    NAMES[field].map((name) => values.get(name)).find(Boolean) ?? '';
  return {
    title: read('title') || firstTitle(markdown),
    subtitle: read('subtitle'),
    author: read('author'),
    subject: read('subject'),
    course: read('course'),
    institution: read('institution'),
    date: longDate(read('date'), locale),
  };
}
