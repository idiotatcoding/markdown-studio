import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { RenderedBlock, RenderRequest, RenderResponse } from '../types';
import { RENDER_TIMEOUT, RenderClient } from './renderClient';

class ManualWorker extends EventTarget {
  static all: ManualWorker[] = [];
  requests: RenderRequest[] = [];
  terminated = false;

  constructor() {
    super();
    ManualWorker.all.push(this);
  }
  postMessage(request: RenderRequest) {
    this.requests.push(request);
  }
  terminate() {
    this.terminated = true;
  }
  reply(token: number, html: string) {
    const data: RenderResponse = { token, ok: true, blocks: [{ unsafeHtml: html, line: 0 }] };
    this.dispatchEvent(new MessageEvent('message', { data }));
  }
}

const labels = { callouts: {} as never, footnotes: '', footnoteBack: '' };
const worker = (index: number) => ManualWorker.all[index] as ManualWorker;
const onResult = vi.fn<(blocks: RenderedBlock[], markdown: string) => void>();
const onError = vi.fn<() => void>();
let client: RenderClient;

beforeEach(() => {
  ManualWorker.all = [];
  vi.stubGlobal('Worker', ManualWorker);
  vi.useFakeTimers();
  onResult.mockReset();
  onError.mockReset();
  client = new RenderClient(onResult, onError);
});

afterEach(() => {
  client.dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('mientras trabaja solo conserva la petición más reciente', () => {
  for (const markdown of ['a', 'b', 'c', 'd']) client.render({ markdown, labels });
  expect(worker(0).requests.map(({ markdown }) => markdown)).toEqual(['a']);
  worker(0).reply(1, 'a');
  expect(worker(0).requests.map(({ markdown }) => markdown)).toEqual(['a', 'd']);
  worker(0).reply(2, 'd');
  expect(onResult.mock.calls.map(([, markdown]) => markdown)).toEqual(['a', 'd']);
});

it('descarta las respuestas con un token obsoleto', () => {
  client.render({ markdown: 'a', labels });
  worker(0).reply(1, 'a');
  client.render({ markdown: 'b', labels });
  worker(0).reply(1, 'obsoleta');
  expect(onResult).toHaveBeenCalledTimes(1);
  worker(0).reply(2, 'b');
  expect(onResult).toHaveBeenLastCalledWith([{ unsafeHtml: 'b', line: 0 }], 'b');
});

it('si el worker no responde, lo cierra, avisa y arranca otro', () => {
  client.render({ markdown: 'a', labels });
  vi.advanceTimersByTime(RENDER_TIMEOUT);
  expect(worker(0).terminated).toBe(true);
  expect(onError).toHaveBeenCalledTimes(1);
  client.render({ markdown: 'b', labels });
  worker(0).reply(3, 'tarde');
  expect(onResult).not.toHaveBeenCalled();
  expect(worker(1).requests).toHaveLength(1);
});
