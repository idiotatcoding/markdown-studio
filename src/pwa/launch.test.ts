import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadLibrary } from '../documents/library';
import { getAllDocuments } from '../documents/repository';
import { session, startSession } from '../documents/session';
import { closeDialog, dialog } from '../state/dialog';
import { clearDatabase, seed } from '../test/database';
import { createLink } from '../share/link';
import { listenToLaunches, openAddress } from './launch';

const HOME = 'https://app.test/';

beforeEach(async () => {
  closeDialog();
  await clearDatabase();
  await seed({ nombre: 'Nota' });
  await startSession();
  await loadLibrary();
});

const opened = () => session.get().doc?.nombre;

describe('direcciones de la aplicación instalada', () => {
  it('el acceso rápido crea un documento o abre el buscador', async () => {
    await openAddress(`${HOME}?new`);
    expect(opened()).toBe('Sin título');
    await openAddress(`${HOME}?search`);
    expect(dialog.get()).toEqual({ name: 'search' });
  });

  it('un texto compartido se guarda en un documento nuevo', async () => {
    const params = new URLSearchParams({ title: 'Receta', text: 'Dos huevos', url: 'https://a.b/c.d' });
    await openAddress(`${HOME}?${params.toString()}`);
    expect(opened()).toBe('Receta');
    const docs = await getAllDocuments();
    expect(docs.find(({ nombre }) => nombre === 'Receta')?.contenido).toBe(
      'Dos huevos\n\nhttps://a.b/c.d',
    );
    await openAddress(`${HOME}?${new URLSearchParams({ text: '\n# Idea\nmás' }).toString()}`);
    expect(opened()).toBe('Idea');
  });

  it('un documento dentro del enlace se enseña antes de guardarlo', async () => {
    const shared = { nombre: 'Ejercicio', contenido: 'Resuelve', temaId: 'suizo' };
    const link = await createLink(shared);
    await openAddress(link);
    expect(dialog.get()).toEqual({ name: 'received', shared });
    await openAddress(link.slice(0, -4));
    expect(dialog.get()).toEqual({ name: 'received', shared: null });
    expect(await getAllDocuments()).toHaveLength(1);
  });

  it('un enlace pegado con la aplicación abierta también se abre', async () => {
    listenToLaunches();
    const link = await createLink({ nombre: 'Ejercicio', contenido: 'Resuelve', temaId: 'suizo' });
    location.hash = new URL(link).hash;
    await vi.waitFor(() => {
      expect(dialog.get()).toMatchObject({ name: 'received' });
    });
    expect(location.hash).toBe('');
  });

  it('sin nada que hacer, no cambia nada', async () => {
    await openAddress(HOME);
    await openAddress(`${HOME}?utm_source=x`);
    expect(opened()).toBe('Nota');
    expect(await getAllDocuments()).toHaveLength(1);
  });

  it('no repite la dirección con la que se ha abierto y la quita de la barra', async () => {
    history.replaceState(null, '', '/?new');
    const first = location.href;
    let launch: (params: { targetURL?: string }) => void = () => undefined;
    vi.stubGlobal('launchQueue', {
      setConsumer: (consumer: typeof launch) => {
        launch = consumer;
      },
    });
    listenToLaunches();
    expect(location.search).toBe('');
    launch({ targetURL: first });
    await vi.waitFor(async () => {
      expect(await getAllDocuments()).toHaveLength(2);
    });
    launch({ targetURL: first }); // Otra vez el mismo acceso rápido.
    await vi.waitFor(async () => {
      expect(await getAllDocuments()).toHaveLength(3);
    });
    vi.unstubAllGlobals();
  });
});
