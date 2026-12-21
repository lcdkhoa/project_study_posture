import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AlertSynthesizer } from '../src/modules/posture/services/alert-synthesizer.ts';
import { alertClipUrl, getAlertPhrases, pickAlertClip } from '../src/modules/posture/services/alert-phrases.ts';
import type { Locale } from '../src/modules/i18n/types.ts';

function makeFakes(fetchResult: ArrayBuffer | null | Error = null) {
  const calls = {
    resume: 0,
    primeSpeech: 0,
    fetchClip: 0,
    fetchedUrls: [] as string[],
    spoken: [] as string[],
    spokenLocales: [] as Locale[],
    started: 0,
  };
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
    fetchClip: async (url: string) => {
      calls.fetchClip++;
      calls.fetchedUrls.push(url);
      if (fetchResult instanceof Error) throw fetchResult;
      return fetchResult;
    },
    speak: (text: string, _volume: number, locale: Locale) => {
      calls.spoken.push(text);
      calls.spokenLocales.push(locale);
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

test('alertClipUrl resolves vi to /audio and en to /audio/en', () => {
  assert.equal(alertClipUrl('close'), '/audio/close.mp3');
  assert.equal(alertClipUrl('close', 'vi'), '/audio/close.mp3');
  assert.equal(alertClipUrl('close', 'en'), '/audio/en/close.mp3');
});

test('calib-start phrase matches the 7 second countdown in both locales', () => {
  assert.ok(getAlertPhrases('vi')['calib-start'].text.includes('bảy giây'));
  assert.ok(getAlertPhrases('en')['calib-start'].text.toLowerCase().includes('seven seconds'));
});

test('switching locale fetches a separate clip buffer and isolates missing clips', async () => {
  const { calls, deps } = makeFakes();
  const synth = new AlertSynthesizer(5000, {
    ...deps,
    fetchClip: async (url: string) => {
      calls.fetchClip++;
      calls.fetchedUrls.push(url);
      if (url.startsWith('/audio/en/')) return null; // English clip missing
      return new ArrayBuffer(8);
    },
  });

  synth.setLocale('en');
  await synth.playVoice('close', 'English fallback');
  assert.deepEqual(calls.fetchedUrls, ['/audio/en/close.mp3']);
  assert.deepEqual(calls.spoken, ['English fallback']);
  assert.deepEqual(calls.spokenLocales, ['en']);

  // Switching to Vietnamese must still load and play the Vietnamese clip
  synth.setLocale('vi');
  await synth.playVoice('close', 'Vietnamese fallback');
  assert.deepEqual(calls.fetchedUrls, ['/audio/en/close.mp3', '/audio/close.mp3']);
  assert.equal(calls.started, 1);

  // Switching back to English remembers only the English URL as missing
  synth.setLocale('en');
  await synth.playVoice('close', 'English fallback');
  assert.equal(calls.fetchClip, 2);
  assert.deepEqual(calls.spokenLocales, ['en', 'en']);
});

test('pickAlertClip formats classroom studentId in English', () => {
  const en = pickAlertClip('classroom', ['slouch'], 'HS #2', 'en');
  assert.equal(en.clip, 'classroom');
  assert.ok(en.text.includes('Student #2'));
});
