import { beforeEach, describe, expect, it } from 'vitest';
import {
  createSnapshot,
  getAllDocuments,
  getDocument,
  getSnapshots,
  patchDocument,
  purgeDocuments,
  saveText,
} from '../documents/repository';
import { summarize } from '../documents/model';
import { markPending, read, write } from '../storage/database';
import { sha256 } from '../storage/hash';
import { saveSettings } from '../sync/controller';
import { driveSettings } from '../sync/state';
import { clearDatabase, DAY, seed } from '../test/database';
import { saveTheme } from '../themes/actions';
import { loadThemes } from '../themes/library';
import { PRESETS } from '../themes/presets';
import type { DocumentTheme, MarkdownDocument } from '../types';
import { type ParsedBackup, parseBackup, serializeBackup } from './format';
import {
  getReminder,
  isReminderDue,
  oldestPendingChange,
  parseReminder,
  setReminder,
} from './reminder';
import { type BackupReport, importBackup } from './import';
import { createBackup, markBackedUp } from './vault';

const OPTIONS = {
  settings: false,
  untitled: 'Sin título',
  damaged: (name: string) => `${name} (dañado)`,
};

const backupText = async () => (await createBackup()).file.text();
const parseText = (text: string) => parseBackup(new Blob([text]));

async function parsed(text: string): Promise<ParsedBackup> {
  const backup = await parseText(text);
  if (typeof backup === 'string') throw new Error(backup);
  return backup;
}

const restore = async (text: string, options = OPTIONS): Promise<BackupReport> =>
  importBackup(await parsed(text), options);

const edit = async (doc: MarkdownDocument, text: string) =>
  saveText({
    doc: summarize(doc),
    text,
    hash: await sha256(text),
    base: doc.contentHash,
    copyName: 'copia',
  });

const tombstones = () => read((tx) => tx.objectStore('tombstones').getAll());
const outcomes = ({ documents }: BackupReport) => documents.map(({ outcome }) => outcome);

beforeEach(clearDatabase);

