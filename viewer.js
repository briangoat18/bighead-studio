// The fan's side of fan mode: a seat in the studio, seen from the chair.
// The host's game sends who is where, what is being said and where the boss is; this file only draws it.
import { THREE, scene, camera, renderer, render, resize, setQuality, buildWorld, buildVault, buildRack, buildDesk, bake, makeActor, makeBoss, makeWeapon, setFace, emotePose } from './world.js';
import { sfx } from './audio.js';
import { charOpts } from './shared/char.js';

const SEATS = [...Array(8)].map((_, i) => ({ x: -9 + (i % 4) * 6, z: i < 4 ? -7 : 7, rot: i < 4 ? 0 : Math.PI }));
const WORDS = { fists: 'SLAP!', chicken: 'SQUEAK!', bat: 'BONK!', pan: 'CLANG!', blaster: 'ZAP!' };
const SOUNDS = { fists: 'slap', chicken: 'squeak', bat: 'bonk', pan: 'clang', blaster: 'zap' };
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function drawBubble(g, w, h, str) {
  g.font = '700 38px Barlow Condensed, system-ui, Helvetica, Arial, sans-serif';
  const words = str.split(' '); const lines = []; let cur = '';
  for (const wd of words) { if (g.measureText(cur + ' ' + wd).width > w - 70 && cur) { lines.push(cur); cur = wd; } else cur = cur ? cur + ' ' + wd : wd; }
  lines.push(cur);
  const use = lines.slice(0, 4);
  const bh = use.length * 44 + 30, top = h - bh - 24;
  g.fillStyle = '#f5f1ea'; g.strokeStyle = '#111114'; g.lineWidth = 6;
  g.beginPath(); g.roundRect(8, top, w - 16, bh, 24); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(w / 2 - 22, top + bh - 3); g.lineTo(w / 2, h - 4); g.lineTo(w / 2 + 22, top + bh - 3); g.fill();
  g.fillStyle = '#111114'; g.textAlign = 'center'; g.textBaseline = 'middle';
  use.forEach((l, i) => g.fillText(l, w / 2, top + 15 + 22 + i * 44));
}

