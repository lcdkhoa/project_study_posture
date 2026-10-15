export class AlertSynthesizer {
  private audioCtx: AudioContext | null = null;
  private lastAlertTimestamp: number = 0;
  private minIntervalMs: number = 5000;

  constructor(minIntervalMs: number = 5000) {
    this.minIntervalMs = minIntervalMs;
  }

  /**
   * Generates dual-tone sine wave alert sound using Web Audio API.
   */
  playBeep(): void {
    if (typeof window === 'undefined') return;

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

      gain.gain.setValueAtTime(0.18, this.audioCtx.currentTime);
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
   */
  speakText(message: string): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(message);
      utter.lang = 'vi-VN';
      utter.rate = 1.05;
      window.speechSynthesis.speak(utter);
    } catch (e) {
      console.warn('[AlertSynthesizer] SpeechSynthesis error:', e);
    }
  }

  /**
   * Triggers audio beep and spoken message with rate limiting / debouncing.
   */
  triggerFeedback(
    message: string,
    options: { playSound?: boolean; speak?: boolean } = { playSound: true, speak: true }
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
      this.speakText(message);
    }

    return true;
  }
}

export const defaultAlertSynthesizer = new AlertSynthesizer();
