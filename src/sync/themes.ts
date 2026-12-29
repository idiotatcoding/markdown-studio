import { sha256 } from '../storage/hash';
import { parseTheme, parseThemeFile, serializeTheme, type ThemeFields } from '../themes/format';
import type { DocumentTheme, Sha256 } from '../types';
import { isHash, isRevision, parseObject } from './metadata';
import type { Remote, RemoteFile } from './remote';
import { finishTheme, readThemes, replaceTheme, saveThemeBase, type ThemeBase } from './store';

interface RemoteTheme {
  id: string;
  file: RemoteFile;
  revision: number;
  hash: Sha256 | '';
  /** El archivo se queda en Drive para que los demás dispositivos sepan que se borró. */
  deleted: boolean;
}

const versionOf = ({ revision, hash, deleted, file }: RemoteTheme): string =>
  // Sin datos que se entiendan, cuenta el contenido: pudo cambiarse desde Drive.
  `${revision}/${revision > 0 ? hash : (file.sha256 ?? '')}${deleted ? '/deleted' : ''}`;

function parse(file: RemoteFile): RemoteTheme | null {
  const id = /^([\w-]{1,100})\.theme\.json$/.exec(file.name)?.[1];
  if (!id) return null;
  const { revision, hash, deleted } = parseObject(file.description);
  return isRevision(revision) && revision > 0 && isHash(hash)
    ? { id, file, revision, hash, deleted: deleted === true }
    : { id, file, revision: 0, hash: '', deleted: false };
}

export type ThemePlan =
  | 'none'
  /** Es el mismo en los dos lados: solo falta anotarlo. */
  | 'link'
  | 'upload'
  | 'download'
  | 'delete-here'
  | 'delete-in-drive'
  /** Ya no está en ninguno de los dos. */
  | 'forget'
  /** Cambió en los dos lados: la versión de Drive se queda con el `id` y la de aquí pasa a ser otro tema. */
  | 'keep-both';

/** Editar un tema en un dispositivo gana a borrarlo en otro. */
export function planTheme(
  local: Sha256 | null,
  base: ThemeBase | undefined,
  remote: { version: string; hash: Sha256 | ''; deleted: boolean } | undefined,
): ThemePlan {
  const absent = base ? 'forget' : 'none';
  if (!remote) return local ? 'upload' : absent;
  const changedHere = local !== base?.local;
  const changedThere = remote.version !== base?.remote;
  if (remote.deleted) {
    if (!local) return absent;
    return changedHere ? 'upload' : 'delete-here';
  }
  if (!local) return base && !changedThere ? 'delete-in-drive' : 'download';
  if (local === remote.hash) return base && !changedHere && !changedThere ? 'none' : 'link';
  if (!changedHere) return changedThere ? 'download' : 'none';
  return base && !changedThere ? 'upload' : 'keep-both';
}

const newestFirst = (a: RemoteTheme, b: RemoteTheme): number =>
  b.revision - a.revision ||
  a.file.createdTime.localeCompare(b.file.createdTime) ||
  a.file.id.localeCompare(b.file.id);

interface Context {
  remote: Remote;
  copyName: (name: string) => string;
  /** Algo ha cambiado mientras tanto, o queda algo por subir. */
  repeat: () => void;
  /** Los temas de este dispositivo han cambiado. */
  changed: () => void;
}

export interface ThemeTask {
  id: string;
  versions: RemoteTheme[];
}

export async function listThemes(files: readonly RemoteFile[]): Promise<ThemeTask[]> {
  const { themes, bases } = await readThemes();
  const versions = new Map<string, RemoteTheme[]>();
  for (const theme of files.flatMap((file) => parse(file) ?? [])) {
    versions.set(theme.id, [...(versions.get(theme.id) ?? []), theme]);
  }
  const ids = new Set([...themes.map(({ id }) => id), ...Object.keys(bases), ...versions.keys()]);
  return [...ids].map((id) => ({ id, versions: (versions.get(id) ?? []).sort(newestFirst) }));
}

async function download(remote: Remote, { file }: RemoteTheme): Promise<ThemeFields | null> {
  const fields = await parseThemeFile(await remote.download(file.id));
  return 'error' in fields ? null : fields;
}

