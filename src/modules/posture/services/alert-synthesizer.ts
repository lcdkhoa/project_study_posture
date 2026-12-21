import { alertClipUrl, type AlertClipKey } from './alert-phrases.ts';
import { DEFAULT_LOCALE, intlLocale, type Locale } from '../../i18n/index.ts';

export interface FeedbackOptions {
  playSound?: boolean;
  speak?: boolean;
  clip?: AlertClipKey;
  locale?: Locale;
}

/** Browser services the synthesizer needs; tests inject fakes. */
export interface AudioDeps {
  createContext(): AudioContext | null;
  /**
   * Raw clip bytes, or null when the server says the file is missing (404 / non-OK).
   * Rejects on a network failure (offline, not yet cached) so the caller can retry later.
   */
  fetchClip(url: string): Promise<ArrayBuffer | null>;
  speak(text: string, volume: number, locale: Locale): void;
  /** Silent utterance inside a tap so later speech is allowed (iOS). */
  primeSpeech(): void;
}

const defaultDeps: AudioDeps = {
  createContext() {
    if (typeof window === 'undefined') return null;
    const Ctor = window.AudioContext || (window as any).webkitAudioContext;
    return Ctor ? new Ctor() : null;
  },
  async fetchClip(url) {
    // A network error rejects here on purpose: it is not proof the clip is missing
    const res = await fetch(url);
    return res.ok ? await res.arrayBuffer() : null;
  },
  speak(text, volume, locale) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = intlLocale(locale);
      const voice = window.speechSynthesis
        .getVoices()
        .find((v) => v.lang.toLowerCase().startsWith(locale));
      if (voice) utter.voice = voice;
      utter.rate = 1.05;
      utter.volume = volume;
      window.speechSynthesis.speak(utter);
    } catch (e) {
      console.warn('[AlertSynthesizer] SpeechSynthesis error:', e);
    }
  },
  primeSpeech() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const utter = new SpeechSynthesisUtterance('');
      utter.volume = 0;
      window.speechSynthesis.speak(utter);
    } catch {
      /* speech unavailable: the beep still works */
    }
  },
};

export class AlertSynthesizer {
  private audioCtx: AudioContext | null = null;
  // -Infinity so the very first alert is never suppressed
  private lastAlertTimestamp: number = -Infinity;
  private minIntervalMs: number = 5000;
  private volume: number = 0.8;
  private locale: Locale = DEFAULT_LOCALE;
  // Keyed by clip URL so vi and en buffers/missing flags never collide
  private missingClips = new Set<string>();
  private buffers = new Map<string, AudioBuffer>();
  private currentSource: AudioBufferSourceNode | null = null;
  private voiceSeq = 0;
  private speechPrimed = false;
  private deps: AudioDeps;

