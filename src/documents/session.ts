import { replaceEditorText } from '../editor/activeEditor';
import { dictionaries } from '../i18n';
import { dialog } from '../state/dialog';
import {
  getDraftText,
  isDraftDirty,
  loadDraft,
  markDraftSaved,
  subscribeDraft,
} from '../state/draft';
import { logFailure, logMetric } from '../state/log';
import { notify } from '../state/notice';
import { getPreferences } from '../state/preferences';
import { createStore } from '../state/store';
import { isQuotaError, openDatabase } from '../storage/database';
import { sha256 } from '../storage/hash';
import { customThemes, loadThemes } from '../themes/library';
import type { DocumentId, DocumentSummary, MarkdownDocument, SaveState, Sha256 } from '../types';
import { shortcut } from '../ui/keys';
import { announceDocuments, onDocumentsChanged, refreshDocuments } from './changes';
import { clearJournal, readJournals, writeJournal } from './journal';
import { library, loadLibrary } from './library';
import { buildDocument, summarize } from './model';
import {
  createInitialDocument,
  getDocument,
  getLatestDocument,
  isFirstUse,
  saveText,
} from './repository';

const AUTOSAVE_DELAY = 700;
/** Al escribir sin pausas, el debounce no llegaría a guardar nunca. */
const AUTOSAVE_MAX_WAIT = 5000;
const RETRY_DELAY = 10_000;
const OPEN_TIMEOUT = 5000;
const LAST_KEY = 'markdown-studio:last-document';

export interface TextRange {
  from: number;
  to: number;
}

interface Session {
  /** null si el navegador no permite guardar: el texto solo está en la pestaña. */
  doc: DocumentSummary | null;
  /** Cambia al abrir otro documento: el editor se crea de nuevo, con su propio historial. */
  epoch: number;
  /** Texto que se selecciona al abrir, por ejemplo un resultado de la búsqueda. */
  selection: TextRange | null;
}

export const session = createStore<Session>({ doc: null, epoch: 0, selection: null });
export const isOpen = (id: DocumentId): boolean => session.get().doc?.id === id;
export const saveState = createStore<SaveState>({ kind: 'memory' });

/** En la papelera o sin espacio para guardar. */
export function useReadOnly(): boolean {
  const { doc } = session.use();
  return saveState.use().kind === 'read-only' || (doc?.enPapelera ?? false);
}

/** Hash del texto guardado del que parte el borrador. */
let base: Sha256 = 'sha256:';
let saving: Promise<boolean> | null = null;
/** Hash del texto que se está guardando. */
let inFlight: Sha256 | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let dirtySince: number | null = null;

const t = () => dictionaries[getPreferences().locale];

function remember(id: DocumentId): void {
  try {
    sessionStorage.setItem(LAST_KEY, id);
    localStorage.setItem(LAST_KEY, id);
  } catch {
    // Solo sirve para volver al mismo documento.
  }
}

function load(doc: MarkdownDocument, selection: TextRange | null = null): void {
  base = doc.contentHash;
  dirtySince = null;
  loadDraft(doc.contenido);
  session.set({ doc: summarize(doc), epoch: session.get().epoch + 1, selection });
  if (saveState.get().kind === 'memory') saveState.set({ kind: 'saved', at: doc.modificado });
  remember(doc.id);
}

function schedule(delay = AUTOSAVE_DELAY): void {
  clearTimeout(timer);
  timer = setTimeout(() => void saveOnce(), delay);
}

subscribeDraft(() => {
  // En solo lectura no se insiste: la persona reintenta cuando haya liberado espacio.
  if (!isDraftDirty() || !session.get().doc || saveState.get().kind === 'read-only') return;
  const now = Date.now();
  dirtySince ??= now;
  schedule(Math.max(0, Math.min(AUTOSAVE_DELAY, dirtySince + AUTOSAVE_MAX_WAIT - now)));
});

/** Un guardado cada vez. Devuelve false si no se ha podido guardar. */
function saveOnce(): Promise<boolean> {
  clearTimeout(timer);
  saving ??= save().finally(() => {
    saving = null;
  });
  return saving;
}

