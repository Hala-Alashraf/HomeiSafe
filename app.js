'use strict';
const $ = s => document.querySelector(s);
const LV = ['Silent logging', 'Ambient cue', 'Notification', 'Interruptive alert'];
const N = {straightener: 'Hair straightener', iron: 'Iron', ac: 'Bedroom AC', heater: 'Water heater', lights: 'Lights'};
const DATA = {
  location: ['Phone location', 'to know when you leave or are close to home'],
  home: ['Door and room sensors', 'to tell whether anyone is home'],
  plugs: ['Plugs and appliances', 'to see what is still running'],
  weather: ['Outside temperature', 'to time the AC on hot days'],
  belongings: ['Belongings list', 'to remind you of your work badge']
};
const GATE = {Phone: 'location', Door: 'home', Rooms: 'home', Outside: 'weather', Running: 'plugs'};
const RULE = 'Holds back the water-heater suggestion on hot days';
const BASE = ['Usually gets home around 4:30'];
const sn = (p, d, r, o, run) => ({Phone: p, Door: d, Rooms: r, Outside: o, Running: run});

const SC = [
  {name: 'Scenario 1: Heat tools left on', dev: {straightener: 1, iron: 1, ac: 0, heater: 0, lights: 1}, steps: [
    {t: 'Tue 7:28', title: 'She is still getting ready', lv: 0,
      sense: sn('At home', 'Open', 'Bedroom occupied', '—', 'Straightener 31 min, iron 16 min'),
      log: 'Logged quietly: straightener and iron are on. You are in the room, so I am not interrupting.'},
    {t: 'Tue 7:30', title: 'Signals disagree (uncertain)', lv: 1,
      sense: sn('Left home', 'Closed', 'Bedroom sensor offline', '—', 'Straightener 33 min, iron 18 min'),
      card: {kind: 'Not sure', short: 'Not sure anyone is home. Turn off straightener and iron?',
        title: 'I am not sure the house is empty. Turn off the hair straightener and iron anyway?',
        note: 'Your phone left, but the bedroom sensor is offline. I have not touched anything.',
        reason: 'Checked: straightener, iron. Not confirmed: bedroom.',
        ev: ['Phone left home', 'Front door closed', 'Bedroom sensor: no signal'],
        items: [{d: 'straightener', a: 0}, {d: 'iron', a: 0}], ok: 'Turn off anyway', mod: 'Pick which', no: 'Leave on'}},
    {t: 'Tue 7:32', title: 'All signals agree', lv: 3,
      sense: sn('Left home', 'Closed', 'All rooms empty', '—', 'Straightener 35 min, iron 20 min'),
      card: {kind: 'Heat tools still on', short: 'Heat tools still on. Turn them off?',
        title: 'Your hair straightener and iron are still on and nobody is home. Turn them off?',
        reason: 'You left at 7:32 and both have been running with no one in the room.',
        ev: ['Phone left home at 7:32', 'Front door closed', 'All rooms empty', 'Straightener on 35 min, iron on 20 min'],
        items: [{d: 'straightener', a: 0}, {d: 'iron', a: 0, learn: 'Leaves the iron on when you leave (someone else may use it)'}],
        remind: 'Work badge', ok: 'Turn both off', mod: 'Pick which', no: 'Leave on',
        voice: [{say: 'Turn off only the straightener', key: 'straightener', sel: ['straightener']}],
        fb: {title: 'It is 7:30, your usual leaving time. Are your straightener and iron still on?', reason: 'I cannot see your location, so I am using your usual time.'}}}
  ]},
  {name: 'Scenario 2: Saving energy', dev: {straightener: 0, iron: 0, ac: 1, heater: 1, lights: 1, temp: 24}, steps: [
    {t: 'Wed 7:25', title: 'Leaving for work', lv: 2, auto: 1,
      sense: sn('Left home', 'Closed', 'All rooms empty', '—', 'AC and heater on since 6:30'),
      card: {kind: 'Nobody is home', short: 'AC and heater on, nobody home. Turn off?',
        title: 'Nobody is home. Turn off the AC and the water heater?',
        reason: 'You left at 7:25 and both have been running since 6:30.',
        ev: ['Phone left home at 7:25', 'Front door closed', 'All rooms empty', 'AC and heater on since 6:30'],
        items: [{d: 'ac', a: 0}, {d: 'heater', a: 0}], ok: 'Turn both off', mod: 'Pick which', no: 'Leave on',
        fb: {title: 'It is 7:30, your usual leaving time. Are the AC and water heater still on?', reason: 'I cannot see your location, so I am using your usual time.'}}},
    {t: 'Wed 4:10 pm', title: 'Almost home', lv: 2, dev: {ac: 0, heater: 0, lights: 0},
      sense: sn('20 min from home', 'Closed', 'All rooms empty', '41 °C', 'AC and heater off'),
      card: {kind: 'Almost home', short: 'Almost home. Turn on AC 24 °C and heater?',
        title: 'Turn on the AC at 24 °C and start the water heater?',
        reason: 'You usually get home around 4:30, and it is 41 °C outside.',
        ev: ['You are about 20 minutes from home', 'It is 41 °C outside', 'Usual arrival around 4:30'],
        items: [{d: 'ac', a: 1, t: 24}, {d: 'heater', a: 1, learn: RULE}], ok: 'Do both', mod: 'Change it', no: 'Not now',
        voice: [{say: 'Set the AC to 26 and skip the water heater', key: '26', sel: ['ac'], t: 26}],
        fb: {title: 'It is 4:10, close to your usual arrival time. Turn on the AC and water heater?', reason: 'I cannot see your location, so I am using your usual time.'}}}
  ]}
];

