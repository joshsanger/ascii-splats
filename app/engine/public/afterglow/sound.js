import { scores } from './scores.js';

// Build the instruments and stereo room once, on the first Sound click.
function instruments(audio) {
  const wave = (...partials) =>
    audio.createPeriodicWave(new Float32Array(partials.length + 1), new Float32Array([0, ...partials]));
  const waves = {
    keys: wave(1, 0.36, 0.08, 0.12, 0.035),
    glass: wave(1, 0.035, 0.09),
    felt: wave(1, 0.43, 0.22, 0.08, 0.045, 0.02),
    pluck: wave(1, 0.28, 0.35, 0.08, 0.12, 0.045, 0.05),
    air: wave(1, 0.12, 0.025, 0.09),
    wood: wave(1, 0.16, 0.052, 0.41, 0.025),
    reed: wave(1, 0.21, 0.29, 0.045, 0.067),
    bass: wave(1, 0.34, 0.12),
    strings: wave(1, 0.24, 0.11, 0.04, 0.02),
  };
  const noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * 0.35), audio.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  return { waves, noise };
}

function room(audio, output) {
  const reverb = audio.createConvolver();
  const impulse = audio.createBuffer(2, Math.floor(audio.sampleRate * 2.7), audio.sampleRate);
  for (let c = 0; c < 2; c++) {
    const channel = impulse.getChannelData(c);
    let filtered = 0;
    for (let i = Math.floor(0.024 * audio.sampleRate); i < channel.length; i++) {
      filtered = filtered * 0.72 + (Math.random() * 2 - 1) * 0.28;
      channel[i] = filtered * (1 - i / channel.length) ** 3.5;
    }
  }
  reverb.buffer = impulse;
  reverb.connect(output);
  return reverb;
}