async function save(): Promise<boolean> {
  const { doc } = session.get();
  if (!doc || !isDraftDirty()) return true;
  const text = getDraftText();
  dirtySince = null;
  const start = performance.now();
  try {
    const hash = await sha256(text);
    inFlight = hash;
    // Si se está cerrando, lo que se escribió después debe saber de qué texto parte.
    if (document.visibilityState === 'hidden') keepInJournal();
    const copyName = t().conflictCopy(doc.nombre);
    const result = await saveText({ doc, text, hash, base, copyName });
    logMetric('save', performance.now() - start);
    base = hash;
    markDraftSaved(text);
    saveState.set({ kind: 'saved', at: Date.now() });
    if (isDraftDirty()) schedule();
    else clearJournal();
    if (result.kind === 'gone') {
      void announceDocuments([doc.id]);
      return true;
    }
    if (result.kind === 'copy') {
      session.set({ ...session.get(), doc: summarize(result.doc) });
      remember(result.doc.id);
      notify(t().savedAsCopy(copyName));
    } else if (result.kind === 'deleted') {
      notify(t().deletedWithUnsaved);
    }
    void announceDocuments([...new Set([doc.id, result.doc.id])]);
    askToPersist();
    return true;
  } catch (error) {
    reportWriteError(error);
    return false;
  } finally {
    inFlight = undefined;
  }
}

/** Tras un fallo al escribir. Con la cuota agotada, la aplicación pasa a solo lectura. */
export function reportWriteError(error: unknown): void {
  logFailure('save', error);
  if (isQuotaError(error)) saveState.set({ kind: 'read-only' });
  else if (isDraftDirty()) {
    saveState.set({ kind: 'error' });
    schedule(RETRY_DELAY);
  }
}

/** Guarda ya todo lo pendiente. Devuelve false si queda texto sin guardar. */
export async function flush(): Promise<boolean> {
  if (!session.get().doc) return !isDraftDirty();
  await saving;
  while (isDraftDirty()) if (!(await saveOnce())) return false;
  return true;
}

/** Reintento pedido por la persona tras liberar espacio. */
export async function retrySave(): Promise<void> {
  if (!(await flush())) {
    notify(t().stillNotSaved);
    return;
  }
  const { doc } = session.get();
  if (doc) saveState.set({ kind: 'saved', at: Date.now() });
  notify(t().savedNow);
}

let persistAsked = false;

/** Con el primer texto guardado: algunos navegadores preguntan y al cargar no tendría sentido. */
function askToPersist(): void {
  // En una presentación, la pregunta del navegador la sacaría de la pantalla completa. Se mira la
  // ventana y no `fullscreenElement`, que sigue vacío mientras se entra. Se pregunta al guardar otra vez.
  if (persistAsked || dialog.get()) return;
  persistAsked = true;
  // jsdom y los contextos no seguros no tienen `storage`.
  void (navigator as { storage?: StorageManager }).storage?.persist().catch(() => false);
}

/** Abre un documento guardado. Si el actual no se puede guardar, no se cambia. */
export async function openDocument(id: DocumentId, selection?: TextRange): Promise<boolean> {
  let doc: MarkdownDocument | undefined;
  try {
    // Se puede seguir escribiendo mientras se lee: no se cambia hasta que esté todo guardado.
    do {
      if (!(await flush())) {
        notify(t().cannotSwitch);
        return false;
      }
      doc = await getDocument(id);
    } while (isDraftDirty());
  } catch {
    doc = undefined;
  }
  if (!doc) {
    notify(t().openFailed);
    return false;
  }
  load(doc, selection);
  return true;
}

/** Abre el documento más reciente o, si no queda ninguno, uno en blanco. */
export async function openLatest(): Promise<void> {
  let doc = await getLatestDocument();
  if (!doc) {
    await createInitialDocument(await buildDocument({ nombre: t().untitled, contenido: '' }));
    doc = await getLatestDocument();
  }
  if (!doc) return;
  load(doc);
  void announceDocuments([doc.id]);
}

