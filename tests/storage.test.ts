import test from 'node:test';
import assert from 'node:assert/strict';
import { JsonFileAdapter } from '../src/modules/storage/adapters/json-file-adapter.ts';
import { SettingsRepository } from '../src/modules/storage/repositories/settings-repo.ts';
import { SessionRepository } from '../src/modules/storage/repositories/session-repo.ts';
import { StudentRepository } from '../src/modules/storage/repositories/student-repo.ts';
import type { SessionRecord } from '../src/modules/storage/types/storage.types.ts';
import fs from 'node:fs/promises';
import path from 'node:path';

test('JsonFileAdapter reads and writes json correctly with defaults', async () => {
  const testFile = path.resolve(process.cwd(), 'data/test-storage/test.json');
  await fs.rm(path.dirname(testFile), { recursive: true, force: true });

  const defaultData = { foo: 'bar', count: 42 };
  const loadedDefault = await JsonFileAdapter.readJson(testFile, defaultData);
  assert.deepEqual(loadedDefault, defaultData);

  await JsonFileAdapter.writeJson(testFile, { foo: 'updated', count: 99 });
  const reloaded = await JsonFileAdapter.readJson(testFile, defaultData);
  assert.equal(reloaded.foo, 'updated');
  assert.equal(reloaded.count, 99);

  await fs.rm(path.dirname(testFile), { recursive: true, force: true });
});

test('SettingsRepository returns default settings and persists updates', async () => {
  const repo = new SettingsRepository('data/test-storage/settings.json');
  const initial = await repo.getSettings();
  assert.equal(initial.thresholds.maxShoulderAngle, 8);
  assert.equal(initial.detectionDelaySeconds, 3);

  const updated = await repo.updateSettings({
    detectionDelaySeconds: 5,
    thresholds: {
      maxShoulderAngle: 10,
      maxHeadTiltDeg: 10,
      minHeadHeightPct: 80,
      maxNeckFlexionDeg: 20,
      maxTrunkFlexionDeg: 20,
      minEyeDistanceCm: 50,
      maxProximityRatio: 130,
    },
  });
  assert.equal(updated.detectionDelaySeconds, 5);
  assert.equal(updated.thresholds.maxShoulderAngle, 10);

  const reloaded = await repo.getSettings();
  assert.equal(reloaded.detectionDelaySeconds, 5);
  assert.equal(reloaded.thresholds.maxShoulderAngle, 10);

  await fs.rm(path.resolve(process.cwd(), 'data/test-storage'), { recursive: true, force: true });
});

test('SettingsRepository drops old threshold keys and old-format baselines', async () => {
  const file = 'data/test-storage-legacy/settings.json';
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(
    file,
    JSON.stringify({
      thresholds: { maxShoulderAngle: 9, maxProximityRatio: 125, minNeckRatio: 78 },
      personalBaseline: { shoulderWidth: 0.33, neckVerticalRatio: 0.58, tiltOffsetDeg: 0, calibratedAt: '2026-10-26T08:00:00.000Z' },
    })
  );
  const settings = await new SettingsRepository(file).getSettings();
  assert.equal(settings.thresholds.maxShoulderAngle, 9);
  assert.equal((settings.thresholds as unknown as Record<string, unknown>).minNeckRatio, undefined);
  assert.equal(settings.thresholds.maxNeckFlexionDeg, 20);
  assert.equal(settings.cameraView, 'front');
  // Saved before the aspect-ratio fix: must be recalibrated
  assert.equal(settings.personalBaseline, null);
  await fs.rm(path.resolve(process.cwd(), 'data/test-storage-legacy'), { recursive: true, force: true });
});

test('SessionRepository saves, lists, retrieves, and deletes sessions', async () => {
  const testDir = 'data/test-storage/sessions';
  const repo = new SessionRepository(testDir);

  const sampleSession: Omit<SessionRecord, 'id'> = {
    mode: 'personal',
    title: 'Phiên kiểm thử toán học',
    startTime: new Date().toISOString(),
    totalSeconds: 300,
    goodPostureSeconds: 270,
    goodPosturePercentage: 90,
    totalAlerts: 2,
    violationsBreakdown: { closeCount: 1, tiltCount: 1, slouchCount: 0 },
    logs: [{ timestamp: '12:00:00', message: 'Bắt đầu', type: 'info' }],
  };

  const id = await repo.saveSession(sampleSession);
  assert.ok(id && id.length > 0);

  const fetched = await repo.getSession(id);
  assert.ok(fetched);
  assert.equal(fetched.title, sampleSession.title);
  assert.equal(fetched.goodPosturePercentage, 90);

  const list = await repo.listSessions();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, id);

  const deleted = await repo.deleteSession(id);
  assert.equal(deleted, true);

  const afterDelete = await repo.getSession(id);
  assert.equal(afterDelete, null);

  await fs.rm(path.resolve(process.cwd(), 'data/test-storage'), { recursive: true, force: true });
});

test('StudentRepository saves and lists students by class', async () => {
  const testDir = 'data/test-storage/students';
  const repo = new StudentRepository(testDir);

  const s1 = await repo.saveStudent({
    id: 'HS01',
    name: 'Nguyễn Văn A',
    className: '10A1',
    seatIndex: 1,
  });
  assert.equal(s1.name, 'Nguyễn Văn A');

  const s2 = await repo.saveStudent({
    id: 'HS02',
    name: 'Trần Thị B',
    className: '10A1',
    seatIndex: 2,
  });
  assert.equal(s2.name, 'Trần Thị B');

  const students10A1 = await repo.listStudents('10A1');
  assert.equal(students10A1.length, 2);

  await fs.rm(path.resolve(process.cwd(), 'data/test-storage'), { recursive: true, force: true });
});
