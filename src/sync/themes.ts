import { sha256 } from '../storage/hash';
import { isHash, isRevision, parseObject } from '../storage/validate';
import { parseTheme, parseThemeFile, serializeTheme, type ThemeFields } from '../themes/format';
import type { DocumentTheme, Sha256 } from '../types';
import type { Remote, RemoteFile } from './remote';
import { finishTheme, readThemes, replaceTheme, saveThemeBase, type ThemeBase } from './themeStore';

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

type ThemePlan =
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
function planTheme(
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

/** Lo que hay aquí de un tema, en el orden de siempre: el mismo da el mismo hash en todas partes. */
interface LocalTheme {
  theme: DocumentTheme;
  fields: ThemeFields;
  hash: Sha256;
}

/** Un tema mientras se sincroniza. */
class ThemeSync {
  private readonly version: string | undefined;

  constructor(
    private readonly id: string,
    private readonly local: LocalTheme | null,
    private readonly main: RemoteTheme | undefined,
    private readonly base: ThemeBase | undefined,
    private readonly context: Context,
  ) {
    this.version = main && versionOf(main);
  }

  async run(): Promise<void> {
    const { id, local, main, version } = this;
    const step = planTheme(
      local?.hash ?? null,
      this.base,
      main && version !== undefined ? { version, hash: main.hash, deleted: main.deleted } : undefined,
    );
    switch (step) {
      case 'none':
        return;
      case 'link':
        if (local && version !== undefined) {
          await finishTheme(local.theme, { local: local.hash, remote: version });
        }
        return;
      case 'upload':
        await this.upload(false);
        return;
      case 'delete-in-drive':
        await this.upload(true);
        return;
      case 'forget':
        await saveThemeBase(id, null);
        return;
      case 'delete-here':
        await this.replace(null, null);
        return;
      case 'download':
      case 'keep-both':
        await this.take(step === 'keep-both');
    }
  }

  /** ¿Sigue en Drive la versión que se leyó? */
  private async isCurrent({ file }: RemoteTheme): Promise<boolean> {
    const latest = await this.context.remote.get(file.id);
    const theme = latest && parse(latest);
    return theme !== null && versionOf(theme) === this.version;
  }

  private async upload(deleted: boolean): Promise<void> {
    const { id, local, main, base } = this;
    const { remote, repeat } = this.context;
    // Drive no permite condicionar la escritura: se comprueba justo antes que nadie se adelantó.
    if (main && !(await this.isCurrent(main))) {
      repeat();
      return;
    }
    const revision = (main?.revision ?? 0) + 1;
    const hash = local?.hash ?? (main?.hash || (await sha256('')));
    const description = JSON.stringify({ revision, hash, ...(deleted ? { deleted } : {}) });
    const text = local && !deleted ? await serializeTheme({ ...local.fields, id }) : '{}\n';
    const content = new Blob([text], { type: 'application/json' });
    const sent = `${revision}/${hash}`;
    if (!deleted) await saveThemeBase(id, { ...(base ?? { local: '', remote: '' }), sending: sent });
    if (main) await remote.update(main.file.id, description, content);
    else await remote.create(`${id}.theme.json`, description, content);
    if (local && !deleted) await finishTheme(local.theme, { local: hash, remote: sent });
    else await saveThemeBase(id, null);
  }

  private async replace(
    next: DocumentTheme | null,
    base: ThemeBase | null,
    copy?: DocumentTheme,
  ): Promise<void> {
    const { changed, repeat } = this.context;
    if (await replaceTheme(this.id, { expected: this.local?.theme, next, base, copy })) changed();
    else repeat();
  }

  /** Deja aquí la versión de Drive. `keepBoth`: lo que había aquí se conserva como otro tema. */
  private async take(keepBoth: boolean): Promise<void> {
    const { id, local, main, version } = this;
    const { remote, copyName, repeat } = this.context;
    if (!main || version === undefined) return;
    const theirs = await download(remote, main);
    if (!theirs) {
      // El archivo está estropeado: vale el de aquí, si lo hay.
      if (local) await this.upload(false);
      return;
    }
    const same = JSON.stringify(theirs) === JSON.stringify(local?.fields);
    const copy =
      local && keepBoth && !same
        ? { ...local.theme, id: crypto.randomUUID(), nombre: copyName(local.theme.nombre) }
        : undefined;
    await this.replace({ ...theirs, id }, { local: await hashOf(theirs), remote: version }, copy);
    if (copy) repeat();
  }
}

/** Dos dispositivos pudieron subir el mismo a la vez: lo distinto se conserva como otro tema. */
async function dropExtra(
  extra: RemoteTheme,
  main: RemoteTheme | undefined,
  { remote, copyName, changed, repeat }: Context,
): Promise<void> {
  const other = extra.deleted || extra.hash === main?.hash ? null : await download(remote, extra);
  if (other && !(await isHere(other))) {
    const copy = { ...other, id: crypto.randomUUID(), nombre: copyName(other.nombre) };
    await replaceTheme(copy.id, { expected: undefined, next: copy, base: null });
    changed();
    repeat();
  }
  await remote.trash(extra.file.id);
}

export async function syncTheme({ id, versions }: ThemeTask, context: Context): Promise<void> {
  const { themes, bases } = await readThemes();
  const theme = themes.find((other) => other.id === id);
  const fields = theme && parseTheme(theme);
  if (fields && 'error' in fields) return;
  const local = theme && fields ? { theme, fields, hash: await hashOf(fields) } : null;
  const [main, ...extras] = versions;
  let base = bases[id];
  // La subida que se cortó sí llegó.
  if (main && base?.sending !== undefined && base.sending === versionOf(main)) {
    base = { local: main.hash, remote: versionOf(main) };
  }
  await new ThemeSync(id, local, main, base, context).run();
  for (const extra of extras) await dropExtra(extra, main, context);
}
