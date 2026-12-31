// The character builder on the fan page: pick a look, see the real 3D character, save it.
import { CHAR, TABS, DEFAULT, parseChar, makeChar, randomChar, charOpts } from './shared/char.js';

const css = (n) => '#' + n.toString(16).padStart(6, '0');
let W = null, stage = null, cam = null, actor = null, spin = 0.5;

function clearActor() {
  if (!actor) return;
  stage.remove(actor.g);
  const kids = []; actor.g.traverse((o) => { if (o.isMesh) kids.push(o); });
  kids.slice(0, -1).forEach((o) => o.geometry.dispose()); // the last one is the shared floor shadow
  for (const k in actor.faces) actor.faces[k].dispose();
  actor = null;
}
export function unmount() { clearActor(); if (W && stage) W.scene.remove(stage); stage = null; }

// root is an empty element; onSave gets the character code
export function mount(root, { char, name, onSave, onCancel }) {
  const picks = parseChar(char) || parseChar(DEFAULT);
  let tab = 'Body', dead = false;
  root.innerHTML = `<div class="b-top"><b>Your character</b><span>${onCancel ? '<a href="#" class="b-back">Back</a>' : ''}</span></div>
    <div class="b-stage"><div class="b-name"></div><canvas class="b-cv" width="640" height="560"></canvas><div class="b-load">Loading your character</div><div class="b-spin">Drag to spin</div></div>
    <div class="b-tabs"></div><div class="b-panel"></div>
    <div class="b-foot"><button type="button" class="b-rand">RANDOM</button><button type="button" class="b-save">SAVE CHARACTER</button></div>`;
  const q = (s) => root.querySelector(s), cv = q('.b-cv'), ctx = cv.getContext('2d');
  q('.b-name').textContent = name || 'YOU';

  function draw() {
    if (!W || !actor || dead) return;
    actor.g.rotation.y = spin;
    W.renderer.setPixelRatio(1); W.renderer.setSize(cv.width, cv.height, false);
    W.renderer.render(W.scene, cam);
    ctx.drawImage(W.renderer.domElement, 0, 0, cv.width, cv.height);
  }
  function build() {
    if (!W || dead) return;
    clearActor();
    const a = W.makeActor(7, charOpts(makeChar(picks)));
    a.chair.visible = false; a.sit.visible = false; a.stand.visible = true;
    a.arms[0].rotation.x = a.arms[1].rotation.x = -0.9; a.fores[0].rotation.x = a.fores[1].rotation.x = -0.5; a.upper.rotation.set(0, 0, 0);
    actor = a; stage.add(a.g); draw();
  }
  function ui() {
    q('.b-tabs').innerHTML = Object.keys(TABS).map((t) => `<button type="button" class="${t === tab ? 'on' : ''}" data-t="${t}">${t}</button>`).join('');
    q('.b-panel').innerHTML = TABS[tab].map(([label, key]) => `<h3>${label}</h3><div class="b-row">` + CHAR[key].map((o, i) => typeof o === 'number'
      ? `<button type="button" class="b-sw${picks[key] === i ? ' on' : ''}" style="background:${css(o)}" data-k="${key}" data-v="${i}" aria-label="${label} ${i + 1}"></button>`
      : `<button type="button" class="b-opt${picks[key] === i ? ' on' : ''}" data-k="${key}" data-v="${i}">${o}</button>`).join('') + '</div>').join('');
  }
  q('.b-tabs').addEventListener('click', (e) => { if (e.target.dataset.t) { tab = e.target.dataset.t; ui(); } });
  q('.b-panel').addEventListener('click', (e) => { const d = e.target.dataset; if (d.k) { picks[d.k] = Number(d.v); ui(); build(); } });
  q('.b-rand').addEventListener('click', () => { Object.assign(picks, parseChar(randomChar())); ui(); build(); });
  q('.b-save').addEventListener('click', async () => { const b = q('.b-save'); b.disabled = true; b.textContent = 'SAVING'; await onSave(makeChar(picks)); });
  if (onCancel) q('.b-back').addEventListener('click', (e) => { e.preventDefault(); onCancel(); });
  let drag = null;
  cv.addEventListener('pointerdown', (e) => { drag = e.clientX; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (drag == null) return; spin += (e.clientX - drag) * 0.012; drag = e.clientX; draw(); });
  cv.addEventListener('pointerup', () => { drag = null; }); cv.addEventListener('pointercancel', () => { drag = null; });
  ui();
  import('./world.js').then((m) => {
    if (dead) return;
    W = m; const T = m.THREE;
    if (!stage) {
      stage = new T.Group(); m.scene.add(stage);
      stage.add(new T.HemisphereLight(0xffffff, 0x35202a, 1.5));
      const key = new T.DirectionalLight(0xffffff, 2.2); key.position.set(-1.5, 3, -3); stage.add(key);
      const rim = new T.DirectionalLight(0xff3b47, 1.6); rim.position.set(2, 2, 3); stage.add(rim);
      cam = new T.PerspectiveCamera(30, cv.width / cv.height, 0.1, 20); cam.position.set(0, 1.0, -3.6); cam.lookAt(0, 0.8, 0);
    }
    q('.b-load').remove(); build();
  }).catch(() => { const l = q('.b-load'); if (l) l.textContent = 'The preview could not load here. Your picks still save.'; });
  return () => { dead = true; unmount(); root.innerHTML = ''; };
}
