import test from 'node:test';
import assert from 'node:assert/strict';
import { GET as getSettings, PUT as putSettings } from '../src/app/api/settings/route.ts';
import { GET as getSessions, POST as postSession } from '../src/app/api/sessions/route.ts';
import { GET as getSessionById, DELETE as deleteSessionById } from '../src/app/api/sessions/[id]/route.ts';
import { GET as getStudents, POST as postStudent } from '../src/app/api/students/route.ts';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

// Route handlers resolve the data folder per call, so this keeps tests off the real data/
const tmpDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'posture-api-'));
process.env.POSTURE_DATA_DIR = tmpDataDir;

test.after(async () => {
  await fs.rm(tmpDataDir, { recursive: true, force: true });
});

test('API /api/settings handles GET and PUT', async () => {
  const getRes = await getSettings();
  assert.equal(getRes.status, 200);
  const data = await getRes.json();
  assert.ok(data.thresholds);

  const putReq = new Request('http://localhost:3000/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ detectionDelaySeconds: 5 }),
  });
  const putRes = await putSettings(putReq);
  assert.equal(putRes.status, 200);
  const updatedData = await putRes.json();
  assert.equal(updatedData.detectionDelaySeconds, 5);
});

test('API /api/sessions handles CRUD workflow', async () => {
  const postReq = new Request('http://localhost:3000/api/sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'personal',
      title: 'Phiên kiểm tra API',
      startTime: new Date().toISOString(),
      totalSeconds: 120,
      goodPostureSeconds: 100,
      goodPosturePercentage: 83,
      totalAlerts: 1,
      violationsBreakdown: { closeCount: 0, tiltCount: 1, slouchCount: 0 },
      logs: [],
    }),
  });
  const postRes = await postSession(postReq);
  assert.equal(postRes.status, 201);
  const { id } = await postRes.json();
  assert.ok(id);

  const getListRes = await getSessions();
  assert.equal(getListRes.status, 200);
  const listData = await getListRes.json();
  assert.ok(listData.sessions.some((s: any) => s.id === id));

  const getByIdRes = await getSessionById(new Request(`http://localhost:3000/api/sessions/${id}`), {
    params: Promise.resolve({ id }),
  });
  assert.equal(getByIdRes.status, 200);
  const sessionDetail = await getByIdRes.json();
  assert.equal(sessionDetail.title, 'Phiên kiểm tra API');

  const delRes = await deleteSessionById(new Request(`http://localhost:3000/api/sessions/${id}`), {
    params: Promise.resolve({ id }),
  });
  assert.equal(delRes.status, 200);
});

test('API /api/students handles GET and POST', async () => {
  const postReq = new Request('http://localhost:3000/api/students', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: 'HS99',
      name: 'Lê Văn C',
      className: '11B1',
      seatIndex: 3,
    }),
  });
  const postRes = await postStudent(postReq);
  assert.equal(postRes.status, 201);

  const getReq = new Request('http://localhost:3000/api/students?className=11B1');
  const getRes = await getStudents(getReq);
  assert.equal(getRes.status, 200);
  const data = await getRes.json();
  assert.ok(data.students.some((s: any) => s.id === 'HS99'));
});

test('API /api/sessions/[id] rejects path traversal ids', async () => {
  for (const id of ['../settings', '..\\settings', 'a/b', '.']) {
    const getRes = await getSessionById(new Request('http://localhost:3000/api/sessions/x'), {
      params: Promise.resolve({ id }),
    });
    assert.equal(getRes.status, 400, `GET should reject ${id}`);
    const delRes = await deleteSessionById(new Request('http://localhost:3000/api/sessions/x'), {
      params: Promise.resolve({ id }),
    });
    assert.equal(delRes.status, 400, `DELETE should reject ${id}`);
  }
  // settings.json must still be there
  await fs.access(path.join(tmpDataDir, 'settings.json'));
});

test('API /api/settings drops unknown keys and clamps values', async () => {
  const putReq = new Request('http://localhost:3000/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ alertVolume: 7, hacked: true, cameraFacing: 'sideways', thresholds: { maxShoulderAngle: 'x' } }),
  });
  const putRes = await putSettings(putReq);
  const data = await putRes.json();
  assert.equal(data.alertVolume, 1);
  assert.equal(data.hacked, undefined);
  assert.equal(data.cameraFacing, 'user');
  assert.equal(data.thresholds.maxShoulderAngle, 8);
});

test('API /api/settings stores a complete calibration baseline and can clear it', async () => {
  const put = (body: unknown) =>
    putSettings(new Request('http://localhost:3000/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }));

  const baseline = {
    view: 'front',
    shoulderWidth: 0.33,
    neckVerticalRatio: 0.58,
    tiltOffsetDeg: -2.5,
    eyeDistanceCm: 58,
    calibratedAt: '2026-10-26T08:00:00.000Z',
  };
  let data = await (await put({ personalBaseline: baseline })).json();
  assert.deepEqual(data.personalBaseline, baseline);

  // A partial baseline is ignored, the stored one stays
  data = await (await put({ personalBaseline: { shoulderWidth: 0.5 } })).json();
  assert.deepEqual(data.personalBaseline, baseline);

  // A side baseline without its angles is useless and is ignored
  data = await (await put({ personalBaseline: { ...baseline, view: 'side' } })).json();
  assert.deepEqual(data.personalBaseline, baseline);
  const side = { ...baseline, view: 'side', neckAngleDeg: 14, trunkAngleDeg: 3 };
  data = await (await put({ personalBaseline: side })).json();
  assert.deepEqual(data.personalBaseline, side);

  data = await (await put({ personalBaseline: null })).json();
  assert.equal(data.personalBaseline, null);
});

test('API /api/settings validates the camera view, focal length and new thresholds', async () => {
  const put = (body: unknown) =>
    putSettings(new Request('http://localhost:3000/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }));
  let data = await (await put({ cameraView: 'side', cameraFocalRatio: 0.9, thresholds: { maxNeckFlexionDeg: 99 } })).json();
  assert.equal(data.cameraView, 'side');
  assert.equal(data.cameraFocalRatio, 0.9);
  assert.equal(data.thresholds.maxNeckFlexionDeg, 60);
  data = await (await put({ cameraView: 'top', cameraFocalRatio: null })).json();
  assert.equal(data.cameraView, 'side');
  assert.equal(data.cameraFocalRatio, null);
});
