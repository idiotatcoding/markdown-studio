import type { AnalysisJob, AnalysisResponse, Heading, WikiLink } from '../types';
import { RENDER_TIMEOUT } from './renderClient';

interface Pending {
  resolve: (response: AnalysisResponse) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

/** Sin consultas durante este tiempo, el worker se cierra. */
const IDLE = 30_000;

let worker: Worker | null = null;
let token = 0;
let idle: ReturnType<typeof setTimeout> | undefined;
const pending = new Map<number, Pending>();

function stop(): void {
  clearTimeout(idle);
  worker?.terminate();
  worker = null;
  for (const { reject, timer } of pending.values()) {
    clearTimeout(timer);
    reject(new Error('El análisis no ha respondido'));
  }
  pending.clear();
}

function start(): Worker {
  const created = new Worker(new URL('./render.worker.ts', import.meta.url), { type: 'module' });
  created.addEventListener('message', ({ data }: MessageEvent<AnalysisResponse>) => {
    const request = pending.get(data.token);
    if (!request) return;
    pending.delete(data.token);
    clearTimeout(request.timer);
    request.resolve(data);
    clearTimeout(idle);
    if (pending.size === 0) idle = setTimeout(stop, IDLE);
  });
  created.addEventListener('error', () => {
    if (created === worker) stop();
  });
  return created;
}

function ask(job: AnalysisJob): Promise<AnalysisResponse> {
  return new Promise((resolve, reject) => {
    clearTimeout(idle);
    worker ??= start();
    token++;
    // Un documento que lo bloquee no puede dejar esperando a los demás.
    pending.set(token, { resolve, reject, timer: setTimeout(stop, RENDER_TIMEOUT) });
    worker.postMessage({ ...job, token });
  });
}

export async function headingsOf(markdown: string): Promise<Heading[]> {
  const response = await ask({ kind: 'headings', markdown });
  if (!('headings' in response)) throw new Error('No se han podido leer los encabezados');
  return response.headings;
}

/** Los enlaces de cada texto, en el mismo orden. */
export async function wikiLinksOf(texts: string[]): Promise<WikiLink[][]> {
  if (texts.length === 0) return [];
  const response = await ask({ kind: 'links', texts });
  if (!('links' in response)) throw new Error('No se han podido leer los enlaces');
  return response.links;
}

/** Las preguntas de las tarjetas de cada texto, en el mismo orden. */
export async function questionsOf(texts: string[]): Promise<string[][]> {
  if (texts.length === 0) return [];
  const response = await ask({ kind: 'questions', texts });
  if (!('questions' in response)) throw new Error('No se han podido leer las tarjetas');
  return response.questions;
}
