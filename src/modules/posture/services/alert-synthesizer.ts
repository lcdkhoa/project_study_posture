import { alertClipUrl, type AlertClipKey } from './alert-phrases.ts';

export interface FeedbackOptions {
  playSound?: boolean;
  speak?: boolean;
  clip?: AlertClipKey;
}

export class AlertSynthesizer {
  private audioCtx: AudioContext | null = null;
  private lastAlertTimestamp: number = 0;
  private minIntervalMs: number = 5000;
  private volume: number = 0.8;
  // Clips confirmed missing (404 / undecodable) fall back to SpeechSynthesis
  private missingClips = new Set<AlertClipKey>();
  private currentAudio: HTMLAudioElement | null = null;

  constructor(minIntervalMs: number = 5000) {
    this.minIntervalMs = minIntervalMs;
  }

  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, volume));
  }

  /**
   * Generates dual-tone sine wave alert sound using Web Audio API.
   */
  playBeep(): void {
    if (typeof window === 'undefined' || this.volume <= 0) return;

    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;

      if (!this.audioCtx) {
        this.audioCtx = new AudioContextClass();
      }
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }

      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, this.audioCtx.currentTime);
      osc.frequency.setValueAtTime(880, this.audioCtx.currentTime + 0.12);

      gain.gain.setValueAtTime(0.22 * this.volume, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.35);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);

      osc.start();
      osc.stop(this.audioCtx.currentTime + 0.35);
    } catch (e) {
      console.warn('[AlertSynthesizer] Web Audio error:', e);
    }
  }

  /**
   * Speaks Vietnamese alert text using SpeechSynthesis API.
   * Quality depends on the voices installed on the device (offline: OS voices only).
   */
  speakText(message: string): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || this.volume <= 0) return;

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(message);
      utter.lang = 'vi-VN';
      const viVoice = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('vi'));
      if (viVoice) utter.voice = viVoice;
      utter.rate = 1.05;
      utter.volume = this.volume;
      window.speechSynthesis.speak(utter);
    } catch (e) {
      console.warn('[AlertSynthesizer] SpeechSynthesis error:', e);
    }
  }

  /**
   * Plays the pre-recorded clip public/audio/<clip>.mp3, falling back to
   * SpeechSynthesis when the file has not been provided.
   */
  playVoice(clip: AlertClipKey | undefined, fallbackText: string): void {
    if (typeof window === 'undefined' || this.volume <= 0) return;
    if (!clip || this.missingClips.has(clip)) {
      this.speakText(fallbackText);
      return;
    }

    // A new message replaces the one still playing instead of talking over it
    this.currentAudio?.pause();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    const audio = new Audio(alertClipUrl(clip));
    this.currentAudio = audio;
    audio.volume = this.volume;
    audio.play().catch((err: DOMException) => {
      // Autoplay refusal is not a missing file; anything else means no usable clip
      if (err?.name !== 'NotAllowedError') {
        this.missingClips.add(clip);
        this.speakText(fallbackText);
      }
    });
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
      setTimeout(() => this.playVoice(options.clip, message), delay);
    }

    return true;
  }

  /**
   * Immediate preview for the settings panel, bypassing the debounce window.
   */
  preview(clip: AlertClipKey, text: string, options: { playSound: boolean; speak: boolean }): void {
    if (options.playSound) this.playBeep();
    if (options.speak) setTimeout(() => this.playVoice(clip, text), options.playSound ? 400 : 0);
  }
}

export const defaultAlertSynthesizer = new AlertSynthesizer();