/** Refleja en el documento abierto lo que haya guardado otra pestaña u otra parte de la aplicación. */
async function syncOpenDocument(ids: readonly DocumentId[]): Promise<void> {
  for (;;) {
    await saving;
    const { doc } = session.get();
    if (!doc || !ids.includes(doc.id)) return;
    const readFrom = base;
    const stored = await getDocument(doc.id);
    // Mientras se leía se ha guardado o se ha abierto otro: lo leído ya no sirve.
    if (session.get().doc?.id !== doc.id || base !== readFrom) continue;
    if (isDraftDirty() && stored?.contentHash !== base) {
      await saveOnce(); // Conserva las dos versiones.
      return;
    }
    if (!stored) {
      notify(t().deletedElsewhere(doc.nombre));
      await openLatest();
      return;
    }
    if (stored.contentHash !== base) {
      base = stored.contentHash;
      loadDraft(stored.contenido);
      replaceEditorText(stored.contenido);
    }
    session.set({ ...session.get(), doc: summarize(stored) });
    return;
  }
}
onDocumentsChanged(syncOpenDocument);

/** El documento abierto sigue siendo el mismo, pero ha pasado a otro `id`. */
export function followDocument(doc: MarkdownDocument): void {
  session.set({ ...session.get(), doc: summarize(doc) });
  remember(doc.id);
}

/** Guarda lo que quedó pendiente al cerrar otra vez. */
async function recoverJournals(): Promise<void> {
  for (const { key, entry } of readJournals()) {
    try {
      const { doc, text } = entry;
      const copyName = t().conflictCopy(doc.nombre);
      const result = await saveText({ ...entry, copyName, hash: await sha256(text) });
      if (result.kind === 'copy') notify(t().savedAsCopy(copyName));
      clearJournal(key);
    } catch (error) {
      reportWriteError(error); // Sigue en localStorage para el próximo inicio.
    }
  }
}

function lastDocumentIds(): string[] {
  try {
    return [sessionStorage.getItem(LAST_KEY), localStorage.getItem(LAST_KEY)].filter(
      (id) => id !== null,
    );
  } catch {
    return [];
  }
}

async function firstDocument(): Promise<MarkdownDocument | undefined> {
  for (const id of lastDocumentIds()) {
    const doc = await getDocument(id);
    if (doc && !doc.enPapelera) return doc;
  }
  const latest = await getLatestDocument();
  if (latest) return latest;
  const text = (await isFirstUse())
    ? {
        nombre: t().welcome.nombre,
        contenido: t().welcome.contenido(matchMedia('(pointer: coarse)').matches ? '' : shortcut('K')),
      }
    : { nombre: t().untitled, contenido: '' };
  await createInitialDocument(await buildDocument(text));
  return getLatestDocument();
}

function keepInJournal(): boolean {
  const { doc } = session.get();
  if (!doc || !isDraftDirty()) return false;
  return writeJournal({ doc, text: getDraftText(), base, ...(inFlight && { saving: inFlight }) });
}

function onLeave(): void {
  if (!session.get().doc || !isDraftDirty()) return;
  keepInJournal();
  if (saveState.get().kind !== 'read-only') void saveOnce();
}

function onBeforeUnload(event: BeforeUnloadEvent): void {
  if (!isDraftDirty()) return;
  const safe = saveState.get().kind === 'saved' && keepInJournal();
  if (!safe) event.preventDefault();
}

/** Escucha el cierre y la vuelta a la pestaña. */
export function listenToPage(): () => void {
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') onLeave();
    else if (session.get().doc) void refreshDocuments([session.get().doc?.id ?? '']);
  };
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', onLeave);
  window.addEventListener('beforeunload', onBeforeUnload);
  return () => {
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', onLeave);
    window.removeEventListener('beforeunload', onBeforeUnload);
  };
}

/**
 * Prepara el almacenamiento y el documento que se muestra. Si el navegador no deja guardar, la
 * aplicación funciona igual, pero avisa de que el texto solo está en la pestaña. Devuelve si se puede
 * guardar.
 */
export async function startSession(): Promise<boolean> {
  try {
    await Promise.race([
      openDatabase(),
      new Promise((_resolve, reject) => {
        setTimeout(() => {
          reject(new Error('IndexedDB no responde'));
        }, OPEN_TIMEOUT);
      }),
    ]);
    await recoverJournals();
    const doc = await firstDocument();
    if (doc) load(doc);
    void loadLibrary();
    void loadThemes();
    return true;
  } catch (error) {
    logFailure('storage', error);
    saveState.set({ kind: 'memory' });
    library.set({ ...library.get(), status: 'unavailable' });
    customThemes.set([]);
    return false;
  }
}