/** Para comparar temas sin contar el nombre, que cambia al hacer una copia. */
const lookOf = (fields: ThemeFields): string => JSON.stringify({ ...fields, nombre: '' });

async function isHere(fields: ThemeFields): Promise<boolean> {
  const look = lookOf(fields);
  return (await readThemes()).themes.some((theme) => {
    const known = parseTheme(theme);
    return !('error' in known) && lookOf(known) === look;
  });
}

const hashOf = (fields: ThemeFields): Promise<Sha256> => sha256(JSON.stringify(fields));

export async function syncTheme({ id, versions }: ThemeTask, context: Context): Promise<void> {
  const { remote, copyName, repeat, changed } = context;
  const { themes, bases } = await readThemes();
  const theme = themes.find((other) => other.id === id);
  // Con los datos en el orden de siempre: el mismo tema da el mismo hash en todas partes.
  const fields = theme && parseTheme(theme);
  if (fields && 'error' in fields) return;
  const local = fields ? await hashOf(fields) : null;
  const [main, ...extras] = versions;
  const version = main && versionOf(main);
  let base = bases[id];
  if (main && base?.sending !== undefined && base.sending === version) {
    base = { local: main.hash, remote: version };
  }

  const upload = async (deleted: boolean) => {
    if (main) {
      // Drive no permite condicionar la escritura: se comprueba justo antes que nadie se adelantó.
      const file = await remote.get(main.file.id);
      const current = file && parse(file);
      if (!current || versionOf(current) !== version) {
        repeat();
        return;
      }
    }
    const revision = (main?.revision ?? 0) + 1;
    const hash = local ?? (main?.hash || (await sha256('')));
    const description = JSON.stringify({ revision, hash, ...(deleted ? { deleted } : {}) });
    const text = theme && fields && !deleted ? await serializeTheme({ ...fields, id }) : '{}\n';
    const content = new Blob([text], { type: 'application/json' });
    const sent = `${revision}/${hash}`;
    if (!deleted) await saveThemeBase(id, { ...(base ?? { local: '', remote: '' }), sending: sent });
    if (main) await remote.update(main.file.id, description, content);
    else await remote.create(`${id}.theme.json`, description, content);
    if (theme && !deleted) await finishTheme(theme, { local: hash, remote: sent });
    else await saveThemeBase(id, null);
  };

  const replace = async (next: DocumentTheme | null, nextBase: ThemeBase | null, copy?: DocumentTheme) => {
    if (await replaceTheme(id, theme, next, nextBase, copy)) changed();
    else repeat();
  };

  const step = planTheme(
    local,
    base,
    main && version !== undefined ? { version, hash: main.hash, deleted: main.deleted } : undefined,
  );
  if (step === 'upload') await upload(false);
  else if (step === 'delete-in-drive') await upload(true);
  else if (step === 'forget') await saveThemeBase(id, null);
  else if (step === 'delete-here') await replace(null, null);
  else if (main && version !== undefined && (step === 'download' || step === 'keep-both')) {
    const theirs = await download(remote, main);
    if (!theirs) {
      // El archivo está estropeado: vale el de aquí, si lo hay.
      if (theme) await upload(false);
    } else {
      const next = { ...theirs, id };
      const same = JSON.stringify(theirs) === JSON.stringify(fields);
      const copy =
        theme && step === 'keep-both' && !same
          ? { ...theme, id: crypto.randomUUID(), nombre: copyName(theme.nombre) }
          : undefined;
      await replace(next, { local: await hashOf(theirs), remote: version }, copy);
      if (copy) repeat();
    }
  } else if (theme && local && version !== undefined && step === 'link') {
    await finishTheme(theme, { local, remote: version });
  }

  // Dos dispositivos pudieron subir el mismo a la vez: lo distinto se conserva como otro tema.
  for (const extra of extras) {
    const other = extra.deleted || extra.hash === main?.hash ? null : await download(remote, extra);
    if (other && !(await isHere(other))) {
      const copy = { ...other, id: crypto.randomUUID(), nombre: copyName(other.nombre) };
      await replaceTheme(copy.id, undefined, copy, null);
      changed();
      repeat();
    }
    await remote.trash(extra.file.id);
  }
}