describe('backup de bóveda', () => {
  it('se restaura entero en un dispositivo vacío, sin datos de sincronización', async () => {
    const hash = await sha256('base');
    const doc = await seed({
      nombre: 'Nota "rara" ñ',
      contenido: 'línea\u2028\n\ud800 suelto',
      carpeta: 'a/b',
      etiquetas: ['uno'],
      favorito: true,
      baseRevision: 7,
      baseHash: hash,
    });
    const trashed = await seed({ nombre: 'Papelera', enPapelera: true, deletedAt: 5 });
    const purged = await seed({ enPapelera: true });
    await purgeDocuments([purged.id], { onlyTrashed: true });
    const text = await backupText();
    expect((await parsed(text)).intact).toBe(true);

    await clearDatabase();
    const report = await restore(text);
    expect(outcomes(report)).toEqual(['added', 'added']);
    const { baseHash, baseRevision, ...expected } = doc;
    expect([baseHash, baseRevision]).toEqual([hash, 7]);
    expect(await getDocument(doc.id)).toEqual(expected);
    expect(await getDocument(trashed.id)).toEqual(trashed);
    expect((await tombstones()).map(({ docId }) => docId)).toEqual([purged.id]);
  });

  it('un backup anterior al borrado recupera el documento con otro id', async () => {
    const doc = await seed();
    const text = await backupText();
    await purgeDocuments([doc.id], { onlyTrashed: false });

    expect(outcomes(await restore(text))).toEqual(['recovered']);
    const [recovered] = await getAllDocuments();
    expect(recovered).toMatchObject({ nombre: 'Uno', contenido: 'texto' });
    expect(recovered?.id).not.toBe(doc.id);
    expect(await tombstones()).toHaveLength(1);
    // Importarlo otra vez no crea más copias.
    expect(outcomes(await restore(text))).toEqual(['same']);
    expect(await getAllDocuments()).toHaveLength(1);
  });

  it('una lápida del backup nunca elimina un documento del dispositivo', async () => {
    const doc = await seed({ enPapelera: true });
    await purgeDocuments([doc.id], { onlyTrashed: true });
    const text = await backupText();
    await clearDatabase();
    await seed({ id: doc.id, contenido: 'sigue aquí' });
    const report = await restore(text);
    expect(report.tombstones).toBe(0);
    expect(await tombstones()).toEqual([]);
    expect((await getDocument(doc.id))?.contenido).toBe('sigue aquí');
  });

  it('un conflicto de borrado dentro del backup se recupera con otro id', async () => {
    const doc = await seed();
    await purgeDocuments([doc.id], { onlyTrashed: false });
    await edit(doc, 'sin guardar');
    const text = await backupText();
    await clearDatabase();
    expect(outcomes(await restore(text))).toEqual(['recovered']);
    const [recovered] = await getAllDocuments();
    expect(recovered?.contenido).toBe('sin guardar');
    expect(recovered?.id).not.toBe(doc.id);
  });

  it('conserva los dos textos si son distintos y no toca los datos si solo cambian ellos', async () => {
    const one = await seed({ nombre: 'Uno' });
    const two = await seed({ nombre: 'Dos', contenido: 'dos' });
    const text = await backupText();
    await edit(one, 'editado');
    await patchDocument(two.id, { nombre: 'Dos renombrado' });

    const report = await restore(text);
    expect(report.documents.map(({ nombre, outcome }) => [nombre, outcome]).sort()).toEqual([
      ['Dos', 'kept'],
      ['Uno', 'conflict'],
    ]);
    const docs = await getAllDocuments();
    expect(docs.map(({ nombre, contenido }) => [nombre, contenido]).sort()).toEqual([
      ['Dos renombrado', 'dos'],
      ['Uno (2)', 'texto'],
      ['Uno', 'editado'],
    ]);
    await restore(text);
    expect(await getAllDocuments()).toHaveLength(3);
  });

  it('detecta un archivo cambiado e importa aparte el documento dañado', async () => {
    const doc = await seed({ contenido: 'importante' });
    const text = await backupText();
    const changed = text.replace('importante', 'alterado');
    expect((await parsed(changed)).intact).toBe(false);
    expect(outcomes(await restore(changed))).toEqual(['damaged']);
    expect((await getDocument(doc.id))?.contenido).toBe('importante');
    expect((await getAllDocuments()).map(({ nombre }) => nombre).sort()).toEqual([
      'Uno',
      'Uno (dañado)',
    ]);
  });

  it('rechaza lo que no es un backup y descarta los campos no válidos', async () => {
    expect(await parseText('{')).toBe('not-a-backup');
    expect(await parseText('{"type":"otro","payload":{}}')).toBe('not-a-backup');
    const text = await backupText();
    expect(await parseText(text.replace('"schemaVersion":2', '"schemaVersion":3'))).toBe(
      'newer-version',
    );
    const backup = await parsed(
      JSON.stringify({
        type: 'markdown-studio-backup',
        schemaVersion: 1,
        payload: {
          documents: [
            { id: '../x', contenido: 'a' },
            { id: 'sin-texto' },
            { id: 'ok', contenido: 'a', etiquetas: [1, 'b'], creado: 'ayer', extra: true },
            null,
          ],
          tombstones: [{ docId: 'x', revision: 1.5, hash: '' }],
          assets: [{ id: 'svg', mimeType: 'image/svg+xml', base64: '' }],
          themes: [{}],
        },
      }),
    );
    expect(backup.documents.map(({ doc }) => [doc.id, doc.etiquetas])).toEqual([['ok', ['b']]]);
    expect(backup.documents[0]?.doc).not.toHaveProperty('extra');
    expect([backup.tombstones, backup.assets, backup.themes, backup.settings]).toEqual([
      [],
      [],
      [],
      null,
    ]);
    expect(backup.unreadable).toBe(6);
  });

  describe('con imágenes', () => {
    const contents = [0, 1].map((seed) => new Uint8Array(100_000).map((_, n) => (n + seed) % 251));

    const withImages = async () => {
      const assets = await Promise.all(
        contents.map(async (bytes, n) => ({
          id: `foto-${n}`,
          nombre: `foto ${n}.png`,
          mimeType: 'image/png',
          size: bytes.length,
          hash: await sha256(bytes.buffer),
          data: new Blob([bytes], { type: 'image/png' }),
          creado: 1,
        })),
      );
      const vault = { documents: [], tombstones: [], themes: [], settings: {} as never, assets };
      return (await serializeBackup(vault)).text();
    };
    const bytesOf = ({ assets }: ParsedBackup) =>
      Promise.all(assets.map(async ({ data }) => new Uint8Array(await data.arrayBuffer())));
    const ids = ({ assets }: ParsedBackup) => assets.map(({ id }) => id);

    it('las incluye, una por línea, en un JSON válido', async () => {
      const text = await withImages();
      expect(text.split('\n')).toHaveLength(4);
      const backup = await parsed(text);
      expect([backup.intact, backup.unreadable]).toEqual([true, 0]);
      expect(await bytesOf(backup)).toEqual(contents);
      // Otro programa puede haberle cambiado el formato.
      const formatted = await parsed(JSON.stringify(JSON.parse(text), null, 2));
      expect(formatted.intact).toBe(true);
      expect(await bytesOf(formatted)).toEqual(contents);
    });

    it('descarta las que no coinciden con su hash y recupera el resto', async () => {
      const text = await withImages();
      const changed = await parsed(text.replace('"foto-0","base64":"AAEC', '"foto-0","base64":"AAED'));
      expect([changed.intact, changed.unreadable, ids(changed)]).toEqual([false, 1, ['foto-1']]);
      const cut = await parsed(text.slice(0, -1000));
      expect([cut.intact, cut.unreadable, ids(cut)]).toEqual([false, 1, ['foto-0']]);
    });

    it('lee los backups de la versión 1, con las imágenes dentro de `payload`', async () => {
      const { contents: images, ...file } = JSON.parse(await withImages()) as {
        payload: { assets: object[] };
        contents: { base64: string }[];
      };
      const assets = file.payload.assets.map((asset, n) => ({ ...asset, base64: images[n]?.base64 }));
      const payload = { ...file.payload, assets };
      const checksum = await sha256(JSON.stringify(payload));
      const backup = await parsed(JSON.stringify({ ...file, schemaVersion: 1, checksum, payload }));
      expect([backup.intact, backup.unreadable]).toEqual([true, 0]);
      expect(await bytesOf(backup)).toEqual(contents);
    });
  });

  it('con historial, cada versión vuelve a su documento, también si cambia de id', async () => {
    const doc = await seed({ contenido: 'uno' });
    await createSnapshot(doc.id);
    await edit(doc, 'dos');
    await createSnapshot(doc.id);
    expect(await backupText()).not.toContain('snapshots');
    const text = await (await createBackup({ history: true })).file.text();
    const versions = async (id: string) =>
      (await getSnapshots(id)).map(({ contenido, reason }) => [contenido, reason]);
    const expected = [
      ['dos', 'manual'],
      ['uno', 'manual'],
    ];
    // En el mismo dispositivo ya están.
    expect(await restore(text)).toMatchObject({ snapshots: 0, unreadable: 0 });

    await clearDatabase();
    expect((await restore(text)).snapshots).toBe(2);
    expect(await versions(doc.id)).toEqual(expected);

    await purgeDocuments([doc.id], { onlyTrashed: false });
    expect(await restore(text)).toMatchObject({ snapshots: 2 });
    const [recovered] = await getAllDocuments();
    expect(recovered?.id).not.toBe(doc.id);
    expect(await versions(recovered?.id ?? '')).toEqual(expected);
    expect((await restore(text)).snapshots).toBe(0);

    const damaged = await parsed(text.replace('"contenido":"uno"}', '"contenido":"uña"}'));
    expect([damaged.intact, damaged.unreadable, damaged.snapshots.length]).toEqual([false, 1, 1]);
  });

  it('incluye los temas propios y no sustituye los del dispositivo', async () => {
    const theme = await saveTheme({ ...(PRESETS[0] as DocumentTheme), nombre: 'Mío' });
    if (!theme) throw new Error('No se ha guardado');
    const doc = await seed({ temaId: theme.id });
    const text = await backupText();
    const themes = () => read((tx) => tx.objectStore('themes').getAll());

    await clearDatabase();
    expect((await restore(text)).themes).toEqual({ added: 1, conflicts: 0 });
    expect(await themes()).toEqual([theme]);
    expect((await getDocument(doc.id))?.temaId).toBe(theme.id);
    expect((await restore(text)).themes).toEqual({ added: 0, conflicts: 0 });

    // Mismo tema con otros valores aquí: se quedan los dos y el documento conserva el suyo.
    await clearDatabase();
    await loadThemes();
    await saveTheme({ ...theme, headingStyle: 'line' }, theme.id);
    expect((await restore(text)).themes).toEqual({ added: 0, conflicts: 1 });
    const copy = (await themes()).find(({ id }) => id !== theme.id);
    expect(copy).toMatchObject({ nombre: 'Mío (2)', headingStyle: 'plain' });
    expect((await getDocument(doc.id))?.temaId).toBe(copy?.id);
    expect((await restore(text)).themes).toEqual({ added: 0, conflicts: 0 });
    expect(await themes()).toHaveLength(2);
  });

  it('un tema del backup no puede hacerse pasar por uno de serie', async () => {
    const text = await backupText();
    const json = JSON.parse(text) as { payload: { themes: unknown[] } };
    json.payload.themes = [{ ...PRESETS[0], id: 'things' }];
    const backup = await parsed(JSON.stringify(json));
    expect([backup.themes, backup.unreadable]).toEqual([[], 1]);
  });

  it('guarda la configuración de Drive sin permisos, y al aplicarla no la activa', async () => {
    const clientId = '1.apps.googleusercontent.com';
    await saveSettings({ enabled: true, clientId, folderName: 'notas', autoSync: false });
    const text = await backupText();
    await clearDatabase();
    await saveSettings({ enabled: true, clientId: '2.apps.googleusercontent.com' });
    await restore(text, { ...OPTIONS, settings: true });
    expect(driveSettings.get()?.clientId).toMatch(/^2/);
    await saveSettings({ enabled: false });
    await restore(text, { ...OPTIONS, settings: true });
    const expected = { enabled: false, clientId, folderName: 'notas', autoSync: false };
    expect(driveSettings.get()).toEqual(expected);
  });

  it('aplica los ajustes solo si se pide', async () => {
    await setReminder({ intervalDays: 9 });
    const text = await backupText();
    await setReminder({ intervalDays: 2 });
    await restore(text);
    expect((await getReminder()).intervalDays).toBe(2);
    await restore(text, { ...OPTIONS, settings: true });
    expect((await getReminder()).intervalDays).toBe(9);
  });
});