function play(audio, master, reverb, bank, index) {
  const score = scores[index];
  const dt = 30 / score.bpm;
  const steps = score.bass.length;
  const hz = (note) => score.root * 2 ** (note / 12);
  const start = audio.currentTime + 0.035;
  const bus = audio.createGain();
  bus.gain.setValueAtTime(0, audio.currentTime);
  bus.gain.linearRampToValueAtTime(0.65, start + 0.075);
  bus.gain.linearRampToValueAtTime(1, start + 0.95);
  bus.connect(master);
  const send = audio.createGain();
  send.gain.value = score.wet;
  bus.connect(send).connect(reverb);

  // Only melodic voices feed the tempo-synced echo. Bass and drums stay clear.
  const lead = audio.createGain(),
    delay = audio.createDelay(2),
    repeat = audio.createGain();
  const lowpass = audio.createBiquadFilter();
  delay.delayTime.value = dt * score.echo;
  lowpass.frequency.value = 2150;
  repeat.gain.value = index === 1 ? 0.34 : 0.22;
  lead.connect(bus);
  lead.connect(delay).connect(lowpass).connect(repeat).connect(bus);
  repeat.connect(delay);

  function hit(source, output, when, volume, attack, duration, pan, filter) {
    const env = audio.createGain(),
      balance = audio.createStereoPanner();
    balance.pan.value = pan;
    env.gain.setValueAtTime(0, when);
    env.gain.linearRampToValueAtTime(volume, when + attack);
    env.gain.exponentialRampToValueAtTime(0.00001, when + attack + duration);
    if (filter) source.connect(filter).connect(env);
    else source.connect(env);
    env.connect(balance).connect(output);
    source.start(when);
    source.stop(when + attack + duration + 0.01);
  }

  function note(output, instrument, freq, when, volume, attack, decay, pan = 0) {
    const osc = audio.createOscillator();
    if (instrument) osc.setPeriodicWave(bank.waves[instrument]);
    osc.frequency.value = freq;
    hit(osc, output, when, volume, attack, decay, pan);
  }

  function strike(pitch, when, pan, volume) {
    const f = hz(pitch);
    note(lead, score.lead, f, when, volume, score.attack, score.decay, pan);
    // Brief upper partials give keys a tine, bells a metallic ring, and
    // plucked notes a pick attack. The northern lights have a slower swell.
    const partial = [2.01, 2.73, 3.003, 2.005, 0.501, 4.07, 2.002][index];
    note(
      lead,
      null,
      f * partial,
      when,
      volume * (index === 4 ? 0.6 : 0.31),
      index === 4 ? 0.64 : 0.005,
      [0.43, 1.9, 0.61, 0.23, 4.5, 0.18, 0.86][index],
      -pan,
    );
  }

  function percussion(step, when, strength) {
    if (score.kick[step] === 'x') {
      const kick = audio.createOscillator();
      kick.frequency.setValueAtTime(index === 4 ? 99 : 146, when);
      kick.frequency.exponentialRampToValueAtTime(49, when + 0.105);
      hit(kick, bus, when, 0.18 * strength, 0.006, 0.54, 0);
    }
    const rim = score.rim[step] === 'x';
    if (!rim && score.hats[step] !== 'x') return;
    const noise = audio.createBufferSource(),
      filter = audio.createBiquadFilter();
    noise.buffer = bank.noise;
    filter.type = rim ? 'bandpass' : 'highpass';
    filter.frequency.value = rim ? 1650 : 6800;
    hit(
      noise,
      bus,
      when,
      (rim ? 0.057 : 0.024) * strength,
      0.004,
      rim ? 0.26 : 0.105,
      rim ? -0.16 : 0.32,
      filter,
    );
    if (rim) note(bus, null, 238, when, 0.034 * strength, 0.002, 0.14, -0.16);
  }

  function stepAt(tick, when) {
    const bar = Math.floor(tick / steps),
      step = tick % steps;
    const row = score.bars[bar % score.bars.length],
      chord = row[0];
    const section = Math.floor(bar / score.bars.length) % 4;
    const melody = row[section === 1 || section === 3 ? 2 : 1];
    const quiet = section === 2 && bar % 8 < 4;
    const velocity = 0.91 + 0.09 * Math.cos(tick * 2.37);
    if (step === 0) {
      // Stagger the chord tones and let each harmony overlap the next.
      for (let i = 1; i <= 4; i++) {
        const f = hz(chord[i]),
          pan = (i % 2 ? -1 : 1) * (0.19 + i * 0.11);
        const level = (index === 4 ? 0.046 : 0.035) / (1 + i * 0.13);
        note(bus, 'strings', f, when + 0.039 * i, level, dt * 1.5, dt * steps * 2.8, pan);
        note(bus, null, f * 1.003, when + 0.06 * i, level * 0.65, dt * 2, dt * steps * 2.6, -pan);
      }
    }
    const bass = score.bass[step];
    if (bass !== '.' && (!quiet || !step)) {
      const root = chord[0] + (bass === '2' ? 7 : 0);
      note(bus, 'bass', hz(root < -6 ? root : root - 12), when, 0.142 * velocity, 0.036, dt * (step ? 4 : 7));
    }
    const digit = Number(melody[step]);
    if (digit) {
      const pitch = chord[1 + ((digit - 1) % 5)] + (digit > 5 ? 12 : 0);
      strike(pitch, when, 0.41 * Math.sin(tick * 0.95), 0.119 * velocity);
    }
    if (!quiet) percussion(step, when, velocity * [0.86, 0.39, 0.33, 0.77, 0.24, 0.18, 0.51][index]);
    if (score.lead === 'wood') {
      // Irregular, quiet crackles between pitched attacks.
      const spark = audio.createBufferSource();
      spark.buffer = bank.noise;
      hit(
        spark,
        bus,
        when + dt * (0.24 + 0.22 * Math.sin(tick * 13.07)),
        0.011 * velocity,
        0.001,
        0.039 + 0.037 * velocity,
        Math.sin(tick * 5.3) * 0.69,
      );
    } else if (score.lead === 'reed' && step % 2) {
      // A pair of clicks recalls the wheelsets crossing a rail joint.
      note(bus, null, 174, when + 0.071, 0.031 * velocity, 0.002, 0.119, 0.21);
    }
    // A waltz on the offbeats, light harp patterns, then a second voice
    // answering the melody as each arrangement develops.
    if (index === 2 && (step === 2 || step === 4)) {
      for (const i of [1, 3]) note(bus, 'felt', hz(chord[i]), when, 0.045, 0.01, 1.6, -0.36);
    } else if (index === 3 || (section === 1 && !digit) || section === 3) {
      const i = [1, 2, 3, 2, 4, 3, 2, 3][step];
      note(lead, 'pluck', hz(chord[i]), when + dt * 0.5, 0.038 * velocity, 0.012, 1.18, -0.44);
    }
  }

  // Schedule against the audio clock rather than the animation frame rate.
  let tick = 0;
  function schedule() {
    const now = audio.currentTime;
    if (start + tick * dt < now - 0.1) tick = Math.ceil((now - start) / dt);
    while (start + tick * dt < now + 0.29) {
      stepAt(tick, start + (tick + (tick % 2) * score.swing) * dt);
      tick++;
    }
  }
  schedule();
  const timer = setInterval(schedule, 100);
  return {
    index,
    ring(x, y) {
      // Use the audible chord, not the bar being prepared by the scheduler.
      const now = audio.currentTime;
      const bar = Math.max(0, Math.floor((now - start) / (dt * steps)));
      const chord = score.bars[bar % score.bars.length][0];
      const key = Math.min(4, Math.floor(x * 5));
      const octave = y < 0.42 ? 12 : 0;
      strike(chord[key + 1] + octave, now, x * 1.8 - 0.9, 0.15);
      if (y < 0.7) strike(chord[((key + 2) % 5) + 1] + octave, now + dt * 0.5, 0.6 - x * 1.2, 0.068);
    },
    stop(fade = 0.86) {
      clearInterval(timer);
      const now = audio.currentTime;
      const level = bus.gain.value;
      bus.gain.cancelScheduledValues(now);
      bus.gain.setValueAtTime(level, now);
      bus.gain.linearRampToValueAtTime(0, now + fade);
      setTimeout(
        () => {
          repeat.disconnect();
          delay.disconnect();
          bus.disconnect();
          send.disconnect();
        },
        fade * 1000 + 40,
      );
    },
  };
}

export function soundscape() {
  const audio = new AudioContext(),
    master = audio.createGain();
  const limiter = audio.createDynamicsCompressor();
  limiter.threshold.value = -13;
  limiter.ratio.value = 5;
  limiter.attack.value = 0.006;
  limiter.release.value = 0.24;
  master.gain.value = 0;
  master.connect(limiter).connect(audio.destination);
  const bank = instruments(audio),
    reverb = room(audio, master);
  let track, stop;
  function change(id) {
    if (track?.index === id) return;
    track?.stop();
    track = play(audio, master, reverb, bank, id);
  }
  function set(enabled, id) {
    clearTimeout(stop);
    if (enabled) {
      audio.resume();
      change(id);
    }
    master.gain.setTargetAtTime(enabled ? 1.25 : 0, audio.currentTime, enabled ? 0.09 : 0.045);
    if (!enabled)
      stop = setTimeout(() => {
        track?.stop(0);
        track = undefined;
        audio.suspend();
      }, 350);
  }
  return { set, change, ring: (x, y) => track?.ring(x, y) };
}
