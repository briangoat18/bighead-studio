// The arcade machine in the CEO office. One canvas: it is the big screen when you play
// and the little screen on the cabinet the rest of the time.
export function createPong(canvas, sfx) {
  const g = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height, PH = 84, PW = 12, WIN = 5;
  const s = { py: H / 2, cy: H / 2, bx: W / 2, by: H / 2, vx: 0, vy: 0, you: 0, cpu: 0, over: '', serveIn: 0, active: false };
  function serve(dir) {
    s.bx = W / 2; s.by = H / 2;
    const a = (Math.random() - 0.5) * 0.9;
    s.vx = Math.cos(a) * 390 * dir; s.vy = Math.sin(a) * 390; s.serveIn = 0.7;
  }
  function start() { s.you = 0; s.cpu = 0; s.over = ''; s.py = s.cy = H / 2; s.active = true; serve(Math.random() < 0.5 ? 1 : -1); }
  function stop() { s.active = false; }
  function step(dt, input) {
    if (!s.active || s.over) return;
    if (input.mouseY != null) s.py = input.mouseY * H;
    s.py += ((input.down ? 1 : 0) - (input.up ? 1 : 0)) * 520 * dt;
    s.py = Math.min(H - PH / 2, Math.max(PH / 2, s.py));
    // the machine: decent, not perfect
    const aim = s.vx > 0 ? s.by + Math.sin(s.bx * 0.02) * 26 : H / 2;
    const d = aim - s.cy; s.cy += Math.sign(d) * Math.min(Math.abs(d), 300 * dt);
    s.cy = Math.min(H - PH / 2, Math.max(PH / 2, s.cy));
    if (s.serveIn > 0) { s.serveIn -= dt; return; }
    s.bx += s.vx * dt; s.by += s.vy * dt;
    if (s.by < 8) { s.by = 8; s.vy = Math.abs(s.vy); sfx('blip'); }
    if (s.by > H - 8) { s.by = H - 8; s.vy = -Math.abs(s.vy); sfx('blip'); }
    const hit = (py, dir) => {
      const off = (s.by - py) / (PH / 2), sp = Math.min(860, Math.hypot(s.vx, s.vy) * 1.06);
      const a = off * 0.95; s.vx = Math.cos(a) * sp * dir; s.vy = Math.sin(a) * sp; sfx('blip');
    };
    if (s.vx < 0 && s.bx < 30 + PW && s.bx > 18 && Math.abs(s.by - s.py) < PH / 2 + 8) { s.bx = 30 + PW; hit(s.py, 1); }
    if (s.vx > 0 && s.bx > W - 30 - PW && s.bx < W - 18 && Math.abs(s.by - s.cy) < PH / 2 + 8) { s.bx = W - 30 - PW; hit(s.cy, -1); }
    if (s.bx < -20) { s.cpu++; sfx('reject'); s.cpu >= WIN ? (s.over = 'THE MACHINE WINS') : serve(-1); }
    if (s.bx > W + 20) { s.you++; sfx('score'); s.you >= WIN ? (s.over = 'YOU WIN') : serve(1); }
  }
  function draw(t) {
    g.fillStyle = '#05060a'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#1d2a3f'; for (let y = 8; y < H; y += 28) g.fillRect(W / 2 - 3, y, 6, 16);
    g.fillStyle = '#6ff0b4'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (!s.active) { // attract screen for the cabinet
      const bx = W / 2 + Math.sin(t * 1.3) * (W / 2 - 60), by = H / 2 + Math.sin(t * 2.1) * (H / 2 - 40);
      g.fillRect(24, by - PH / 2, PW, PH); g.fillRect(W - 24 - PW, by - PH / 2, PW, PH); g.fillRect(bx - 8, by - 8, 16, 16);
      g.font = '900 96px system-ui'; g.fillText('PONG', W / 2, H * 0.36);
      if (Math.floor(t * 2) % 2) { g.fillStyle = '#f4c95d'; g.font = '800 36px system-ui'; g.fillText('PRESS E TO PLAY', W / 2, H * 0.68); }
      return;
    }
    g.font = '900 72px system-ui'; g.fillText(s.you, W / 2 - 80, 60); g.fillText(s.cpu, W / 2 + 80, 60);
    g.fillRect(30, s.py - PH / 2, PW, PH); g.fillRect(W - 30 - PW, s.cy - PH / 2, PW, PH);
    if (!s.over) g.fillRect(s.bx - 8, s.by - 8, 16, 16);
    else {
      g.fillStyle = s.over === 'YOU WIN' ? '#f4c95d' : '#ff6a3d'; g.font = '900 64px system-ui'; g.fillText(s.over, W / 2, H / 2 - 20);
      g.fillStyle = '#c5cde3'; g.font = '700 26px system-ui'; g.fillText('Space to play again', W / 2, H / 2 + 44);
    }
  }
  return { start, stop, step, draw, state: s };
}