describe('recordatorio de backup', () => {
  it('avisa cuando el cambio más antiguo llega al intervalo', () => {
    const settings = { enabled: true, intervalDays: 2 };
    const now = 100 * DAY;
    expect(isReminderDue(settings, now - 2 * DAY, now)).toBe(true);
    expect(isReminderDue(settings, now - 2 * DAY + 1, now)).toBe(false);
    expect(isReminderDue(settings, null, now)).toBe(false);
    expect(isReminderDue({ ...settings, enabled: false }, 0, now)).toBe(false);
    expect(isReminderDue({ ...settings, snoozedUntil: now + 1 }, 0, now)).toBe(false);
    expect(isReminderDue({ ...settings, snoozedUntil: now }, 0, now)).toBe(true);
    expect(isReminderDue({ ...settings, snoozedUntil: now + 5 * DAY }, 0, now)).toBe(true);
  });

  it('valida los ajustes guardados', () => {
    const fallback = { enabled: true, intervalDays: 1 };
    expect(parseReminder(undefined)).toEqual(fallback);
    expect(parseReminder({ enabled: 'no', intervalDays: 31 })).toEqual(fallback);
    expect(parseReminder({ enabled: false, intervalDays: 30 })).toEqual({
      enabled: false,
      intervalDays: 30,
    });
  });

  it('un borrado definitivo no cuenta y un backup lo deja al día', async () => {
    const doc = await seed();
    expect(await oldestPendingChange()).toBeNull();
    await patchDocument(doc.id, { favorito: true });
    const since = await oldestPendingChange();
    expect(since).not.toBeNull();
    await edit(doc, 'más tarde');
    expect(await oldestPendingChange()).toBe(since);
    await purgeDocuments([doc.id], { onlyTrashed: false });
    expect(await oldestPendingChange()).toBeNull();
  });

  it('lo cambiado mientras se creaba el backup sigue pendiente', async () => {
    const doc = await seed();
    await write((tx) => markPending(tx, `doc:${doc.id}`));
    const last = (await oldestPendingChange()) ?? 0;
    await markBackedUp(last - 1);
    expect(await oldestPendingChange()).toBe(last - 1);
    await markBackedUp(last);
    expect(await oldestPendingChange()).toBeNull();
  });
});
