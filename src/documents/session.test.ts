import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearDatabase, contentOf, seed } from '../test/database';
import type { MarkdownDocument } from '../types';
import { getAllDocuments, getDocument, getTombstonedIds } from './repository';

const Channel = BroadcastChannel;

/** Cada pestaña es una copia independiente de los módulos sobre la misma base de datos. */
async function openTab() {
  vi.resetModules();
  const channels: BroadcastChannel[] = [];
  vi.stubGlobal(
    'BroadcastChannel',
    class extends Channel {
      constructor(name: string) {
        super(name);
        channels.push(this);
      }
    },
  );
  const [session, draft, actions, library, notice, changes] = await Promise.all([
    import('./session'),
    import('../state/draft'),
    import('./actions'),
    import('./library'),
    import('../state/notice'),
    import('./changes'),
  ]);
  const stop = session.listenToPage();
  await session.startSession();
  const tab = {
    ...session,
    ...draft,
    ...actions,
    library: library.library,
    notice: notice.getNotice,
    doc: () => session.session.get().doc,
    /** Una pestaña cerrada ya no hace nada: si no, escribiría en los datos de la prueba siguiente. */
    close: async () => {
      stop();
      channels.forEach((channel) => {
        channel.close();
      });
      draft.markDraftSaved(draft.getDraftText());
      await session.flush();
      await changes.refreshDocuments([]); // Va en cola: espera a lo que estuviera en marcha.
    },
  };
  tabs.push(tab);
  return tab;
}

let tabs: { close: () => Promise<void> }[] = [];
const journals = () => Object.keys(localStorage).filter((key) => key.includes(':unsaved:'));

beforeEach(async () => {
  await clearDatabase();
  sessionStorage.clear();
});

afterEach(async () => {
  vi.useRealTimers();
  for (const tab of tabs) await tab.close();
  tabs = [];
  vi.unstubAllGlobals();
});

describe('primer uso', () => {
  it('abre la bienvenida una sola vez y no la cuenta como cambio sin respaldar', async () => {
    const tab = await openTab();
    expect(tab.doc()?.nombre).toBe('Bienvenida');
    expect(tab.getDraftText()).toContain('- [ ]');
    const { oldestPendingChange } = await import('../backup/reminder');
    expect(await oldestPendingChange()).toBeNull();

    await tab.purge([tab.doc()?.id ?? ''], { onlyTrashed: false });
    expect(tab.doc()).toMatchObject({ nombre: 'Sin título' });
    const again = await openTab();
    expect(again.doc()).toMatchObject({ nombre: 'Sin título' });
    expect(await getAllDocuments()).toHaveLength(1);
  });

  it('vuelve al último documento abierto si no está en la papelera', async () => {
    const old = await seed({ modificado: 1 });
    const recent = await seed({ modificado: 2 });
    const tab = await openTab();
    expect(tab.doc()?.id).toBe(recent.id);
    await tab.openDocument(old.id);
    expect((await openTab()).doc()?.id).toBe(old.id);
    await tab.trashDocument(old.id);
    expect((await openTab()).doc()?.id).toBe(recent.id);
  });
});

describe('autoguardado', () => {
  const saves = (tab: Awaited<ReturnType<typeof openTab>>) =>
    vi.waitFor(() => {
      expect(tab.isDraftDirty()).toBe(false);
    });

  it('guarda 700 ms después de la última pulsación', async () => {
    const doc = await seed();
    const tab = await openTab();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    tab.setDraftText('a');
    vi.advanceTimersByTime(600);
    tab.setDraftText('ab');
    vi.advanceTimersByTime(600);
    expect(tab.isDraftDirty()).toBe(true);
    vi.advanceTimersByTime(100);
    vi.useRealTimers();
    await saves(tab);
    expect(await contentOf(doc)).toBe('ab');
  });

  it('al escribir sin pausas guarda cada pocos segundos', async () => {
    const doc = await seed();
    const tab = await openTab();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    for (let n = 0; n < 11; n++) {
      tab.setDraftText('x'.repeat(n + 1));
      vi.advanceTimersByTime(500);
    }
    vi.useRealTimers();
    await vi.waitFor(async () => {
      expect(await contentOf(doc)).toMatch(/^x+$/);
    });
  });

  it('guarda lo escrito durante un guardado', async () => {
    const doc = await seed();
    const tab = await openTab();
    tab.setDraftText('uno');
    const first = tab.flush();
    tab.setDraftText('uno dos');
    expect(await first).toBe(true);
    expect(await contentOf(doc)).toBe('uno dos');
  });

  it('cambiar de documento guarda antes el actual', async () => {
    const one = await seed();
    const two = await seed({ contenido: 'dos', modificado: 1 });
    const tab = await openTab();
    tab.setDraftText('cambiado');
    await tab.openDocument(two.id);
    expect(tab.getDraftText()).toBe('dos');
    expect(tab.isDraftDirty()).toBe(false);
    expect(await contentOf(one)).toBe('cambiado');
  });
});

