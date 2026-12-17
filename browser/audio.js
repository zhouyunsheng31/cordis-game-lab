// 浏览器版 WebAudio 合成音效与轻量背景乐：不需要任何外部音频资源。
// 所有调用都包在 try/catch 中；AudioContext 只在首次用户手势（点击开始 / 按键）后创建，
// 静音开关写入 localStorage，不影响游戏逻辑或测试。

const STORAGE_MUTE = 'cordis-arena-muted'

export function createAudio() {
  let ctx = null
  let master = null
  let musicGain = null
  let muted = false
  let musicTimer = null
  let nextNoteAt = 0
  let step = 0
  let musicPlaying = false
  let noiseBuffer = null
  let lastShotAt = 0
  let lastHitAt = 0

  try {
    muted = typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_MUTE) === '1'
  } catch {}

  function ensure() {
    if (ctx) return ctx
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)
    if (!AC) return null
    try {
      ctx = new AC()
      master = ctx.createGain()
      master.gain.value = muted ? 0 : 0.9
      master.connect(ctx.destination)
      musicGain = ctx.createGain()
      musicGain.gain.value = 0.55
      musicGain.connect(master)
      // 1.2 秒白噪声缓冲
      const len = Math.floor(ctx.sampleRate * 1.2)
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate)
      const data = noiseBuffer.getChannelData(0)
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
    } catch (error) {
      ctx = null
      master = null
    }
    return ctx
  }

  function resume() {
    const c = ensure()
    if (!c) return
    try {
      if (c.state === 'suspended') c.resume()
    } catch {}
  }

  function setMuted(value) {
    muted = !!value
    try { localStorage.setItem(STORAGE_MUTE, muted ? '1' : '0') } catch {}
    if (master && ctx) {
      try { master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.02) } catch {}
    }
    return muted
  }

  function tone(freq, duration, options = {}) {
    const c = ensure()
    if (!c || muted) return
    const {
      type = 'sine', gain = 0.06, slideTo = null, delay = 0,
      attack = 0.006, release = null, pan = 0, destination = master,
    } = options
    try {
      const t0 = c.currentTime + delay
      const osc = c.createOscillator()
      const g = c.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(freq, t0)
      if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + duration)
      const rel = release ?? Math.min(0.08, duration * 0.55)
      g.gain.setValueAtTime(0.0001, t0)
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + attack)
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(attack + 0.01, duration - rel + 0.01))
      let node = g
      if (pan && typeof c.createStereoPanner === 'function') {
        const p = c.createStereoPanner()
        p.pan.value = pan
        g.connect(p)
        node = p
      }
      osc.connect(g)
      node.connect(destination)
      osc.start(t0)
      osc.stop(t0 + duration + 0.05)
    } catch {}
  }

  function noise(duration, options = {}) {
    const c = ensure()
    if (!c || muted || !noiseBuffer) return
    const { gain = 0.08, filterType = 'lowpass', freq = 1200, freqTo = null, delay = 0 } = options
    try {
      const t0 = c.currentTime + delay
      const src = c.createBufferSource()
      src.buffer = noiseBuffer
      const filter = c.createBiquadFilter()
      filter.type = filterType
      filter.frequency.setValueAtTime(freq, t0)
      if (freqTo !== null) filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqTo), t0 + duration)
      const g = c.createGain()
      g.gain.setValueAtTime(Math.max(0.0002, gain), t0)
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)
      src.connect(filter)
      filter.connect(g)
      g.connect(master)
      src.start(t0)
      src.stop(t0 + duration + 0.02)
    } catch {}
  }

  // ============ 音效 ============
  const sfx = {
    shoot() {
      const now = performance.now()
      if (now - lastShotAt < 70) return
      lastShotAt = now
      tone(760, 0.07, { type: 'triangle', gain: 0.028, slideTo: 420 })
    },
    hit(crit = false) {
      const now = performance.now()
      if (now - lastHitAt < 35) return
      lastHitAt = now
      if (crit) {
        tone(1180, 0.1, { type: 'square', gain: 0.045, slideTo: 1660 })
        noise(0.08, { gain: 0.05, filterType: 'highpass', freq: 1800 })
      } else {
        tone(520, 0.05, { type: 'triangle', gain: 0.03, slideTo: 300 })
        noise(0.04, { gain: 0.03, filterType: 'highpass', freq: 1500 })
      }
    },
    kill(heavy = false) {
      if (heavy) {
        noise(0.32, { gain: 0.15, filterType: 'lowpass', freq: 900, freqTo: 180 })
        tone(150, 0.34, { type: 'sawtooth', gain: 0.11, slideTo: 48 })
        tone(420, 0.22, { type: 'square', gain: 0.045, slideTo: 120 })
      } else {
        noise(0.16, { gain: 0.08, filterType: 'bandpass', freq: 700, freqTo: 220 })
        tone(240, 0.14, { type: 'triangle', gain: 0.05, slideTo: 80 })
      }
    },
    pickup() {
      tone(660, 0.09, { type: 'sine', gain: 0.045, slideTo: 990 })
      tone(990, 0.12, { type: 'sine', gain: 0.035, delay: 0.05, slideTo: 1320 })
    },
    heal() {
      tone(520, 0.16, { type: 'sine', gain: 0.055, slideTo: 780 })
      tone(780, 0.22, { type: 'sine', gain: 0.045, delay: 0.09, slideTo: 1040 })
    },
    levelup() {
      const notes = [523.25, 659.25, 783.99, 1046.5]
      notes.forEach((n, i) => tone(n, 0.24, { type: 'triangle', gain: 0.07, delay: i * 0.075 }))
      tone(261.63, 0.5, { type: 'sine', gain: 0.05 })
    },
    card() {
      tone(880, 0.18, { type: 'triangle', gain: 0.06, slideTo: 1320 })
      tone(1320, 0.26, { type: 'sine', gain: 0.045, delay: 0.06 })
    },
    hurt() {
      tone(220, 0.28, { type: 'sawtooth', gain: 0.1, slideTo: 70 })
      noise(0.22, { gain: 0.1, filterType: 'lowpass', freq: 700, freqTo: 120 })
      tone(110, 0.3, { type: 'square', gain: 0.045, slideTo: 50 })
    },
    dash() {
      noise(0.22, { gain: 0.09, filterType: 'bandpass', freq: 400, freqTo: 2200 })
      tone(300, 0.16, { type: 'sine', gain: 0.04, slideTo: 900 })
    },
    shield() {
      tone(1040, 0.2, { type: 'sine', gain: 0.07, slideTo: 1560 })
      tone(1560, 0.28, { type: 'sine', gain: 0.04, delay: 0.04 })
    },
    shieldRecharge() {
      tone(680, 0.16, { type: 'sine', gain: 0.04, slideTo: 1020 })
    },
    pause(paused) {
      if (paused) tone(440, 0.12, { type: 'sine', gain: 0.05, slideTo: 330 })
      else tone(330, 0.12, { type: 'sine', gain: 0.05, slideTo: 440 })
    },
    wave() {
      tone(196, 0.32, { type: 'sawtooth', gain: 0.055, slideTo: 294 })
      tone(293.66, 0.36, { type: 'triangle', gain: 0.05, delay: 0.1 })
    },
    boss() {
      tone(98, 0.7, { type: 'sawtooth', gain: 0.1, slideTo: 65 })
      tone(146.83, 0.5, { type: 'square', gain: 0.045, delay: 0.12 })
      noise(0.5, { gain: 0.07, filterType: 'lowpass', freq: 400 })
    },
    over() {
      const notes = [392, 311.13, 261.63, 196]
      notes.forEach((n, i) => tone(n, 0.42, { type: 'triangle', gain: 0.075, delay: i * 0.16 }))
      noise(0.6, { gain: 0.05, filterType: 'lowpass', freq: 300 })
    },
    record() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5]
      notes.forEach((n, i) => tone(n, 0.3, { type: 'triangle', gain: 0.075, delay: i * 0.09 }))
    },
    click() {
      tone(620, 0.06, { type: 'triangle', gain: 0.04, slideTo: 860 })
    },
    toggleOn() {
      tone(520, 0.09, { type: 'sine', gain: 0.05, slideTo: 780 })
    },
    toggleOff() {
      tone(520, 0.09, { type: 'sine', gain: 0.05, slideTo: 300 })
    },
  }

  // ============ 轻量背景乐：柔和铺底 + 五声音阶拨弦 ============
  const SCALE = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33]
  const PATTERN = [0, 2, 4, 7, 3, 5, 2, 6, 0, 3, 5, 4, 1, 3, 6, 2]

  function scheduleMusic() {
    if (!ctx || muted || !musicPlaying) return
    const lookahead = ctx.currentTime + 0.35
    while (nextNoteAt < lookahead) {
      const idx = PATTERN[step % PATTERN.length]
      const freq = SCALE[idx]
      const t = Math.max(nextNoteAt, ctx.currentTime + 0.02)
      try {
        const osc = ctx.createOscillator()
        const g = ctx.createGain()
        osc.type = step % 4 === 0 ? 'triangle' : 'sine'
        osc.frequency.value = freq * (step % 8 === 0 ? 0.5 : 1)
        g.gain.setValueAtTime(0.0001, t)
        g.gain.exponentialRampToValueAtTime(step % 4 === 0 ? 0.028 : 0.018, t + 0.02)
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42)
        osc.connect(g)
        g.connect(musicGain)
        osc.start(t)
        osc.stop(t + 0.5)
      } catch {}
      nextNoteAt += 0.42
      step += 1
    }
  }

  function startMusic() {
    const c = ensure()
    if (!c) return
    if (musicPlaying) return
    musicPlaying = true
    nextNoteAt = c.currentTime + 0.15
    if (musicTimer) clearInterval(musicTimer)
    musicTimer = setInterval(scheduleMusic, 120)
    scheduleMusic()
  }

  function stopMusic() {
    musicPlaying = false
    if (musicTimer) {
      clearInterval(musicTimer)
      musicTimer = null
    }
  }

  function setPaused(paused) {
    if (!musicGain || !ctx) return
    try { musicGain.gain.setTargetAtTime(paused ? 0.18 : 0.55, ctx.currentTime, 0.15) } catch {}
  }

  function destroy() {
    stopMusic()
    try { ctx?.close?.() } catch {}
    ctx = null
    master = null
    musicGain = null
  }

  return {
    get muted() { return muted },
    resume,
    setMuted,
    toggleMute() { return setMuted(!muted) },
    play(name, ...args) {
      const fn = sfx[name]
      if (!fn) return
      if (!ctx) { const c = ensure(); if (c && c.state === 'suspended') { try { c.resume() } catch {} } }
      try { fn(...args) } catch {}
    },
    startMusic,
    stopMusic,
    setPaused,
    destroy,
  }
}
