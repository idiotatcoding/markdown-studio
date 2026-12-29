import { logFailure, logMetric } from '../state/log';
import type { RenderedBlock, RenderRequest, RenderResponse } from '../types';

type Job = Omit<RenderRequest, 'token'>;

/** Un documento que bloquee el worker no puede dejar la vista previa colgada. */
export const RENDER_TIMEOUT = 10_000;
const FAILURE_DELAY = 300;

/**
 * Una petición en vuelo como máximo. Mientras se procesa, solo se conserva la más reciente, así
 * que escribir deprisa en un documento largo no acumula trabajo.
 */
export class RenderClient {
  private worker: Worker | null = null;
  private token = 0;
  private current: Job | null = null;
  private next: Job | null = null;
  private sentAt = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly onResult: (blocks: RenderedBlock[], markdown: string) => void,
    private readonly onError: () => void,
  ) {}

  render(job: Job): void {
    if (this.current) this.next = job;
    else this.send(job);
  }

  dispose(): void {
    clearTimeout(this.timer);
    this.worker?.terminate();
    this.worker = null;
    this.current = null;
    this.next = null;
    this.token++;
  }

  private send(job: Job): void {
    this.current = job;
    this.sentAt = performance.now();
    this.token++;
    this.worker ??= this.start();
    this.timer = setTimeout(this.fail, RENDER_TIMEOUT);
    this.worker.postMessage({ ...job, token: this.token } satisfies RenderRequest);
  }

  private start(): Worker {
    const worker = new Worker(new URL('./render.worker.ts', import.meta.url), { type: 'module' });
    worker.addEventListener('message', ({ data }: MessageEvent<RenderResponse>) => {
      if (worker !== this.worker || data.token !== this.token || !this.current) return;
      if (!data.ok) {
        this.fail();
        return;
      }
      clearTimeout(this.timer);
      logMetric('render', performance.now() - this.sentAt);
      const { markdown } = this.current;
      const { next } = this;
      this.current = null;
      this.next = null;
      if (next) this.send(next);
      this.onResult(data.blocks, markdown);
    });
    worker.addEventListener('error', () => {
      // Al recargar, Safari corta la descarga del worker: no debe parecer un fallo mientras se sale.
      setTimeout(() => {
        if (worker === this.worker) this.fail();
      }, FAILURE_DELAY);
    });
    return worker;
  }

  private readonly fail = (): void => {
    logFailure('render');
    this.dispose();
    this.onError();
  };
}
