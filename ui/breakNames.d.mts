import type { Plugin } from 'vite';

export function breakNames(
  queries: Record<string, string> | (() => Promise<Record<string, string>>),
): Plugin;
