// 提示音：全部用 Web Audio 现场合成，不带音频文件。页面（MAIN world）和设置面板共用这一份。
(() => {
  if (window.__gmgnSounds) return;
  let ctx = null;
  const ac = () => {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  };

  // 一个音：频率（可滑动）、波形、包络
  function tone(c, out, t, f, dur, { type = 'sine', gain = 0.3, attack = 0.004, f2 = null, harm = 0 } = {}) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur * 0.9);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t); o.stop(t + dur + 0.02);
    if (harm) tone(c, out, t, f * 2.76, dur * 0.5, { type: 'sine', gain: gain * harm, attack });   // 金属泛音
  }
  // 很短的噪声，做木头 / 敲击的「咔」
  function click(c, out, t, { gain = 0.25, freq = 2500, dur = 0.03 } = {}) {
    const len = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
    const s = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buf; bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 3; g.gain.value = gain;
    s.connect(bp).connect(g).connect(out); s.start(t);
  }

  const N = { C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880, B5: 987.77, C6: 1046.5, D6: 1174.66, E6: 1318.5, G6: 1567.98, A6: 1760, C7: 2093 };

  const SOUNDS = [
    { id: 'ding', name: '清脆叮', play: (c, o, t) => tone(c, o, t, N.G6, 0.6, { gain: 0.35, harm: 0.25 }) },
    { id: 'twin', name: '双音上扬', play: (c, o, t) => { tone(c, o, t, N.B5, 0.18, { gain: 0.3 }); tone(c, o, t + 0.12, N.E6, 0.35, { gain: 0.3 }); } },
    { id: 'chime', name: '风铃', play: (c, o, t) => [N.E6, N.G6, N.C7].forEach((f, i) => tone(c, o, t + i * 0.07, f, 0.7, { gain: 0.18, harm: 0.3 })) },
    { id: 'drop', name: '水滴', play: (c, o, t) => tone(c, o, t, 1400, 0.18, { gain: 0.35, f2: 420 }) },
    { id: 'wood', name: '木鱼', play: (c, o, t) => { click(c, o, t, { gain: 0.35, freq: 1800 }); tone(c, o, t, 620, 0.12, { type: 'triangle', gain: 0.35, attack: 0.002 }); } },
    { id: 'coin', name: '金币', play: (c, o, t) => { tone(c, o, t, N.B5, 0.08, { type: 'square', gain: 0.12 }); tone(c, o, t + 0.08, N.E6, 0.4, { type: 'square', gain: 0.12 }); } },
    { id: 'marimba', name: '马林巴', play: (c, o, t) => { tone(c, o, t, N.E5, 0.35, { gain: 0.32, harm: 0.15 }); tone(c, o, t + 0.11, N.A5, 0.45, { gain: 0.32, harm: 0.15 }); } },
    { id: 'glass', name: '玻璃杯', play: (c, o, t) => { tone(c, o, t, N.C7, 1.0, { gain: 0.16 }); tone(c, o, t, 3136, 0.7, { gain: 0.07 }); } },
    { id: 'sweep', name: '滑音', play: (c, o, t) => tone(c, o, t, 600, 0.28, { gain: 0.25, f2: 1600, type: 'triangle' }) },
    { id: 'radar', name: '雷达', play: (c, o, t) => { tone(c, o, t, N.C6, 0.12, { gain: 0.28 }); tone(c, o, t + 0.18, N.C6, 0.12, { gain: 0.28 }); } },
    { id: 'harp', name: '竖琴', play: (c, o, t) => [N.C6, N.E6, N.G6, N.C7].forEach((f, i) => tone(c, o, t + i * 0.055, f, 0.5, { type: 'triangle', gain: 0.16 })) },
    { id: 'bubble', name: '气泡', play: (c, o, t) => { tone(c, o, t, 500, 0.09, { gain: 0.3, f2: 1300 }); tone(c, o, t + 0.1, 700, 0.09, { gain: 0.25, f2: 1800 }); } },
    { id: 'tick', name: '秒表', play: (c, o, t) => { click(c, o, t, { gain: 0.4, freq: 4000, dur: 0.02 }); click(c, o, t + 0.09, { gain: 0.3, freq: 3200, dur: 0.02 }); } },
    { id: 'alert', name: '急促三连', play: (c, o, t) => [0, 0.11, 0.22].forEach((d) => tone(c, o, t + d, N.A6, 0.08, { type: 'square', gain: 0.1 })) }
  ];

  // twice：共振时同一个声音连响两遍
  function play(id, vol = 0.7, twice = false) {
    const s = SOUNDS.find((x) => x.id === id);
    if (!s) return;
    try {
      const c = ac(), out = c.createGain();
      out.gain.value = Math.max(0, Math.min(1, vol));
      out.connect(c.destination);
      const t = c.currentTime + 0.01;
      s.play(c, out, t);
      if (twice) s.play(c, out, t + 0.42);
    } catch { /* 浏览器还没允许出声时静默 */ }
  }

  window.__gmgnSounds = { list: SOUNDS.map(({ id, name }) => ({ id, name })), play };
})();