let consent, agreed, auto, learned, sc, si, dev, feed, tab;
function fresh() { consent = {location: 1, home: 1, plugs: 1, weather: 1, belongings: 1}; agreed = false; auto = true; learned = [...BASE]; tab = 'home'; start(0); }
function start(k) { sc = k; si = -1; dev = {...SC[k].dev}; feed = []; }

function say(t) {
  $('#live').textContent = t;
  if ($('#oSpeak').checked && window.speechSynthesis) { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(t)); }
}
const all = f => f.c.items.map(x => x.d);
const chips = f => [{say: 'Accept', sel: all(f)}, ...(f.c.voice || []), {say: 'Reject', sel: []}];

function mk(c, lv) {
  c = JSON.parse(JSON.stringify(c)); c.lv = lv;
  if (!consent.location && c.fb) Object.assign(c, c.fb);
  const before = c.items.length;
  c.items = c.items.filter(x => !(x.learn && learned.includes(x.learn)));
  if (c.items.length < before) c.note = 'I skipped the water heater because you usually decline it on hot days. You can change this in Learned.';
  return {type: 'card', c, state: 'open', done: 0, ev: 0};
}

function enter(i) {
  const S = SC[sc].steps[i]; si = i;
  feed = feed.filter(f => f.done);
  Object.assign(dev, S.dev || {});
  if (S.auto) {
    if (auto) { const p = {...dev}; dev.lights = 0; feed.push({type: 'auto', done: 1, undo: p}); }
    else feed.push({type: 'log', done: 1, text: 'Automatic actions are off, so I did not touch the lights.'});
  }
  if (S.log) feed.push({type: 'log', done: 1, text: S.log});
  if (S.card) {
    if (!consent.plugs) feed.push({type: 'log', done: 1, text: 'Plug data is off, so I cannot check your devices.'});
    else {
      const f = mk(S.card, S.lv); feed.push(f); say(f.c.title);
      const w = $('#watch'); w.classList.remove('buzz'); void w.offsetWidth; w.classList.add('buzz');
      if (navigator.vibrate) navigator.vibrate([80, 40, 80]);
    }
  }
  tab = 'home'; render();
}

function choose(f, sel, t) {
  const prev = {...dev}, ok = [], lr = [];
  f.c.items.forEach(it => {
    if (sel.includes(it.d)) {
      dev[it.d] = it.a;
      if (it.t) dev.temp = t || it.t;
      ok.push(N[it.d] + (it.a ? (it.t ? ' on at ' + dev.temp + ' °C' : ' on') : ' off'));
    } else if (it.learn && !learned.includes(it.learn)) { learned.push(it.learn); lr.push(it.learn); }
  });
  f.state = 'res'; f.done = 1; f.undo = prev; f.lr = lr; f.changed = ok.length > 0;
  f.msg = (ok.length ? 'Done: ' + ok.join(' and ') + '.' : 'Nothing changed. Everything stays as it is.') +
    (lr.length ? ' I learned: ' + lr.join('; ') + '. You can change this in Learned.' : '');
  say(f.msg); render();
}

