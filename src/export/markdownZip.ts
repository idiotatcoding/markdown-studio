import { uniqueName } from '../documents/model';
import { imageExtension } from '../documents/images';
import { writeDocumentData } from '../frontmatter/documentData';
import { getAsset } from '../storage/assets';
import { createZip, type ZipSource } from '../storage/zip';
import type { MarkdownDocument } from '../types';
import { safeFileName } from '../ui/download';

const IMAGES = 'assets';
const REFERENCE = /asset:([\w-]+)/g;

type Exported = Pick<MarkdownDocument, 'nombre' | 'carpeta' | 'contenido' | 'modificado'> &
  Partial<Pick<MarkdownDocument, 'etiquetas' | 'favorito'>>;

/**
 * Los documentos en sus carpetas y las imágenes que usan en `assets`, con rutas relativas: se ve
 * igual en otro editor y se puede volver a importar. Las etiquetas y el favorito, si se dan, van en las
 * propiedades de cada uno.
 */
export async function markdownZip(
  docs: readonly Exported[],
): Promise<{ file: Blob; missingImages: number }> {
  const used = new Set(docs.flatMap(({ contenido }) => idsIn(contenido)));
  const paths = new Map<string, string>();
  for (const id of used) {
    const asset = await getAsset(id);
    if (!asset) continue;
    const name = safeFileName(asset.nombre.replace(/\.\w+$/, '')).slice(0, 60);
    paths.set(id, `${IMAGES}/${name}-${id.slice(0, 8)}.${imageExtension(asset)}`);
  }

  async function* sources(): AsyncGenerator<ZipSource> {
    const taken = new Map<string, string[]>();
    for (const doc of docs) {
      const { nombre, carpeta, modificado, etiquetas, favorito = false } = doc;
      const folders = carpeta.split('/').filter(Boolean).map(safeFileName);
      const folder = folders.map((part) => `${part}/`).join('');
      const siblings = taken.get(folder.toLowerCase()) ?? [];
      const name = uniqueName(safeFileName(nombre), siblings);
      taken.set(folder.toLowerCase(), [...siblings, name]);
      const contenido = etiquetas ? writeDocumentData(doc.contenido, { etiquetas, favorito }) : doc.contenido;
      const content = contenido.replace(REFERENCE, (whole, id: string) => {
        const path = paths.get(id);
        if (!path) return whole;
        // Los paréntesis cortarían el enlace.
        const url = encodeURI(path).replace(/[()#?]/g, (char) => `%${char.charCodeAt(0).toString(16)}`);
        return '../'.repeat(folders.length) + url;
      });
      yield { name: `${folder}${name}.md`, modified: modificado, content };
    }
    for (const [id, name] of paths) {
      const asset = await getAsset(id);
      if (asset) yield { name, modified: asset.creado, content: asset.data };
    }
  }
  return { file: await createZip(sources()), missingImages: used.size - paths.size };
}

const idsIn = (text: string): string[] => [...text.matchAll(REFERENCE)].map(([, id = '']) => id);
