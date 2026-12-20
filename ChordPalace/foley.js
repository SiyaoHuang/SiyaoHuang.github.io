/* Resonant steel, wet swishes and timber under load. Every sound is
   synthesized locally. All voices share the same short hall reflections. */
Chord.Foley = (() => {
  "use strict";
  function create(ctx) {
    const bus = ctx.createGain(),
      compressor = ctx.createDynamicsCompressor(),
      output = ctx.createGain();
    const sampleRate = ctx.sampleRate,
      random = Chord.Atelier.seeded(3929);
    compressor.threshold.value = -17;
    compressor.knee.value = 14;
    compressor.ratio.value = 5.8;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.175;
    bus.connect(compressor);
    compressor.connect(output);
    output.gain.value = 0.76;
    output.connect(ctx.destination);
    const bank = ctx.createBuffer(1, Math.ceil(sampleRate * 2), sampleRate);
    const samples = bank.getChannelData(0);
    for (let j = 0; j < samples.length; j++) samples[j] = random() * 2 - 1;
    const space = ctx.createGain();
    space.gain.value = 0.33;
    for (const [t, g, pan] of [
      [0.043, 0.37, -0.77],
      [0.087, 0.31, 0.81],
      [0.166, 0.18, 0.36],
      [0.254, 0.12, -0.5],
    ]) {
      const delay = ctx.createDelay(),
        volume = ctx.createGain(),
        side = ctx.createStereoPanner(),
        air = ctx.createBiquadFilter();
      volume.gain.value = g;
      air.type = "lowpass";
      air.frequency.value = 2600;
      delay.delayTime.value = t;
      side.pan.value = pan;
      space.connect(delay);
      delay.connect(volume);
      volume.connect(air);
      air.connect(side);
      side.connect(bus);
    }
    let lastStep = -100;
    function play(type, pan = 0, gain = 1) {
      const start = ctx.currentTime;
      if (type === "step" && start - lastStep < 0.109) return;
      if (type === "step") lastStep = start;
      const channel = ctx.createStereoPanner();
      channel.pan.value = Math.max(-1, Math.min(1, pan));
      channel.connect(bus);
      channel.connect(space);
      function envelope(node, at, attack, duration, level) {
        const v = ctx.createGain(),
          t = start + at;
        v.gain.setValueAtTime(0.00001, t);
        v.gain.linearRampToValueAtTime(Math.max(0.0002, level * gain), t + attack);
        v.gain.exponentialRampToValueAtTime(0.00001, t + attack + duration);
        node.connect(v);
        v.connect(channel);
        return t + attack + duration + 0.007;
      }
      function note(f, to, volume, length, delay = 0, rise = 0.002) {
        const o = ctx.createOscillator();
        o.frequency.setValueAtTime(f, start + delay);
        o.frequency.exponentialRampToValueAtTime(to, start + delay + length * 0.67);
        const stop = envelope(o, delay, rise, length, volume);
        o.start(start + delay);
        o.stop(stop);
      }
      function air(f, to, volume, length, delay = 0, rise = 0.003, q = 0.74) {
        const n = ctx.createBufferSource(),
          bp = ctx.createBiquadFilter();
        n.buffer = bank;
        n.loop = true;
        bp.type = "bandpass";
        bp.Q.value = q;
        bp.frequency.setValueAtTime(f, start + delay);
        bp.frequency.exponentialRampToValueAtTime(to, start + delay + length * 0.8);
        const stop = envelope(bp, delay, rise, length, volume);
        n.connect(bp);
        n.start(start + delay, random() * 1.37);
        n.stop(stop);
      }
      function drum(delay, level) {
        note(133, 42, 0.34 * level, 0.78, delay, 0.005);
        note(68, 45, 0.21 * level, 1.16, delay, 0.01);
        air(187, 64, 0.64 * level, 0.43, delay);
        air(1040, 530, 0.32 * level, 0.075, delay);
      }
      function shards(n, delay, hot) {
        for (let j = 0; j < n; j++) {
          const at = delay + random() ** 1.35 * (hot ? 0.49 : 0.35);
          const p = (hot ? 2270 : 730) + random() * (hot ? 3720 : 1480);
          air(p, p * 0.51, 0.082 + random() * 0.21, 0.044 + random() * 0.12, at, 0.001, hot ? 1 : 2.1);
        }
      }
      switch (type) {
        case "raise":
          // A silk drag and the faint ring of the floating guard.
          air(380, 1190, 0.19, 0.19, 0, 0.038);
          air(5420, 1350, 0.094, 0.158, 0.016, 0.018);
          note(1621, 1588, 0.017, 0.142, 0.035);
          break;
        case "grip":
          air(1820, 415, 0.188, 0.075);
          note(314, 117, 0.067, 0.083);
          note(1004, 948, 0.019, 0.148, 0.005);
          break;
        case "guard":
          note(404, 289, 0.157, 0.185);
          note(781, 651, 0.071, 0.27, 0.009);
          air(2610, 710, 0.52, 0.086);
          air(497, 167, 0.45, 0.181, 0.012);
          break;
        case "repel":
          note(295, 79, 0.254, 0.25);
          note(1191, 1042, 0.155, 0.292);
          note(2321, 2020, 0.064, 0.44, 0.008);
          note(3714, 3362, 0.056, 0.32);
          air(5290, 1940, 0.75, 0.084);
          air(1477, 323, 0.88, 0.28, 0.028, 0.017);
          shards(6, 0.017, true);
          break;
        case "break":
          drum(0, 0.85);
          for (const hz of [931, 1422, 2433, 3527]) note(hz, hz * 0.88, 0.101, 1.01, 0.011 * random());
          air(4410, 2270, 0.97, 0.096);
          air(598, 87, 0.69, 0.586, 0.022, 0.024);
          shards(9, 0.043, true);
          break;
        case "steel":
          for (const [hz, level, decay] of [
            [1287, 0.17, 0.67],
            [1983, 0.085, 0.77],
            [2701, 0.057, 0.46],
            [4360, 0.057, 0.72],
            [798, 0.077, 0.36],
          ])
            note(hz, hz * 0.996, level, decay);
          note(232, 96, 0.145, 0.26);
          air(4200, 2300, 0.56, 0.101);
          air(860, 220, 0.31, 0.22, 0.013);
          shards(5, 0.018, true);
          break;
        case "strike":
        case "finish":
        case "injury": {
          const heavy = type !== "strike";
          note(heavy ? 152 : 206, heavy ? 39 : 70, 0.36, heavy ? 0.52 : 0.28);
          air(438, 91, 0.94, heavy ? 0.37 : 0.22);
          air(3300, 600, 0.68, 0.123);
          air(1290, 295, 0.47, 0.17, 0.031);
          for (let j = 0; j < (heavy ? 8 : 4); j++) {
            const f = 380 + random() * 816;
            air(f, f * 0.47, 0.32, 0.064 + random() * 0.088, 0.026 + random() * 0.119, 0.002, 1.72);
          }
          if (heavy) {
            note(74, 58, 0.18, 0.53, 0.021);
            air(116, 53, 0.66, 1.7, 0.03);
          }
          if (type === "injury") note(2150, 2085, 0.044, 1.54, 0.038, 0.038);
          break;
        }
        case "wood":
        case "tower": {
          const large = type === "tower";
          drum(0, large ? 1.12 : 0.6);
          const count = large ? 13 : 4;
          for (let j = 0; j < count; j++) {
            const at = 0.015 + random() ** 1.7 * (large ? 1.16 : 0.29),
              f = 186 + random() * 392;
            air(2530, 380, 0.19 + random() * 0.49, 0.08 + random() * 0.241, at, 0.001, 1.24);
            note(f, f * 0.54, 0.04 + random() * 0.068, 0.139, at);
          }
          if (large) {
            air(102, 54, 0.94, 2.83, 0.11, 0.24);
            note(93, 42, 0.14, 2.18, 0.217, 0.087);
            air(290, 80, 0.57, 2.67, 0.489, 0.34);
            drum(0.65, 0.56);
            drum(1.18, 0.37);
          }
          break;
        }
        case "step":
          air(580, 124, 0.26, 0.21);
          air(1930, 672, 0.112, 0.112, 0.078);
          note(156 + random() * 25, 81, 0.091, 0.12);
          note(319, 193, 0.027, 0.24, 0.015);
          break;
        case "water":
          channel.pan.setValueAtTime(-pan, start);
          channel.pan.linearRampToValueAtTime(pan, start + 0.19);
          air(471, 137, 0.41, 0.38, 0, 0.082);
          air(3740, 850, 0.39, 0.28, 0.004, 0.071);
          note(1480 + random() * 208, 426, 0.04, 0.275, 0.008, 0.065);
          air(5350, 1840, 0.262, 0.6, 0.083, 0.053);
          shards(8, 0.067, false);
          break;
        case "flame":
          channel.pan.setValueAtTime(-pan, start);
          channel.pan.linearRampToValueAtTime(pan, start + 0.185);
          air(288, 65, 0.87, 0.71, 0, 0.065);
          air(1130, 178, 0.61, 0.532, 0.013, 0.078);
          air(5390, 780, 0.36, 0.49, 0.014, 0.089);
          note(193, 50, 0.157, 0.363, 0.033, 0.048);
          shards(8, 0.107, true);
          break;
        case "focus":
          air(4600, 330, 0.24, 0.61, 0.01, 0.052);
          note(1472, 1461, 0.049, 0.89);
          note(194, 161, 0.082, 0.56, 0, 0.02);
          break;
        case "landing":
          drum(0, 1.12);
          air(270, 72, 0.7, 0.91);
          shards(5, 0, false);
          break;
        case "breath":
          air(533, 141, 0.24, 0.64, 0, 0.035);
          break;
      }
    }
    return { bus, play };
  }
  return { create };
})();
