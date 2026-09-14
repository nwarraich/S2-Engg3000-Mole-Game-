export class SoundManager {
  constructor() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioContextClass();
    this.buffers = new Map();
    this.activeSources = new Map();

    // Master volume routing node
    this.masterGain = this.ctx.createGain();
    this.masterGain.connect(this.ctx.destination);
  }

  unlock() {
    if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  }

  async loadSounds(soundMap) {
    const entries = Object.entries(soundMap);
    await Promise.all(
      entries.map(async ([key, url]) => {
        try {
          const res = await fetch(url);
          const arrayBuffer = await res.arrayBuffer();
          const audioBuffer = await this.ctx.decodeAudioData(arrayBuffer);
          this.buffers.set(key, audioBuffer);
        } catch (err) {
          console.error(`Failed to load sound: ${key}`, err);
        }
      }),
    );
  }

  // Updates global volume (0.0 to 1.0)
  setVolume(volume) {
    this.unlock();
    this.masterGain.gain.setValueAtTime(volume, this.ctx.currentTime);
  }

  async play(name, volume = 1.0) {
    // 1. Auto-resume context on interaction/play attempt
    if (this.ctx.state === "suspended") {
      await this.ctx.resume();
    }

    // 2. Check if buffer exists
    const buffer = this.buffers.get(name);
    if (!buffer) return;

    // 3. Stop running instance of the same sound if already playing
    if (this.activeSources.has(name)) {
      this.stop(name);
    }

    const source = this.ctx.createBufferSource();
    const soundGain = this.ctx.createGain();

    source.buffer = buffer;
    soundGain.gain.setValueAtTime(volume, this.ctx.currentTime);

    // Route: Source -> Sound Gain -> Master Gain -> Audio Output
    source.connect(soundGain);
    soundGain.connect(this.masterGain);

    // Track active playing source
    this.activeSources.set(name, source);

    source.onended = () => {
      this.activeSources.delete(name);
    };

    source.start(0);
  }

  stop(name) {
    const source = this.activeSources.get(name);
    if (source) {
      try {
        source.stop();
        source.disconnect();
      } catch (e) {
        // Handle case where source was already stopped
      }
      this.activeSources.delete(name);
    }
  }

  isPlaying(name) {
    return this.activeSources.has(name);
  }
}