  constructor(minIntervalMs: number = 5000, deps: Partial<AudioDeps> = {}) {
    this.minIntervalMs = minIntervalMs;
    this.deps = { ...defaultDeps, ...deps };
  }

  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, volume));
  }

  setLocale(locale: Locale): void {
    this.locale = locale;
  }

  private getContext(): AudioContext | null {
    if (!this.audioCtx) {
      try {
        this.audioCtx = this.deps.createContext();
      } catch (e) {
        console.warn('[AlertSynthesizer] Web Audio unavailable:', e);
      }
    }
    const ctx = this.audioCtx;
    if (ctx && ctx.state !== 'running') ctx.resume()?.catch?.(() => undefined);
    return ctx;
  }

  /**
   * Must run synchronously inside a tap: mobile browsers only start audio
   * for the context that was resumed during a user gesture.
   */
  unlock(): void {
    try {
      // iOS plays Web Audio as "ambient", which the ring/silent switch mutes; "playback" ignores it (Safari 16.4+)
      if (typeof navigator !== 'undefined' && 'audioSession' in navigator) {
        (navigator as any).audioSession.type = 'playback';
      }
    } catch {
      /* unsupported: audio still works unless the phone is on silent */
    }
    try {
      const ctx = this.getContext();
      if (ctx) {
        const src = ctx.createBufferSource();
        src.buffer = ctx.createBuffer(1, 1, 22050);
        src.connect(ctx.destination);
        src.start(0);
      }
      if (!this.speechPrimed) {
        this.speechPrimed = true;
        this.deps.primeSpeech();
      }
    } catch (e) {
      console.warn('[AlertSynthesizer] unlock error:', e);
    }
  }

  /**
   * Generates dual-tone sine wave alert sound using Web Audio API.
   */
  playBeep(): void {
    if (this.volume <= 0) return;
    try {
      const ctx = this.getContext();
      if (!ctx) return;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);

      gain.gain.setValueAtTime(0.22 * this.volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } catch (e) {
      console.warn('[AlertSynthesizer] Web Audio error:', e);
    }
  }

  /**
   * Short 1000 Hz, 60 ms "tick" (calibration countdown). Not rate limited.
   */
  playTick(): void {
    if (this.volume <= 0) return;
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1000, ctx.currentTime);
      gain.gain.setValueAtTime(0.3 * this.volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.06);
    } catch (e) {
      console.warn('[AlertSynthesizer] Web Audio error:', e);
    }
  }

  /**
   * Speaks alert text using SpeechSynthesis API for the active or requested locale.
   * Quality depends on the voices installed on the device (offline: OS voices only).
   */
  speakText(message: string, locale: Locale = this.locale): void {
    if (this.volume <= 0) return;
    this.deps.speak(message, this.volume, locale);
  }

  private stopCurrent(): void {
    try {
      this.currentSource?.stop();
    } catch {
      /* already stopped */
    }
    this.currentSource = null;
  }

  /**
   * 'missing' = the file is absent or undecodable (stop trying this session);
   * 'retry' = network failure (speak the fallback now, try the file again next time).
   */
  private async loadBuffer(
    url: string,
    ctx: AudioContext,
  ): Promise<AudioBuffer | 'missing' | 'retry'> {
    const cached = this.buffers.get(url);
    if (cached) return cached;
    let bytes: ArrayBuffer | null;
    try {
      bytes = await this.deps.fetchClip(url);
    } catch {
      return 'retry';
    }
    if (!bytes) return 'missing';
    try {
      const buffer = await ctx.decodeAudioData(bytes);
      this.buffers.set(url, buffer);
      return buffer;
    } catch {
      return 'missing';
    }
  }

  /**
   * Plays the pre-recorded clip for the requested locale through Web Audio
   * (one unlocked context serves every clip), falling back to SpeechSynthesis
   * when the file is missing or undecodable.
   */
  async playVoice(
    clip: AlertClipKey | undefined,
    fallbackText: string,
    locale: Locale = this.locale
  ): Promise<void> {
    if (this.volume <= 0) return;
    const url = clip ? alertClipUrl(clip, locale) : undefined;
    if (!url || this.missingClips.has(url)) {
      this.speakText(fallbackText, locale);
      return;
    }

    // A new message replaces the one still playing instead of talking over it
    const seq = ++this.voiceSeq;
    this.stopCurrent();

    const ctx = this.getContext();
    const loaded = ctx ? await this.loadBuffer(url, ctx) : 'retry';
    if (!ctx || typeof loaded === 'string') {
      // Only a confirmed 404 / undecodable file is remembered; offline errors retry next time
      if (loaded === 'missing') this.missingClips.add(url);
      if (seq === this.voiceSeq) this.speakText(fallbackText, locale);
      return;
    }
    const buffer = loaded;
    if (seq !== this.voiceSeq) return; // a newer clip took over while this one loaded

    try {
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = buffer;
      gain.gain.value = this.volume;
      source.connect(gain);
      gain.connect(ctx.destination);
      source.onended = () => {
        if (this.currentSource === source) this.currentSource = null;
      };
      this.currentSource = source;
      source.start(0);
    } catch (e) {
      console.warn('[AlertSynthesizer] clip playback error:', e);
    }
  }

  /**
   * Triggers audio beep and spoken message with rate limiting / debouncing.
   */
  triggerFeedback(
    message: string,
    options: FeedbackOptions = { playSound: true, speak: true }
  ): boolean {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastAlertTimestamp < this.minIntervalMs) {
      return false; // Suppressed by debouncing window
    }

    this.lastAlertTimestamp = now;

    if (options.playSound) {
      this.playBeep();
    }
    if (options.speak) {
      // Let the beep finish before the voice starts
      const delay = options.playSound ? 400 : 0;
      const targetLocale = options.locale ?? this.locale;
      setTimeout(() => void this.playVoice(options.clip, message, targetLocale), delay);
    }

    return true;
  }

  /**
   * Immediate preview for the settings panel, bypassing the debounce window.
   */
  preview(
    clip: AlertClipKey,
    text: string,
    options: { playSound: boolean; speak: boolean; locale?: Locale }
  ): void {
    // The voice starts in a timer, outside the tap: unlock inside the gesture first
    this.unlock();
    const targetLocale = options.locale ?? this.locale;
    if (options.playSound) this.playBeep();
    if (options.speak) {
      setTimeout(() => void this.playVoice(clip, text, targetLocale), options.playSound ? 400 : 0);
    }
  }
}

export const defaultAlertSynthesizer = new AlertSynthesizer();
