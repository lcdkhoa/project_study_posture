import fs from 'node:fs/promises';
import path from 'node:path';

export class JsonFileAdapter {
  /**
   * Safely reads JSON from a file. If file does not exist or is corrupted,
   * writes and returns defaultValue.
   */
  static async readJson<T>(filePath: string, defaultValue: T): Promise<T> {
    const resolvedPath = path.isAbsolute(filePath)
      ? filePath
      : path.resolve(process.cwd(), filePath);

    try {
      const data = await fs.readFile(resolvedPath, 'utf-8');
      return JSON.parse(data) as T;
    } catch (err: unknown) {
      const error = err as NodeJS.ErrnoException;
      if (error.code === 'ENOENT') {
        // File does not exist yet: write default and return
        await this.writeJson(resolvedPath, defaultValue);
        return defaultValue;
      }
      console.warn(`[JsonFileAdapter] Failed to read ${resolvedPath}, falling back to default:`, error.message);
      return defaultValue;
    }
  }

  /**
   * Safely writes data to a JSON file, creating parent directories if necessary.
   */
  static async writeJson<T>(filePath: string, data: T): Promise<void> {
    const resolvedPath = path.isAbsolute(filePath)
      ? filePath
      : path.resolve(process.cwd(), filePath);

    const dir = path.dirname(resolvedPath);
    await fs.mkdir(dir, { recursive: true });

    const tempPath = `${resolvedPath}.${Date.now()}.tmp`;
    const jsonString = JSON.stringify(data, null, 2);

    // Atomic write via temp file rename
    await fs.writeFile(tempPath, jsonString, 'utf-8');
    await fs.rename(tempPath, resolvedPath);
  }

  /**
   * Removes a file if it exists.
   */
  static async deleteFile(filePath: string): Promise<boolean> {
    const resolvedPath = path.isAbsolute(filePath)
      ? filePath
      : path.resolve(process.cwd(), filePath);

    try {
      await fs.unlink(resolvedPath);
      return true;
    } catch {
      return false;
    }
  }
}
