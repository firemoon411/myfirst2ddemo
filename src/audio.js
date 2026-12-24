// 音效全部用 WebAudio 现场合成，不需要音频文件。
const Sound = {
  on: true,
  ctx: null,
  // 浏览器要求在点击后才能出声
  unlock() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx ||= new Ctx();
    this.ctx.resume().catch(() => {});
  },
  note(from, to, length, delay = 0, type = 'sine', volume = 0.12) {
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + length + 0.02);
  },
  play(event, color) {
    if (!this.on || !this.ctx) return;
    if (event === 'jump') this.note(300, 520, 0.14, 0, 'triangle');
    if (event === 'land') this.note(150, 85, 0.08, 0, 'sine', 0.1);
    if (event === 'switch') {
      const [a, b] = color === 'blue' ? [660, 495] : [495, 660];
      this.note(a, a, 0.09, 0, 'triangle');
      this.note(b, b, 0.16, 0.07, 'triangle');
    }
    if (event === 'road') this.note(880, 1175, 0.12, 0, 'sine', 0.035);
    if (event === 'crack') this.note(210, 150, 0.09, 0, 'square', 0.035);
    if (event === 'crumble') [190, 140, 100].forEach((f, i) => this.note(f, f * 0.6, 0.12, i * 0.06, 'triangle', 0.1));
    if (event === 'die') this.note(330, 110, 0.35, 0, 'triangle');
    if (event === 'firefly') [784, 988, 1319].forEach((f, i) => this.note(f, f, 0.22, i * 0.08));
    if (event === 'lamp') [523, 659, 784].forEach((f, i) => this.note(f, f, 0.4, i * 0.1));
    if (event === 'win') [523, 659, 784, 1047, 1319].forEach((f, i) => this.note(f, f, 0.6, i * 0.13));
  },
};
