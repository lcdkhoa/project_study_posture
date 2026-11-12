import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AlertSynthesizer } from '../src/modules/posture/services/alert-synthesizer.ts';

function makeFakes(fetchResult: ArrayBuffer | null | Error = null) {
  const calls = { resume: 0, primeSpeech: 0, fetchClip: 0, spoken: [] as string[], started: 0 };
  const node = () => ({
    connect() {},
    disconnect() {},
    start() {
      calls.started++;
    },
    stop() {},
    onended: null as null | (() => void),
    buffer: null,
    frequency: { setValueAtTime() {} },
    gain: { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
  });
  const ctx = {
    state: 'suspended',
    currentTime: 0,
    destination: {},
    resume() {
      calls.resume++;
      return Promise.resolve();
    },
    createBuffer: () => ({}),
    createBufferSource: node,
    createGain: node,
    createOscillator: node,
    decodeAudioData: () => Promise.resolve({ duration: 1 }),
  };
  const deps = {
    createContext: () => ctx as unknown as AudioContext,
    fetchClip: async () => {
      calls.fetchClip++;
      if (fetchResult instanceof Error) throw fetchResult;
      return fetchResult;
    },
    speak: (text: string) => {
      calls.spoken.push(text);
    },
    primeSpeech: () => {
      calls.primeSpeech++;
    },
  };
  return { calls, deps };
}

test('unlock resumes the context once and primes speech', () => {
  const { calls, deps } = makeFakes();
  const synth = new AlertSynthesizer(5000, deps);
  synth.unlock();
  synth.unlock();
  assert.ok(calls.resume >= 1);
  assert.equal(calls.primeSpeech, 1);
});

test('playVoice falls back once and remembers missing clip', async () => {
  const { calls, deps } = makeFakes(null);
  const synth = new AlertSynthesizer(5000, deps);
  await synth.playVoice('generic', 'fallback text');
  assert.deepEqual(calls.spoken, ['fallback text']);
  assert.equal(calls.fetchClip, 1);
  await synth.playVoice('generic', 'fallback text');
  assert.equal(calls.fetchClip, 1);
  assert.deepEqual(calls.spoken, ['fallback text', 'fallback text']);
});

test('playVoice speaks the fallback on a network error but retries the clip next time', async () => {
  const { calls, deps } = makeFakes(new TypeError('Failed to fetch'));
  const synth = new AlertSynthesizer(5000, deps);
  await synth.playVoice('generic', 'fallback text');
  assert.deepEqual(calls.spoken, ['fallback text']);
  await synth.playVoice('generic', 'fallback text');
  assert.equal(calls.fetchClip, 2, 'offline error must not mark the clip missing');
  assert.deepEqual(calls.spoken, ['fallback text', 'fallback text']);
});

test('playVoice plays the clip once the network is back after an offline error', async () => {
  const { calls, deps } = makeFakes();
  let online = false;
  const synth = new AlertSynthesizer(5000, {
    ...deps,
    fetchClip: async () => {
      if (!online) throw new TypeError('Failed to fetch');
      return new ArrayBuffer(8);
    },
  });
  await synth.playVoice('generic', 'x');
  assert.equal(calls.started, 0);
  online = true;
  await synth.playVoice('generic', 'x');
  assert.equal(calls.started, 1);
  assert.deepEqual(calls.spoken, ['x']);
});

test('playVoice plays a decoded clip and caches it', async () => {
  const { calls, deps } = makeFakes(new ArrayBuffer(8));
  const synth = new AlertSynthesizer(5000, deps);
  await synth.playVoice('generic', 'x');
  await synth.playVoice('generic', 'x');
  assert.equal(calls.fetchClip, 1);
  assert.equal(calls.started, 2);
  assert.equal(calls.spoken.length, 0);
});

test('triggerFeedback is rate limited to one alert per 5 s', () => {
  const { deps } = makeFakes();
  const synth = new AlertSynthesizer(5000, deps);
  const opts = { playSound: false, speak: false };
  assert.equal(synth.triggerFeedback('x', opts), true);
  assert.equal(synth.triggerFeedback('x', opts), false);
});

test('preview unlocks audio synchronously inside the tap', () => {
  const { calls, deps } = makeFakes();
  const synth = new AlertSynthesizer(5000, deps);
  synth.preview('generic', 'x', { playSound: false, speak: false });
  assert.ok(calls.resume >= 1);
  assert.equal(calls.primeSpeech, 1);
});
