import { cleanTags } from '../documents/model';
import type { MarkdownDocument } from '../types';
import { findFrontmatter } from './block';
import { addProperty, parseProperties, type Scalar, setProperty } from './yaml';

type DocumentData = Pick<MarkdownDocument, 'etiquetas' | 'favorito'>;

/** Los nombres que entienden otros programas, como Obsidian. */
const TAGS = 'tags';
const FAVORITE = 'favorite';

/** Valores de primer nivel, o null si el YAML no se puede leer. */
function valuesIn(yaml: string): Map<string, unknown> | null {
  const parsed = parseProperties(yaml);
  return parsed.ok ? new Map(parsed.properties.map(({ key, value }) => [key, value])) : null;
}

function tagsIn(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((tag) => ['string', 'number'].includes(typeof tag)).map(String);
  }
  return typeof value === 'string' ? value.split(',') : [];
}

/** Etiquetas y favorito escritos en las propiedades de un documento. */
export function readDocumentData(text: string): DocumentData {
  const block = findFrontmatter(text);
  const values = block && valuesIn(block.yaml);
  return {
    etiquetas: cleanTags(tagsIn(values?.get(TAGS))),
    favorito: values?.get(FAVORITE) === true,
  };
}

/**
 * Añade las etiquetas y el favorito a las propiedades, sin tocar las demás. Las etiquetas que ya
 * estaban escritas se quedan. Si las propiedades no se pueden leer, el texto no cambia.
 */
export function writeDocumentData(text: string, { etiquetas, favorito }: DocumentData): string {
  const block = findFrontmatter(text);
  const before = block?.yaml ?? '';
  const values = valuesIn(before);
  if (!values) return text;
  const write = (yaml: string, key: string, value: Scalar | Scalar[]) =>
    (values.has(key)
      ? setProperty(yaml, key, value)
      : // El JSON es también YAML.
        addProperty(yaml, key, JSON.stringify(value))) ?? yaml;

  const written = tagsIn(values.get(TAGS));
  const tags = cleanTags([...written, ...etiquetas]);
  let yaml = before;
  if (tags.length > cleanTags(written).length) yaml = write(yaml, TAGS, tags);
  if (favorito !== (values.get(FAVORITE) === true)) yaml = write(yaml, FAVORITE, favorito);
  if (yaml === before) return text;
  if (!block) return `---\n${yaml}\n---\n\n${text}`;
  const close = text.startsWith('\n', block.to) ? '' : '\n';
  return text.slice(0, block.from) + yaml + close + text.slice(block.to);
}