describe('cierre', () => {
  const leave = () => window.dispatchEvent(new Event('pagehide'));

  it('recupera el texto aunque el navegador corte la escritura', async () => {
    const doc = await seed();
    const tab = await openTab();
    const abrupt = vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(() => {
      throw new Error('cerrado');
    });
    tab.setDraftText('última frase');
    leave();
    await vi.waitFor(() => {
      expect(tab.saveState.get().kind).toBe('error');
    });
    abrupt.mockRestore();
    await tab.close();
    expect(await contentOf(doc)).toBe('texto');
    expect(journals()).toHaveLength(1);

    const next = await openTab();
    expect(next.getDraftText()).toBe('última frase');
    expect(await contentOf(doc)).toBe('última frase');
    expect(journals()).toEqual([]);
  });

  it('no deja copias al cerrar si se ha guardado', async () => {
    await seed();
    const tab = await openTab();
    tab.setDraftText('final');
    leave();
    await vi.waitFor(() => {
      expect(tab.isDraftDirty()).toBe(false);
    });
    expect(journals()).toEqual([]);
  });

  it('solo pide confirmación si el texto se puede perder', async () => {
    await seed();
    const tab = await openTab();
    const blocked = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    expect(blocked()).toBe(false);
    tab.setDraftText('se recupera al volver');
    expect(blocked()).toBe(false);
    tab.saveState.set({ kind: 'read-only' });
    expect(blocked()).toBe(true);
  });
});

describe('sin espacio', () => {
  it('pasa a solo lectura, conserva el texto y sale al reintentar', async () => {
    const doc = await seed();
    const other = await seed({ modificado: 1 });
    const tab = await openTab();
    const full = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw new DOMException('lleno', 'QuotaExceededError');
    });
    tab.setDraftText('no cabe');
    expect(await tab.flush()).toBe(false);
    expect(tab.saveState.get().kind).toBe('read-only');
    expect(await tab.openDocument(other.id)).toBe(false);
    expect(tab.getDraftText()).toBe('no cabe');
    expect(await contentOf(doc)).toBe('texto');

    full.mockRestore();
    await tab.retrySave();
    expect(tab.saveState.get().kind).toBe('saved');
    expect(await contentOf(doc)).toBe('no cabe');
  });

  it('si no hay IndexedDB, se puede escribir y se avisa', async () => {
    const open = vi.spyOn(indexedDB, 'open').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    const tab = await openTab();
    open.mockRestore();
    expect(tab.saveState.get().kind).toBe('memory');
    expect(tab.library.get().status).toBe('unavailable');
    tab.setDraftText('algo');
    expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(false);
  });
});

