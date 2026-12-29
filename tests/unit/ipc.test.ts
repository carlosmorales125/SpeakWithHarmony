import { describe, expect, it, vi } from 'vitest';
import { RpcError } from '@shared/rpc';
import { DEFAULT_SETTINGS } from '@shared/settings';
import { createIpcRegistrar } from '../../src/main/ipc/register';

type Listener = (event: unknown, input: unknown) => Promise<unknown>;

function setup(trusted = true) {
  const listeners = new Map<string, Listener>();
  const handle = createIpcRegistrar(
    { handle: (channel: string, fn: Listener) => void listeners.set(channel, fn) } as never,
    () => trusted,
  );
  return { handle, send: (channel: string, input?: unknown) => listeners.get(channel)!({}, input) };
}

describe('createIpcRegistrar', () => {
  it('returns the handler result', async () => {
    const { handle, send } = setup();
    handle('settings:get', () => DEFAULT_SETTINGS);
    await expect(send('settings:get')).resolves.toEqual({
      ok: true,
      data: DEFAULT_SETTINGS,
    });
  });

  it('refuses bad input without running the handler', async () => {
    const { handle, send } = setup();
    const fn = vi.fn();
    handle('settings:set', fn);
    await expect(send('settings:set', { learning_language: 'tlh' })).resolves.toEqual({
      ok: false,
      code: 'invalid',
    });
    expect(fn).not.toHaveBeenCalled();
  });

  it('refuses a setting sent as undefined, which could not be saved', async () => {
    const { handle, send } = setup();
    const fn = vi.fn();
    handle('settings:set', fn);
    await expect(send('settings:set', { learning_language: undefined })).resolves.toEqual({
      ok: false,
      code: 'invalid',
    });
    expect(fn).not.toHaveBeenCalled();
  });

  it('keeps the window from pointing the local server anywhere itself', async () => {
    const { handle, send } = setup();
    const fn = vi.fn();
    handle('settings:set', fn);
    const local_server = { kind: 'custom', address: 'http://localhost:1/v1' };
    expect(await send('settings:set', { local_server })).toEqual({ ok: false, code: 'invalid' });
    expect(fn).not.toHaveBeenCalled();
  });

  it('refuses output that breaks the contract', async () => {
    const { handle, send } = setup();
    handle('settings:get', () => ({ known_language: 'en', learning_language: 'tlh' }) as never);
    await expect(send('settings:get')).resolves.toEqual({ ok: false, code: 'invalid' });
  });

  it('refuses senders that are not the app', async () => {
    const { handle, send } = setup(false);
    const fn = vi.fn();
    handle('settings:get', fn);
    await expect(send('settings:get')).resolves.toEqual({ ok: false, code: 'forbidden' });
    expect(fn).not.toHaveBeenCalled();
  });

  it('hides error details but keeps known codes', async () => {
    const { handle, send } = setup();
    handle('settings:get', () => {
      throw new Error('sk-or-secret');
    });
    await expect(send('settings:get')).resolves.toEqual({ ok: false, code: 'failed' });
    handle('app:status', () => {
      throw new RpcError('closed');
    });
    await expect(send('app:status')).resolves.toEqual({ ok: false, code: 'closed' });
  });
});
