// Esports Broadcast Mode — Built-in Web Speech API commentator (zero external dependencies)

const CHECK_LINES = [
  'Check! The King is under heavy fire!',
  'Sharp check—no breathing room for the monarch!',
  'Forcing check! Keep the pressure turned all the way up!',
];

const BLUNDER_LINES = [
  'Ouch—that just handed the initiative straight to the opponent!',
  'Tactical slip! Rewind the tape and protect your assets!',
  'Whoa! That leaves a gaping hole in the defenses!',
];

const BREAKTHROUGH_LINES = [
  'Bold sacrifice—the King is wide open!',
  'Masterstroke! Clean tactical precision on the board!',
  'Breakthrough! The enemy defenses just shattered!',
];

class BroadcastEngine {
  constructor() {
    this.enabled = false;
    this.muted = false;
    this.lastSpokenAt = 0;
  }

  isSupported() {
    return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  }

  setEnabled(val) {
    this.enabled = Boolean(val);
    if (!this.enabled) this.stop();
  }

  setMuted(val) {
    this.muted = Boolean(val);
    if (this.muted) this.stop();
  }

  stop() {
    if (!this.isSupported()) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore speech synthesis quirks
    }
  }

  speak(text, { priority = false } = {}) {
    if (!this.enabled || this.muted || !text || !this.isSupported()) return;
    const now = Date.now();
    if (!priority && now - this.lastSpokenAt < 950) return;

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.07;
      utter.pitch = 1.02;
      utter.volume = 0.92;
      const voices = window.speechSynthesis.getVoices?.() || [];
      const enVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('en'));
      if (enVoice) utter.voice = enVoice;
      this.lastSpokenAt = now;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore browser speech errors
    }
  }

  announceCheck() {
    const line = CHECK_LINES[Math.floor(Math.random() * CHECK_LINES.length)];
    this.speak(line);
  }

  announceBlunder(customLine) {
    const line = customLine || BLUNDER_LINES[Math.floor(Math.random() * BLUNDER_LINES.length)];
    this.speak(line, { priority: true });
  }

  announceBreakthrough(customLine) {
    const line = customLine || BREAKTHROUGH_LINES[Math.floor(Math.random() * BREAKTHROUGH_LINES.length)];
    this.speak(line, { priority: true });
  }
}

export const broadcastEngine = new BroadcastEngine();