describe('varias pestañas', () => {
  let doc: MarkdownDocument;
  let a: Awaited<ReturnType<typeof openTab>>;
  let b: Awaited<ReturnType<typeof openTab>>;

  beforeEach(async () => {
    doc = await seed();
    a = await openTab();
    b = await openTab();
  });

  it('lo que guarda una aparece en la otra', async () => {
    a.setDraftText('desde a');
    await a.flush();
    await vi.waitFor(() => {
      expect(b.getDraftText()).toBe('desde a');
    });
    expect(b.isDraftDirty()).toBe(false);
    await b.renameDocument(doc.id, 'Otro nombre');
    await vi.waitFor(() => {
      expect(a.doc()?.nombre).toBe('Otro nombre');
      expect(a.library.get().docs.map(({ nombre }) => nombre)).toEqual(['Otro nombre']);
    });
  });

  it('no repite nombres en una carpeta al renombrar, mover ni restaurar', async () => {
    const other = await seed({ nombre: 'Dos' });
    const away = await seed({ nombre: 'uno', carpeta: 'casa' });
    const trashed = await seed({ nombre: 'Uno', enPapelera: true });
    const tab = await openTab();
    await vi.waitFor(() => {
      expect(tab.library.get().docs).toHaveLength(4);
    });
    await tab.renameDocument(other.id, 'Uno');
    await tab.moveDocument(away.id, '');
    await tab.restoreDocument(trashed.id);
    const names = async (id: string) => (await getDocument(id))?.nombre;
    expect(await names(other.id)).toBe('Uno (2)');
    expect(await names(away.id)).toBe('uno (3)');
    expect(await names(trashed.id)).toBe('Uno (4)');
    expect(tab.notice()).toContain('Uno (4)');
    await tab.renameDocument(doc.id, 'UNO');
    expect(await names(doc.id)).toBe('UNO');
  });

  it('si las dos escriben a la vez, no se pierde ningún texto', async () => {
    a.setDraftText('versión de a');
    b.setDraftText('versión de b');
    await Promise.all([a.flush(), b.flush()]);
    await vi.waitFor(async () => {
      const docs = await getAllDocuments();
      expect(docs.map(({ contenido }) => contenido).sort()).toEqual([
        'versión de a',
        'versión de b',
      ]);
    });
    expect(a.getDraftText()).toBe('versión de a');
    expect(b.getDraftText()).toBe('versión de b');
    expect(a.doc()?.id).not.toBe(b.doc()?.id);
  });

  it('borrar en una cierra el documento en la otra si no había nada sin guardar', async () => {
    const other = await seed({ modificado: 1, contenido: 'otro' });
    await a.trashDocument(doc.id);
    await a.purge([doc.id]);
    await vi.waitFor(() => {
      expect(b.doc()?.id).toBe(other.id);
    });
    expect(b.notice()).toContain('se ha borrado en otra pestaña');
    expect(await getDocument(doc.id)).toBeUndefined();
  });

  it('borrar en una no elimina lo que la otra no había guardado', async () => {
    b.setDraftText('sin guardar');
    await a.purge([doc.id], { onlyTrashed: false });
    await vi.waitFor(async () => {
      expect(await contentOf(doc)).toBe('sin guardar');
    });
    expect((await getTombstonedIds()).has(doc.id)).toBe(true);
    await vi.waitFor(() => {
      expect([...a.library.get().conflicts]).toEqual([doc.id]);
      expect([...b.library.get().conflicts]).toEqual([doc.id]);
    });
    // Sigue siendo editable hasta que la persona elija.
    b.setDraftText('sin guardar y más');
    await b.flush();
    expect(await contentOf(doc)).toBe('sin guardar y más');

    await b.keepDeleted(doc.id);
    expect(b.doc()?.id).not.toBe(doc.id);
    expect(b.getDraftText()).toBe('sin guardar y más');
    expect(b.library.get().conflicts.size).toBe(0);
    b.setDraftText('conservado');
    await b.flush();
    expect(await getDocument(doc.id)).toBeUndefined();
    expect(await contentOf({ id: b.doc()?.id ?? '' })).toBe('conservado');
  });

  it('no borra lo que se restauró en otra pestaña mientras se confirmaba', async () => {
    await a.trashDocument(doc.id);
    await b.restoreDocument(doc.id);
    await a.purge([doc.id]);
    expect(await getDocument(doc.id)).toBeDefined();
    expect(a.notice()).toContain('ya no estaba en la papelera');
  });
});

it('no pide permiso para conservar los datos con una ventana abierta: cerraría la presentación', async () => {
  const persist = vi.fn(() => Promise.resolve(true));
  // jsdom no tiene `storage`.
  Object.defineProperty(navigator, 'storage', { value: { persist }, configurable: true });
  const tab = await openTab();
  const { closeDialog, openDialog } = await import('../state/dialog');

  openDialog({ name: 'present' });
  tab.setDraftText('uno');
  await tab.flush();
  expect(persist).not.toHaveBeenCalled();

  closeDialog();
  tab.setDraftText('dos');
  await tab.flush();
  expect(persist).toHaveBeenCalledOnce();
  Reflect.deleteProperty(navigator, 'storage');
});
