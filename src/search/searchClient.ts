import type { SearchableDocument, SearchQuery, SearchRequest, SearchResponse, SearchResult } from './search';

export const SEARCH_TIMEOUT = 5000;

export type SearchOutcome =
  { kind: 'results'; results: SearchResult[] } | { kind: 'invalid' | 'timeout' | 'failed' };

/**
 * En un worker porque una expresión regular puede no terminar nunca: aquí bloquearía el editor y
 * el guardado. Si tarda demasiado, se cierra el worker.
 */
export class SearchClient {
  private worker: Worker | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private token = 0;
  private docsSent = false;

  constructor(
    private docs: SearchableDocument[],
    private readonly onOutcome: (outcome: SearchOutcome) => void,
  ) {}

  setDocuments(docs: SearchableDocument[]): void {
    this.docs = docs;
    this.docsSent = false;
  }

  /** Sustituye a la búsqueda anterior, aunque no haya terminado. */
  search(query: SearchQuery): void {
    if (this.timer !== undefined) this.dispose();
    this.worker ??= this.start();
    this.timer = setTimeout(() => {
      this.finish({ kind: 'timeout' });
      this.dispose();
    }, SEARCH_TIMEOUT);
    this.token++;
    this.worker.postMessage({
      token: this.token,
      query,
      ...(this.docsSent ? {} : { docs: this.docs }),
    } satisfies SearchRequest);
    this.docsSent = true;
  }

  dispose(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.worker?.terminate();
    this.worker = null;
    this.docsSent = false;
  }

  private finish(outcome: SearchOutcome): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.onOutcome(outcome);
  }

  private start(): Worker {
    const worker = new Worker(new URL('./search.worker.ts', import.meta.url), { type: 'module' });
    worker.addEventListener('message', ({ data }: MessageEvent<SearchResponse>) => {
      if (worker !== this.worker || data.token !== this.token) return;
      this.finish('error' in data ? { kind: 'invalid' } : { kind: 'results', results: data.results });
    });
    worker.addEventListener('error', () => {
      if (worker !== this.worker) return;
      this.finish({ kind: 'failed' });
      this.dispose();
    });
    return worker;
  }
}
