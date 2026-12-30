import { beforeEach, expect, it } from 'vitest';
import { en } from '../i18n/en';
import { es } from '../i18n/es';
import { shareDictionaries } from '../i18n/share';
import { classroomDictionaries } from '../i18n/classroom';
import spanish from '../../docs/guia.md?raw';
import english from '../../docs/guide.md?raw';
import { clearDatabase, seed } from '../test/database';
import { openGuide } from './guide';
import { loadLibrary } from './library';
import { getAllDocuments } from './repository';
import { session, startSession } from './session';

beforeEach(async () => {
  await clearDatabase();
  await seed({ nombre: 'Nota' });
  await startSession();
  await loadLibrary();
});

it('se abre como un documento y no se repite', async () => {
  await openGuide();
  expect(session.get().doc?.nombre).toBe('Guía de Markdown Studio');
  await openGuide();
  expect(await getAllDocuments()).toHaveLength(2);
});

it('nombra las cosas como la aplicación', () => {
  for (const [text, t, share, classroom] of [
    [spanish, es, shareDictionaries.es, classroomDictionaries.es],
    [english, en, shareDictionaries.en, classroomDictionaries.en],
  ] as const) {
    for (const label of [
      t.newDocument,
      t.blank,
      t.fromTemplate,
      t.cheatSheet,
      t.toolbar.formatted,
      t.searchAll,
      t.history,
      t.trash,
      t.templates.assignment,
      t.export,
      t.present,
      t.backup,
      t.settings,
      t.all,
      share.linkTitle,
      share.saveCopy,
      classroom.cover,
      classroom.toc,
      classroom.pageNumbers,
    ]) {
      expect(text.toLowerCase()).toContain(`**${label.toLowerCase()}**`);
    }
  }
});
