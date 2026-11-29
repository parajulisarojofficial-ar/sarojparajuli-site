/**
 * ============================================================================
 * SUPER TYPIST — Web Audio API Sound Effects Synthesizer
 * Zero external audio assets (100% strict CSP compliant)
 * Modes: 'soft' (kid-friendly warm tap), 'mechanical' (tactile switch), 'off'
 * ============================================================================
 */

(function (global) {
  "use strict";

  let ctx = null;
  let noiseBuffer = null;
  let mode = "soft";
  let masterVolume = 0.55;

  function ensureContext() {
    if (mode === "off") return null;
    try {
      if (!ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return null;
        ctx = new AudioCtx();
      }
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      if (!noiseBuffer && ctx) {
        const sampleRate = ctx.sampleRate;
        const length = Math.floor(sampleRate * 0.04);
        const buf = ctx.createBuffer(1, length, sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < length; i += 1) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.25));
        }
        noiseBuffer = buf;
      }
      return ctx;
    } catch (e) {
      return null;
    }
  }

  function setMode(nextMode) {
    if (nextMode === "soft" || nextMode === "mechanical" || nextMode === "off") {
      mode = nextMode;
    }
  }

  function getMode() {
    return mode;
  }

  function setVolume(vol) {
    const n = Number(vol);
    if (Number.isFinite(n)) {
      masterVolume = Math.max(0, Math.min(1, n));
    }
  }

  function playKey(char) {
    if (mode === "off") return;
    const ac = ensureContext();
    if (!ac) return;

    const now = ac.currentTime;
    const isSpace = char === " ";
    const jitter = (Math.random() - 0.5) * 28;

    if (mode === "soft") {
      // Gentle warm wooden key tap
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "triangle";
      const baseFreq = isSpace ? 210 : 420 + ((char ? char.charCodeAt(0) : 65) % 12) * 14 + jitter;
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.55, now + 0.045);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16 * masterVolume, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.06);
      return;
    }

    // Mechanical tactile switch (crisp transient click + body thock)
    if (noiseBuffer) {
      const noise = ac.createBufferSource();
      noise.buffer = noiseBuffer;
      const filter = ac.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(isSpace ? 1500 : 2800 + jitter * 8, now);
      filter.Q.setValueAtTime(2.2, now);

      const nGain = ac.createGain();
      nGain.gain.setValueAtTime(0.28 * masterVolume, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(ac.destination);
      noise.start(now);
      noise.stop(now + 0.032);
    }

    const thock = ac.createOscillator();
    const tGain = ac.createGain();
    thock.type = "sine";
    thock.frequency.setValueAtTime(isSpace ? 135 : 195 + jitter * 0.5, now);
    thock.frequency.exponentialRampToValueAtTime(65, now + 0.04);

    tGain.gain.setValueAtTime(0.18 * masterVolume, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

    thock.connect(tGain);
    tGain.connect(ac.destination);
    thock.start(now);
    thock.stop(now + 0.05);
  }

  function playBackspace() {
    if (mode === "off") return;
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;

    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.04);

    gain.gain.setValueAtTime(0.12 * masterVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  function playError() {
    if (mode === "off") return;
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;

    // Gentle muted low nudge (never harsh)
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.11);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22 * masterVolume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  function playTick() {
    if (mode === "off") return;
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;

    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, now);
    gain.gain.setValueAtTime(0.09 * masterVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  function playNotes(freqs, stepSec, durationSec) {
    if (mode === "off") return;
    const ac = ensureContext();
    if (!ac) return;
    const start = ac.currentTime;

    freqs.forEach((freq, i) => {
      const t = start + i * stepSec;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.18 * masterVolume, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + durationSec);

      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(t);
      osc.stop(t + durationSec + 0.02);
    });
  }

  function playStationComplete() {
    playNotes([523.25, 659.25, 783.99], 0.075, 0.28); // C5 -> E5 -> G5
  }

  function playDayComplete() {
    playNotes([523.25, 659.25, 783.99, 1046.5], 0.085, 0.42); // C5 -> E5 -> G5 -> C6
  }

  global.SuperTypistAudio = {
    setMode,
    getMode,
    setVolume,
    playKey,
    playBackspace,
    playError,
    playTick,
    playStationComplete,
    playDayComplete
  };
})(window);