export function start(ui) {
  setQuality('fast');
  buildWorld('BIGHEAD MUSIC GROUP'); buildVault(); buildRack();
  const desks = SEATS.map((seat, i) => Object.assign(buildDesk(seat, i), { actor: null, key: '', lineAt: 0, bubbleUntil: 0, hitT: -1, signKey: '' }));
  bake();
  renderer.shadowMap.needsUpdate = true;
  const boss = makeBoss(); boss.g.position.set(-22.6, 0, 0); scene.add(boss.g);
  const bossT = { x: -22.6, z: 0, yaw: 0, weapon: '', swing: -1, ph: 0 };
  let held = null;

  let you = -1, world = null, intro = null, ended = null, shake = 0, lastStatus = '', title = ui.title || '';
  const look = { yaw: 0, pitch: -0.05 };
  const eye = new THREE.Vector3(), tmp = new THREE.Vector3();
  const seatEye = (i, out) => out.set(SEATS[i].x, 1.2, SEATS[i].z).add(tmp.set(0, 0, 0.02).applyAxisAngle(THREE.Object3D.DEFAULT_UP, SEATS[i].rot));

  // drag to look around from the chair
  const cv = renderer.domElement; let drag = null;
  cv.style.touchAction = 'none';
  cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (!drag || intro) return; look.yaw = Math.max(-2.7, Math.min(2.7, look.yaw + (e.clientX - drag.x) * 0.006)); look.pitch = Math.max(-0.8, Math.min(0.7, look.pitch - (e.clientY - drag.y) * 0.005)); drag = { x: e.clientX, y: e.clientY }; });
  cv.addEventListener('pointerup', () => { drag = null; });

  function startIntro() {
    const s = SEATS[you], lane = s.z > 0 ? 3.4 : -3.4, back = tmp.set(0, 0, 1.25).applyAxisAngle(THREE.Object3D.DEFAULT_UP, s.rot).clone();
    intro = { t: 0, dur: 7.5, pts: [[-18.5, 0], [-15.2, 0], [-13.2, lane], [s.x, lane], [s.x + back.x, s.z + back.z], [s.x, s.z]] };
    intro.len = []; let total = 0;
    for (let i = 1; i < intro.pts.length; i++) { total += Math.hypot(intro.pts[i][0] - intro.pts[i - 1][0], intro.pts[i][1] - intro.pts[i - 1][1]); intro.len.push(total); }
    intro.total = total; intro.yaw = Math.PI / 2 * -1;
    ui.bars(true); ui.top('Welcome to Bighead Music Group. Find your desk');
  }
  function introStep(dt) {
    intro.t += dt;
    const q = sstep(0, 1, Math.min(1, intro.t / intro.dur)), dist = q * intro.total;
    let k = 0; while (k < intro.len.length - 1 && dist > intro.len[k]) k++;
    const a = intro.pts[k], b = intro.pts[k + 1], l0 = k ? intro.len[k - 1] : 0, f = (dist - l0) / Math.max(0.001, intro.len[k] - l0);
    const x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f, last = k === intro.pts.length - 2;
    const want = last ? SEATS[you].rot : Math.atan2(-(b[0] - a[0]), -(b[1] - a[1]));
    let d = want - intro.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); intro.yaw += d * Math.min(1, dt * 4);
    const y = last ? 1.62 - 0.42 * sstep(0.2, 1, f) : 1.62 + Math.abs(Math.sin(dist * 2.6)) * 0.035;
    camera.position.set(x, y, z); camera.rotation.set(last ? -0.05 * f : -0.04, intro.yaw, 0);
    if (intro.t >= intro.dur + 0.3) { intro = null; look.yaw = 0; look.pitch = -0.05; ui.bars(false); ui.seated(); lastStatus = ''; }
  }

  function sync() {
    const s = world.s;
    desks.forEach((d, i) => {
      const p = s[i], key = p ? p[0] + ':' + p[1] : '';
      if (key !== d.key) {
        if (d.actor) { d.g.remove(d.actor.g); d.actor = null; }
        d.key = key;
        if (p) { d.actor = makeActor(p[1], charOpts(p[6]) || {}); d.g.add(d.actor.g); d.actor.g.visible = i !== you; }
      }
      const sk = p ? p[0] + p[3] : 'empty';
      if (sk !== d.signKey) {
        d.signKey = sk;
        d.sign.redraw((g, w, h) => {
          g.fillStyle = '#0e0e11'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle';
          if (!p) { g.fillStyle = '#ff6a3d'; g.font = '800 60px Barlow Condensed, system-ui'; g.fillText('OPEN DESK', w / 2, h / 2); return; }
          g.fillStyle = '#fff'; g.font = '800 72px Barlow Condensed, system-ui'; g.fillText(p[0], w / 2, 64);
          g.fillStyle = p[3] === 'reported' ? '#e9c46a' : '#c9c6cf'; g.font = '600 38px Barlow Condensed, system-ui';
          g.fillText(p[3] === 'reported' ? 'Ready for review' : p[3] === 'again' ? 'One more chance' : p[3] === 'waiting' ? 'Signed. Picking the next one' : p[2] ? 'Viewer' : 'Staff producer', w / 2, 132);
        });
      }
      if (p && p[5] && p[5] !== d.lineAt) {
        const first = !d.lineAt; d.lineAt = p[5];
        if (!first && p[4] && i !== you) { d.bubble.redraw((g, w, h) => drawBubble(g, w, h, p[4])); d.bubbleUntil = performance.now() + 4500 + p[4].length * 45; }
      }
    });
    const mine = s[you];
    if (mine && mine[3] !== lastStatus && !intro) {
      lastStatus = mine[3];
      if (lastStatus === 'waiting') { ui.top(''); ui.next(true, 'signed'); sfx('cash'); }
      else if (lastStatus === 'again') { ui.top(''); ui.next(true, 'again'); }
      else { ui.top('Your submission is on your desk. Bighead decides'); ui.next(false); }
      desks[you].screen.redraw((g, w, h) => {
        g.fillStyle = '#0a0a0d'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = lastStatus === 'waiting' ? '#39d98a' : '#e9c46a'; if (lastStatus === 'again') g.fillStyle = '#e9c46a'; g.font = '800 ' + Math.round(h * 0.13) + 'px Barlow Condensed, system-ui'; g.fillText(lastStatus === 'waiting' ? 'SIGNED' : lastStatus === 'again' ? 'ONE MORE CHANCE' : 'READY FOR THE BOSS', w / 2, h * 0.32);
        g.fillStyle = '#fff'; g.font = '700 ' + Math.round(h * 0.1) + 'px Barlow Condensed, system-ui'; g.fillText((title || 'Your submission').slice(0, 26), w / 2, h * 0.55);
        g.fillStyle = '#9a97a0'; g.font = '600 ' + Math.round(h * 0.07) + 'px Barlow Condensed, system-ui'; g.fillText(lastStatus === 'waiting' ? 'Send the next one' : 'by ' + mine[0], w / 2, h * 0.75);
      });
    }
  }

  const api = {
    world(msg) {
      const first = !world; world = msg;
      if (msg.you !== you) { you = msg.you; if (first) { boss.g.position.set(msg.b[0], 0, msg.b[1]); startIntro(); } }
      bossT.x = msg.b[0]; bossT.z = msg.b[1]; bossT.yaw = msg.b[2];
      if (msg.b[3] !== bossT.weapon) {
        bossT.weapon = msg.b[3];
        if (held) boss.fores[1].remove(held);
        held = makeWeapon(bossT.weapon); held.position.set(-0.035, -0.06, -0.33); held.rotation.x = -1.25; boss.fores[1].add(held);
      }
      sync();
    },
    fx(msg) {
      if (String(msg.k).startsWith('em:')) { const d = desks[msg.seat]; if (d) d.emote = { k: msg.k.slice(3), t: 0 }; return; }
      bossT.swing = 0;
      const d = desks[msg.seat]; if (d) d.hitT = 0;
      if (msg.seat === you) { shake = msg.k === 'fists' || msg.k === 'chicken' ? 0.35 : 0.8; ui.hit(WORDS[msg.k] || 'OW!'); try { sfx(SOUNDS[msg.k] || 'slap'); } catch (e) { /* no sound yet */ } if (navigator.vibrate) navigator.vibrate(msg.k === 'fists' ? 80 : [120, 40, 160]); }
      else if (d && d.actor) setFace(d.actor, 'ow');
    },
    title(t) { title = t; lastStatus = ''; },
    result(r) {
      if (r === 'signed') return;
      ended = { t: 0, r }; ui.next(false); ui.bars(true);
      setTimeout(() => ui.end(r), 1900);
    },
  };

  const baseFov = camera.fov;
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (world && you >= 0) {
      // the boss: glide to where the host says he is, stride while he moves, swing when he hits
      const bx = boss.g.position.x, bz = boss.g.position.z;
      boss.g.position.x += (bossT.x - bx) * Math.min(1, dt * 9); boss.g.position.z += (bossT.z - bz) * Math.min(1, dt * 9);
      let dy = bossT.yaw - boss.g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); boss.g.rotation.y += dy * Math.min(1, dt * 10);
      const sp = Math.hypot(boss.g.position.x - bx, boss.g.position.z - bz) / Math.max(dt, 0.001), mv = Math.min(1, sp / 2.2);
      bossT.ph += dt * (4 + sp * 2.2); const sw = Math.sin(bossT.ph) * mv, cw = Math.cos(bossT.ph);
      boss.legs[0].rotation.x = sw * 0.7; boss.legs[1].rotation.x = -sw * 0.7;
      boss.shins[0].rotation.x = -Math.max(0, cw) * mv; boss.shins[1].rotation.x = -Math.max(0, -cw) * mv;
      boss.arms[0].rotation.x = -0.9 - sw * 0.45; boss.fores[0].rotation.x = -0.45;
      boss.pivot.position.y = 0.62 + Math.abs(sw) * 0.02; boss.head.rotation.z = Math.sin(now / 900) * 0.04;
      if (bossT.swing >= 0) { bossT.swing += dt / 0.42; const q = bossT.swing; boss.arms[1].rotation.x = -0.9 + (q < 0.4 ? sstep(0, 0.4, q) * 2.0 : 2.0 - sstep(0.4, 0.75, q) * 2.9 + sstep(0.75, 1, q) * 0.9); boss.fores[1].rotation.x = -0.2; if (q >= 1) bossT.swing = -1; }
      else { boss.arms[1].rotation.x = -0.9 + sw * 0.45 - (bossT.weapon && bossT.weapon !== 'fists' ? 0.5 : 0); boss.fores[1].rotation.x = bossT.weapon && bossT.weapon !== 'fists' ? 0.35 : -0.45; }

      desks.forEach((d, i) => {
        d.sprite.visible = now < d.bubbleUntil;
        const a = d.actor; if (!a) return;
        const p = world.s[i], ready = p && p[3] !== 'working' && p[3] !== 'revising';
        a.fores[0].rotation.x = ready ? 0 : Math.sin(now / 1000 * 22 + i) * 0.09; a.fores[1].rotation.x = ready ? 0 : Math.sin(now / 1000 * 22 + i + 2.4) * 0.09;
        a.upper.rotation.x = 0.06 + Math.sin(now / 1000 * 1.4 + i) * 0.012;
        // they turn to watch the boss when he is close
        const near = Math.hypot(boss.g.position.x - SEATS[i].x, boss.g.position.z - SEATS[i].z) < 4.5;
        let hy = 0; if (near) { hy = Math.atan2(-(boss.g.position.x - SEATS[i].x), -(boss.g.position.z - SEATS[i].z)) - SEATS[i].rot; hy = Math.max(-1.4, Math.min(1.4, Math.atan2(Math.sin(hy), Math.cos(hy)))); }
        a.head.rotation.y += (hy - a.head.rotation.y) * Math.min(1, dt * 5);
        if (d.emote && !emotePose(a, d.emote.k, (d.emote.t += dt))) d.emote = null;
        if (d.hitT >= 0) { d.hitT += dt; a.head.rotation.z = Math.sin(d.hitT * 30) * 0.5 * Math.max(0, 1 - d.hitT / 0.7); if (d.hitT > 1.6) { d.hitT = -1; a.head.rotation.z = 0; setFace(a, 'idle'); } }
      });

      if (intro) introStep(dt);
      else {
        seatEye(you, eye);
        shake = Math.max(0, shake - dt * 1.6);
        camera.position.copy(eye); camera.position.x += (Math.random() - 0.5) * shake * 0.12; camera.position.y += (Math.random() - 0.5) * shake * 0.12 + Math.sin(now / 1700) * 0.004;
        camera.rotation.set(look.pitch, SEATS[you].rot - look.yaw, (Math.random() - 0.5) * shake * 0.25);
        if (ended) { ended.t += dt; const q = sstep(0, 1.6, ended.t); camera.rotation.z += q * 1.35; camera.position.y -= q * 0.85; camera.rotation.x += q * 0.3; }
      }
    }
    const fov = camera.aspect < 0.8 ? 98 : camera.aspect < 1.2 ? 84 : baseFov; // a phone held upright needs a wider view to see the room
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    render();
    requestAnimationFrame(frame);
  }
  resize();
  requestAnimationFrame(frame);
  return api;
}