function voice(f, t) {
  t = t.toLowerCase();
  const v = (f.c.voice || []).find(x => t.includes(x.key));
  if (v) return choose(f, v.sel, v.t);
  if (/reject|leave|don.t|\bno\b/.test(t)) return choose(f, []);
  if (/accept|yes|okay|\bok\b|turn/.test(t)) return choose(f, all(f));
  f.hint = 'I did not understand “' + t + '”. Nothing changed.'; render();
}
function mic(f) {
  const R = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!R) { f.hint = 'Voice recognition is not available in this browser. Tap a phrase to simulate it.'; return render(); }
  const r = new R(); r.lang = 'en-US';
  r.onresult = e => voice(f, e.results[0][0].transcript);
  r.onerror = () => { f.hint = 'I did not catch that. Try again or tap a phrase.'; render(); };
  f.hint = 'Listening…'; render(); r.start();
}

function cardHTML(f, i) {
  if (f.type === 'log') return `<p class="res" role="status" data-f="${i}">${f.text}</p>`;
  if (f.type === 'auto') return `<div class="res" data-f="${i}" role="status" data-lens="Graduated automation: low risk, with Undo"><p>${f.undo ? '✓ Done automatically: lights off in 3 empty rooms (low risk).' : 'Undone. Lights are back on.'}</p>${f.undo ? '<button data-a="undo">Undo</button>' : ''}</div>`;
  const c = f.c;
  if (f.state === 'res') return `<div data-f="${i}" class="res" role="status" data-lens="Feedback: confirms what happened"><p>✓ ${f.msg}</p>${f.undo ? `<button data-a="undo">${f.changed ? 'Undo' : 'Change my mind'}</button>` : ''}</div>`;
  let h = `<article data-f="${i}" class="card l${c.lv}" data-lens="Effectiveness: catches a forgotten task"><p class="kind">${LV[c.lv]}: ${c.kind}</p><h3>${c.title}</h3>${c.note ? `<p class="small">${c.note}</p>` : ''}<p class="why" data-lens="Visibility: the reason">Why: ${c.reason}</p><button class="lnk" data-a="ev" aria-expanded="${!!f.ev}">${f.ev ? 'Hide' : 'Show'} evidence</button>${f.ev ? `<ul class="evl">${c.ev.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}`;
  if (c.remind && consent.belongings) h += `<label class="rem"><input type="checkbox"> Don’t forget: ${c.remind}</label>`;
  if (f.state === 'mod') {
    h += `<fieldset class="mod"><legend>Choose what to do</legend>${c.items.map(x => `<label><input type="checkbox" data-d="${x.d}" checked> ${N[x.d]} ${x.a ? 'on' : 'off'}</label>${x.t ? `<label>Temperature <input type="number" min="18" max="30" value="${x.t}" data-t> °C</label>` : ''}`).join('')}<div class="btns2"><button class="ok" data-a="apply">Apply</button><button data-a="cancel">Cancel</button></div></fieldset>`;
  } else if (f.state === 'wrong') {
    h += `<div class="mod"><p>What went wrong?</p><button data-a="why">My phone stayed home</button><button data-a="why">Someone is home</button><button data-a="cancel">Back</button></div>`;
  } else {
    h += `<div class="btns" data-lens="Consistency: same three options every time"><button class="ok" data-a="ok">✓ Accept<small>${c.ok}</small></button><button data-a="mod">✎ Modify<small>${c.mod}</small></button><button data-a="no">✕ Reject<small>${c.no}</small></button></div>`;
    h += `<div class="voice" data-lens="Beyond the screen: voice reply"><button data-a="mic">🎤 Reply by voice</button>${chips(f).map((x, k) => `<button class="chip" data-a="chip" data-s="${k}">“${x.say}”</button>`).join('')}<p class="small" aria-live="polite">${f.hint || ''}</p></div><button class="lnk" data-a="wrong">Not right?</button>`;
  }
  return h + '</article>';
}

function screenHTML() {
  const tg = (k, n, w) => `<label class="tg"><input type="checkbox" data-k="${k}" ${consent[k] ? 'checked' : ''}><span><b>${n}</b><br>${w}</span></label>`;
  const tgs = Object.entries(DATA).map(([k, [n, w]]) => tg(k, n, w)).join('');
  if (!agreed) return `<div class="pad"><h2>Set up HomeiSafe</h2><p class="small">Nothing is collected until you agree. You can change each choice later in Privacy.</p>${tgs}<p class="small">If location is off, I fall back to time-based reminders.</p><button class="ok" data-a="agree" style="width:100%">Agree and start</button></div>`;
  if (tab === 'learned') return `<div class="pad"><h2>What HomeiSafe learned</h2><p class="small">Edit or reset anything here.</p><ul class="ll">${learned.map((x, n) => `<li>${x}<button data-a="rm" data-n="${n}">Remove</button></li>`).join('') || '<li>Nothing learned yet.</li>'}</ul><label class="tg"><input type="checkbox" data-auto ${auto ? 'checked' : ''}><span><b>Turn off lights in empty rooms automatically</b><br>Low-risk action. You can always undo it.</span></label><button data-a="reset">Reset what was learned</button></div>`;
  if (tab === 'privacy') return `<div class="pad"><h2>Your data</h2><p class="small">Switch off anything you no longer want to share. In this prototype nothing leaves your browser.</p>${tgs}<button data-a="del">Delete all my data</button> <button data-a="setup">Review setup</button></div>`;
  if (!feed.length) return `<div class="pad empty"><h2>Nothing needs you right now</h2><p class="small">${si < 0 ? 'Press “Next event” in the control room to start the story.' : 'HomeiSafe is watching quietly.'}</p></div>`;
  return feed.map((f, i) => cardHTML(f, i)).reverse().join('');
}

function side() {
  const st = si < 0 ? null : SC[sc].steps[si];
  $('#clock').textContent = st ? st.t : '--:--';
  $('#sense').innerHTML = st ? Object.entries(st.sense).map(([k, v]) => `<dt>${k}</dt><dd>${consent[GATE[k]] ? v : 'Not shared (off)'}</dd>`).join('') : '<dd>Waiting for the story to start</dd>';
  $('#ladder').innerHTML = LV.map((n, k) => `<li class="${st && st.lv === k ? 'cur' : ''}">${n}</li>`).join('');
  $('#scn').innerHTML = SC.map((s, k) => `<button data-sc="${k}" aria-pressed="${k === sc}">${s.name}</button>`).join('');
  $('#steps').innerHTML = SC[sc].steps.map((s, k) => `<li><button data-go="${k}" ${k === si ? 'aria-current="step"' : ''}><b>${s.t}</b> ${s.title}<small>${LV[s.lv]}</small></button></li>`).join('');
  $('#plugs').innerHTML = ['straightener', 'iron', 'ac', 'heater', 'lights'].map(k => `<li><span class="led ${dev[k] ? 'on' : ''}" aria-hidden="true"></span><b>${N[k]}</b> ${dev[k] ? 'ON' + (k === 'ac' && dev.temp ? ' · ' + dev.temp + ' °C' : '') : 'OFF'}</li>`).join('');
  const o = feed.find(f => f.type === 'card' && !f.done);
  $('#watch').innerHTML = `<h4>HomeiSafe</h4>${!o ? '<p>No alerts</p>' : o.state === 'mod' ? '<p>Continue on your phone</p>' : `<p>${o.c.short}</p><p class="small">${o.c.reason}</p><div class="wb" data-lens="Consistency: same three options"><button data-w="ok" aria-label="Accept">✓</button><button data-w="mod" aria-label="Modify on phone">✎</button><button data-w="no" aria-label="Reject">✕</button></div>`}`;
  $('#back').disabled = si < 1; $('#next').disabled = si >= SC[sc].steps.length - 1;
  document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'));
}
function render() { side(); $('#screen').innerHTML = screenHTML(); }

$('#screen').onclick = e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, fe = b.closest('[data-f]'), f = fe && feed[+fe.dataset.f];
  if (a === 'agree') { agreed = true; }
  else if (a === 'setup') { agreed = false; }
  else if (a === 'del') { learned = []; feed = []; si = -1; dev = {...SC[sc].dev}; }
  else if (a === 'reset') { learned = [...BASE]; }
  else if (a === 'rm') { learned.splice(+b.dataset.n, 1); }
  else if (a === 'undo') {
    Object.assign(dev, f.undo); f.undo = null;
    if (f.type === 'card') {
      (f.lr || []).forEach(r => { const n = learned.indexOf(r); if (n > -1) learned.splice(n, 1); });
      f.lr = []; f.state = 'open'; f.done = 0; f.ev = 0; f.hint = '';
    }
    say('Back to your choice');
  }
  else if (a === 'ev') { f.ev = !f.ev; }
  else if (a === 'ok') return choose(f, all(f));
  else if (a === 'no') return choose(f, []);
  else if (a === 'mod') { f.state = 'mod'; }
  else if (a === 'cancel') { f.state = 'open'; }
  else if (a === 'wrong') { f.state = 'wrong'; }
  else if (a === 'why') {
    f.state = 'res'; f.done = 1; f.undo = null;
    f.msg = 'No action taken. Thanks. When your phone and sensors disagree I will ask first.';
    if (!learned.includes('Asks first when your phone and sensors disagree')) learned.push('Asks first when your phone and sensors disagree');
    say(f.msg);
  }
  else if (a === 'apply') {
    const sel = [...fe.querySelectorAll('[data-d]:checked')].map(x => x.dataset.d), t = fe.querySelector('[data-t]');
    return choose(f, sel, t ? +t.value : null);
  }
  else if (a === 'chip') { const c = chips(f)[+b.dataset.s]; return choose(f, c.sel, c.t); }
  else if (a === 'mic') return mic(f);
  render();
};
$('#screen').onchange = e => {
  const t = e.target;
  if (t.dataset.k) { consent[t.dataset.k] = t.checked ? 1 : 0; side(); }
  if (t.hasAttribute('data-auto')) auto = t.checked;
};
document.querySelector('.tabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) { tab = b.dataset.tab; render(); } };
$('#scn').onclick = e => { const b = e.target.closest('[data-sc]'); if (b) { start(+b.dataset.sc); render(); } };
$('#steps').onclick = e => { const b = e.target.closest('[data-go]'); if (b) enter(+b.dataset.go); };
$('#next').onclick = () => enter(si + 1);
$('#back').onclick = () => enter(si - 1);
$('#restart').onclick = () => { start(sc); render(); };
$('#wipe').onclick = () => { fresh(); render(); };
$('#watch').onclick = e => {
  const b = e.target.closest('[data-w]'), f = feed.find(x => x.type === 'card' && !x.done);
  if (!b || !f) return;
  if (b.dataset.w === 'ok') choose(f, all(f));
  else if (b.dataset.w === 'no') choose(f, []);
  else { f.state = 'mod'; tab = 'home'; render(); }
};
$('#oBig').onchange = e => document.body.classList.toggle('big', e.target.checked);
$('#oHC').onchange = e => document.body.classList.toggle('hc', e.target.checked);
$('#oLens').onchange = e => document.body.classList.toggle('lens', e.target.checked);


// Test mode: hides the Wizard-of-Oz parts; the operator drives the story with the keyboard.
function setTest(on) {
  document.body.classList.toggle('test', on);
  if (on) { document.body.classList.remove('lens'); $('#oLens').checked = false; }
  $('#op').hidden = true;
}
document.addEventListener('keydown', e => {
  const t = e.target, typing = t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && t.type !== 'checkbox');
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  const c = e.code;
  if (c === 'KeyH') setTest(!document.body.classList.contains('test'));
  else if (c === 'KeyN' && si < SC[sc].steps.length - 1) enter(si + 1);
  else if (c === 'KeyB' && si >= 1) enter(si - 1);
  else if (c === 'Digit1' || c === 'Digit2') { start(c === 'Digit1' ? 0 : 1); render(); }
  else if (c === 'KeyR' && e.shiftKey) { fresh(); render(); }
  else if (c === 'KeyR') { start(sc); render(); }
  else return;
  e.preventDefault();
});
// Touch devices (phone/iPad): triple-tap the invisible top-left corner to show or hide the operator bar.
const OP = {
  next: () => si < SC[sc].steps.length - 1 && enter(si + 1),
  back: () => si >= 1 && enter(si - 1),
  s1: () => { start(0); render(); },
  s2: () => { start(1); render(); },
  restart: () => { start(sc); render(); },
  wipe: () => { fresh(); render(); }
};
$('#op').onclick = e => {
  const b = e.target.closest('[data-op]'); if (!b) return;
  if (b.dataset.op === 'close') $('#op').hidden = true; else OP[b.dataset.op]();
};
let taps = [];
$('#hot').addEventListener('pointerdown', () => {
  const n = Date.now(); taps = taps.filter(t => n - t < 700).concat(n);
  if (taps.length >= 3) { taps = []; $('#op').hidden = !$('#op').hidden; }
});
if (new URLSearchParams(location.search).has('test')) setTest(true);

fresh(); render();
