import type { Plugin } from 'vite';

export function licenses(options: { root: string; write?: boolean }): Plugin;
export function packageOf(id: string): string | null;
