// Audio utility for TV Display: plays hospital chime + Indonesian Web Speech API

export interface VoiceOptions {
  voiceName?: string | null;
  rate?: number;
  pitch?: number;
  volume?: number;
  repeat?: 1 | 2;
  template?: string;
}

class SoundService {
  private audioCtx: AudioContext | null = null;
  private soundEnabled: boolean = false;
  private indonesianVoice: SpeechSynthesisVoice | null = null;
  private allVoices: SpeechSynthesisVoice[] = [];

  constructor() {
    if (typeof window !== 'undefined') {
      this.initVoices();
      if ('speechSynthesis' in window) {
        window.speechSynthesis.onvoiceschanged = () => this.initVoices();
      }
    }
  }

  private initVoices() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    this.allVoices = window.speechSynthesis.getVoices();
    // Find Indonesian voice if present, otherwise default
    this.indonesianVoice =
      this.allVoices.find((v) => v.lang.startsWith('id') || v.lang.includes('ID')) ||
      this.allVoices.find((v) => v.lang.startsWith('en')) ||
      null;
  }

  public getAvailableVoices(): SpeechSynthesisVoice[] {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
    if (this.allVoices.length === 0) {
      this.allVoices = window.speechSynthesis.getVoices();
    }
    return this.allVoices;
  }

  public enableSound(): boolean {
    try {
      if (!this.audioCtx) {
        const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.audioCtx = new AudioContextClass();
      }
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }
      this.soundEnabled = true;

      // Play a quick soft confirmation tone
      this.playChime();
      return true;
    } catch {
      return false;
    }
  }

  public isEnabled(): boolean {
    return this.soundEnabled;
  }

  public playChime(): void {
    try {
      if (!this.audioCtx) {
        const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.audioCtx = new AudioContextClass();
      }
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }

      const now = this.audioCtx.currentTime;

      // Ding-Dong clinic harmonic chime (two gentle sines)
      // Ding (523.25 Hz - C5)
      const osc1 = this.audioCtx.createOscillator();
      const gain1 = this.audioCtx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(523.25, now);
      gain1.gain.setValueAtTime(0.2, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      osc1.connect(gain1);
      gain1.connect(this.audioCtx.destination);
      osc1.start(now);
      osc1.stop(now + 0.6);

      // Dong (659.25 Hz - E5 -> 587.33 Hz - D5)
      const osc2 = this.audioCtx.createOscillator();
      const gain2 = this.audioCtx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(659.25, now + 0.3);
      gain2.gain.setValueAtTime(0, now);
      gain2.gain.setValueAtTime(0.25, now + 0.3);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
      osc2.connect(gain2);
      gain2.connect(this.audioCtx.destination);
      osc2.start(now + 0.3);
      osc2.stop(now + 1.2);
    } catch {
      // AudioContext may be restricted until user gesture
    }
  }

  public announceQueue(
    queueNo: string,
    unitId: 1 | 2,
    recalled: boolean = false,
    options?: VoiceOptions
  ): void {
    this.playChime();

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    const repeatCount = options?.repeat || 1;
    const rate = options?.rate ?? 0.95;
    const pitch = options?.pitch ?? 1.05;
    const volume = options?.volume ?? 1.0;

    // Spelled queue e.g. "B kosong tujuh"
    const spelledQueue = queueNo
      .split('')
      .map((char) => (char === '0' ? 'kosong' : char))
      .join(' ');

    let template = options?.template || 'Nomor antrian {queueNo}, silakan menuju {unit}.';
    let spokenText = template
      .replace('{queueNo}', spelledQueue)
      .replace('{unit}', `Dental Unit ${unitId}`);

    if (recalled && !spokenText.toLowerCase().includes('ulang')) {
      spokenText = `Panggilan ulang. ${spokenText}`;
    }

    const speakOnce = () => {
      try {
        const utterance = new SpeechSynthesisUtterance(spokenText);
        utterance.lang = 'id-ID';
        utterance.rate = rate;
        utterance.pitch = pitch;
        utterance.volume = volume;

        if (options?.voiceName) {
          const selected = this.allVoices.find((v) => v.name === options.voiceName);
          if (selected) utterance.voice = selected;
        } else if (this.indonesianVoice) {
          utterance.voice = this.indonesianVoice;
        }

        window.speechSynthesis.speak(utterance);
      } catch {
        // speech error ignore
      }
    };

    setTimeout(() => {
      try {
        window.speechSynthesis.cancel();
        speakOnce();

        if (repeatCount === 2) {
          setTimeout(() => {
            speakOnce();
          }, 4500);
        }
      } catch {
        // ignore
      }
    }, 700);
  }
}

export const soundService = new SoundService();
