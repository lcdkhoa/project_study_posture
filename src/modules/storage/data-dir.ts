import path from 'node:path';

/**
 * Root folder of the local JSON database.
 * POSTURE_DATA_DIR lets the desktop app / tests redirect storage (e.g. %APPDATA%),
 * otherwise falls back to ./data relative to the working directory.
 */
export function getDataRoot(): string {
  const root = process.env.POSTURE_DATA_DIR || 'data';
  return path.isAbsolute(root) ? root : path.resolve(process.cwd(), root);
}

export function resolveDataPath(...segments: string[]): string {
  return path.join(getDataRoot(), ...segments);
}

/** Ids used as file names must never contain path separators or dots. */
export function isSafeId(id: string): boolean {
  return /^[A-Za-z0-9_-]{1,100}$/.test(id);
}
