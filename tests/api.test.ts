import test from 'node:test';
import assert from 'node:assert/strict';
import { GET as getSettings, PUT as putSettings } from '../src/app/api/settings/route.ts';
import { GET as getSessions, POST as postSession } from '../src/app/api/sessions/route.ts';
import { GET as getSessionById, DELETE as deleteSessionById } from '../src/app/api/sessions/[id]/route.ts';
import { GET as getStudents, POST as postStudent } from '../src/app/api/students/route.ts';
import fs from 'node:fs/promises';
import path from 'node:path';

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
