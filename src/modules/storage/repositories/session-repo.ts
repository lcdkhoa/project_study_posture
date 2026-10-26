import fs from 'node:fs/promises';
import path from 'node:path';
import { JsonFileAdapter } from '../adapters/json-file-adapter.ts';
import { resolveDataPath, isSafeId } from '../data-dir.ts';
import type { SessionRecord, SessionSummary } from '../types/storage.types.ts';

export class SessionRepository {
  private customDir?: string;

  constructor(baseDir?: string) {
    this.customDir = baseDir;
  }

  // Resolved per call so POSTURE_DATA_DIR set at runtime is honoured
  private get baseDir(): string {
    return this.customDir ?? resolveDataPath('sessions');
  }

  private getSessionPath(id: string): string {
    if (!isSafeId(id)) {
      throw new Error(`Invalid session id: ${id}`);
    }
    return path.join(this.baseDir, `${id}.json`);
  }

  async saveSession(sessionData: Omit<SessionRecord, 'id'> & { id?: string }): Promise<string> {
    const id = sessionData.id || `session_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const fullSession: SessionRecord = {
      ...sessionData,
      id,
      endTime: sessionData.endTime || new Date().toISOString(),
    };

    const filePath = this.getSessionPath(id);
    await JsonFileAdapter.writeJson<SessionRecord>(filePath, fullSession);
    return id;
  }

  async getSession(id: string): Promise<SessionRecord | null> {
    if (!isSafeId(id)) return null;
    const filePath = this.getSessionPath(id);
    const resolvedPath = path.isAbsolute(filePath)
      ? filePath
      : path.resolve(process.cwd(), filePath);

    try {
      const data = await fs.readFile(resolvedPath, 'utf-8');
      return JSON.parse(data) as SessionRecord;
    } catch {
      return null;
    }
  }

  async listSessions(): Promise<SessionSummary[]> {
    const resolvedDir = path.isAbsolute(this.baseDir)
      ? this.baseDir
      : path.resolve(process.cwd(), this.baseDir);

    try {
      await fs.mkdir(resolvedDir, { recursive: true });
      const files = await fs.readdir(resolvedDir);
      const jsonFiles = files.filter((f) => f.endsWith('.json'));

      const summaries: SessionSummary[] = [];

      for (const file of jsonFiles) {
        try {
          const content = await fs.readFile(path.join(resolvedDir, file), 'utf-8');
          const session = JSON.parse(content) as SessionRecord;
          summaries.push({
            id: session.id,
            mode: session.mode,
            title: session.title,
            startTime: session.startTime,
            endTime: session.endTime,
            totalSeconds: session.totalSeconds,
            goodPosturePercentage: session.goodPosturePercentage,
            totalAlerts: session.totalAlerts,
          });
        } catch (e) {
          console.warn(`[SessionRepository] Failed reading session file ${file}:`, e);
        }
      }

      // Sort descending by startTime
      summaries.sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime());
      return summaries;
    } catch {
      return [];
    }
  }

  async deleteSession(id: string): Promise<boolean> {
    if (!isSafeId(id)) return false;
    const filePath = this.getSessionPath(id);
    return await JsonFileAdapter.deleteFile(filePath);
  }
}

export const defaultSessionRepo = new SessionRepository();
