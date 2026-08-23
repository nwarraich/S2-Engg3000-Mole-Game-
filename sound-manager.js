export class SoundManager {
  constructor() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioContextClass();
    this.buffers = new Map();

    this.activeSources = new Map();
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

  play(name, volume = 1.0) {
    const buffer = this.buffers.get(name);
    if (!buffer || this.ctx.state === "suspended") return;

    const source = this.ctx.createBufferSource();
    const gainNode = this.ctx.createGain();

    source.buffer = buffer;
    gainNode.gain.value = volume;

    source.connect(gainNode);
    gainNode.connect(this.ctx.destination);

    source.start(0);
  }

  stop(name) {
    const source = this.activeSources.get(name);
    if (source) {
      source.stop();
      source.disconnect();
      this.activeSources.delete(name);
    }
  }

  isPlaying(name) {
    return this.activeSources.has(name);
  }
}
