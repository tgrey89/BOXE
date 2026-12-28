/* ---- voice and sounds of the coach ----
   Sounds() -> { unlock(), play(name), clip(bytes), start(buffer, after), on }: bell, end, clap, ok, ko, beep.
   Voice() -> { unlock(), say(text, { urgent, after }), busy(), stop(), on, can }: the voice of the phone.
   Coach(snd, voice, base) -> the same, with the recorded trainer; the voice of the phone only when a sentence is not recorded. load() -> true when the recordings are there.
   unlock() must be called in a tap: phones refuse to speak or play otherwise. */
(function (g) {
/* base.json: { sentence: [first byte, bytes, seconds] }, base.mp3: the sentences one after the other. A text is read whole, or sentence by sentence */
function Coach(snd, phone, base) { let pack = null, wait = null, until = 0, src = null, id = 0; const o = { on: true, can: true, name: 'entraîneur' }, now = () => performance.now(), kept = new Map();
  const pieces = t => { if (!pack) return null; if (pack.at[t]) return [t]; const W = t.split(/(?<=[.!?]) /), out = []; for (let i = 0; i < W.length;) { let k = W.length; for (; k > i; k--) if (pack.at[W.slice(i, k).join(' ')]) break; if (k === i) return null; out.push(W.slice(i, k).join(' ')); i = k; } return out; };
  o.load = () => wait || (wait = Promise.all([fetch(base+'.json').then(r => { if (!r.ok) throw Error('voix '+r.status); return r.json(); }), fetch(base+'.mp3').then(r => { if (!r.ok) throw Error('voix '+r.status); return r.arrayBuffer(); })]).then(([at, all]) => { pack = { at, all }; return true; }).catch(e => { console.warn(e); wait = null; return false; }));
  const buf = async t => { if (!kept.has(t)) { const [a, n] = pack.at[t]; kept.set(t, snd.clip(pack.all.slice(a, a+n))); if (kept.size > 40) kept.delete(kept.keys().next().value); } return kept.get(t); };
  o.pieces = pieces; o.busy = () => now() < until || phone.busy(); o.stop = () => { id++; until = 0; if (src) { for (const s of src) try { s.stop(); } catch (e) {} src = null; } phone.stop(); }; o.unlock = () => { phone.unlock(); };
  o.say = (text, q = {}) => { const L = pieces(text); phone.on = o.on; if (!L || !snd.ready()) return phone.say(text, q); o.stop(); const me = id, wait_ = q.after || 0, dur = L.reduce((a, t) => a+pack.at[t][2]+.12, 0); until = now()+1000*(wait_+dur)+80; if (!o.on) return; const t0 = now();
    Promise.all(L.map(buf)).then(B => { if (me !== id || !o.on) return; src = []; let at = Math.max(0, wait_-(now()-t0)/1000); for (const b of B) { src.push(snd.start(b, at)); at += b.duration+.06; } until = now()+1000*at; }).catch(e => { console.warn(e); if (me === id) phone.say(text); }); };
  return o; }
function Voice() { const S = g.speechSynthesis, o = { on: true }; let best = null, until = 0, live = null;
  const now = () => performance.now(), choose = () => { if (!S) return; const L = S.getVoices().filter(v => /^fr/i.test(v.lang)), note = v => (/fr[-_]FR/i.test(v.lang) ? 4 : 0)+(/enhanced|premium|améliorée|natural/i.test(v.name+v.voiceURI) ? 6 : 0)+(/audrey|aur[ée]lie|thomas|marie|am[ée]lie|google/i.test(v.name) ? 2 : 0)+(/compact|eloquence|grand|rocko|shelley|flo|eddy|reed|sandy/i.test(v.name+v.voiceURI) ? -5 : 0); best = L.sort((a, b) => note(b)-note(a))[0] || null; o.name = best ? best.name : ''; };
  if (S) { choose(); try { S.addEventListener('voiceschanged', choose); } catch (e) { S.onvoiceschanged = choose; } }
  o.can = !!S; o.busy = () => now() < until;
  o.stop = () => { live = null; until = 0; try { S && S.cancel(); } catch (e) {} };
  o.unlock = () => { try { if (S) { S.cancel(); S.resume(); const u = new SpeechSynthesisUtterance(' '); u.volume = 0; S.speak(u); } } catch (e) {} choose(); };
  /* some phones never tell that a sentence is over: its length gives a limit */
  o.say = (text, q = {}) => { const guess = 350+72*text.length; if (!o.on || !S) { until = now()+(o.on ? guess : .6*guess); return; } const cut = o.busy(); try { if (cut) S.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'fr-FR'; if (best) u.voice = best; u.rate = 1.08; u.volume = 1; live = u; until = now()+1.6*guess+600; u.onend = u.onerror = () => { if (live === u) { live = null; until = Math.min(until, now()+60); } }; cut ? setTimeout(() => { if (live === u) S.speak(u); }, 60) : S.speak(u); } catch (e) { until = now()+guess; } };
  return o; }
function Sounds() { const AC = g.AudioContext || g.webkitAudioContext, o = { on: true }; let c = null; o.unlock = () => { /* plays even with the silent switch on */ try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {} try { c = c || new AC(); c.resume(); const b = c.createBufferSource(); b.buffer = c.createBuffer(1, 1, 22050); b.connect(c.destination); b.start(); } catch (e) { c = null; } };
  o.ready = () => !!c; o.clip = bytes => new Promise((ok, no) => { const p = c.decodeAudioData(bytes, ok, no); if (p && p.catch) p.catch(no); }); o.start = (b, after = 0) => { if (c.state !== 'running') c.resume(); const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(c.currentTime+after); return s; };
  const tone = (f, t, d, v, type = 'sine') => { const a = c.createOscillator(), h = c.createGain(), T = c.currentTime+t; a.type = type; a.frequency.value = f; h.gain.setValueAtTime(0, T); h.gain.linearRampToValueAtTime(v, T+.004); h.gain.exponentialRampToValueAtTime(.0008, T+d); a.connect(h); h.connect(c.destination); a.start(T); a.stop(T+d+.05); };
  /* partials of a small struck bell: not harmonic */
  const bell = t => [[1, .5, 1.6], [2.02, .3, 1.1], [2.74, .22, .9], [4.1, .14, .5], [5.4, .08, .35]].forEach(([k, v, d]) => tone(620*k, t, d, v*.7));
  const clap = t => { const n = Math.floor(c.sampleRate*.03), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random()*2-1)*Math.exp(-i/n*7); const s = c.createBufferSource(), f = c.createBiquadFilter(), h = c.createGain(); f.type = 'bandpass'; f.frequency.value = 1500; h.gain.value = .9; s.buffer = b; s.connect(f); f.connect(h); h.connect(c.destination); s.start(c.currentTime+t); };
  o.play = k => { if (!c || !o.on) return; try { if (c.state !== 'running') c.resume(); if (k === 'bell') bell(0); else if (k === 'end') { bell(0); bell(.28); bell(.56); } else if (k === 'clap') { clap(0); clap(.16); clap(.32); } else if (k === 'ok') { tone(784, 0, .14, .22, 'triangle'); tone(1175, .09, .3, .26, 'triangle'); } else if (k === 'ko') { tone(196, 0, .17, .2, 'square'); tone(139, .16, .32, .2, 'square'); } else if (k === 'beep') tone(880, 0, .14, .22); } catch (e) {} };
  o.close = () => { try { c && c.close(); } catch (e) {} c = null; }; return o; }
g.Voice = Voice; g.Coach = Coach; g.Sounds = Sounds;
})(typeof window !== 'undefined' ? window : globalThis);
