/* ============================================================
   Reel furniture drawn with Canvas2D instead of DOM.

   The DOM version needed page.screenshot() to capture, which goes through
   Chrome's compositor and collapses to ~1 frame/40s once the window stops
   being foreground. Drawing into the same canvas we export sidesteps the
   compositor completely.
   ============================================================ */

const GOLD = '#f5b942';
const FONT = "'Segoe UI', system-ui, sans-serif";

/** Split `<b>bold</b>` markup into styled runs. */
function parseRuns(html) {
  const runs = [];
  const re = /<b>(.*?)<\/b>|([^<]+)/g;
  let m;
  while ((m = re.exec(html))) {
    if (m[1] !== undefined) runs.push({ text: m[1], bold: true });
    else if (m[2]) runs.push({ text: m[2], bold: false });
  }
  return runs;
}

/** Word-wrap styled runs into lines that fit `maxW`. */
function layout(ctx, runs, maxW, size) {
  const lines = [[]];
  let w = 0;
  for (const run of runs) {
    // keep the spaces: split on word boundaries but retain them
    const parts = run.text.split(/(\s+)/).filter(s => s !== '');
    for (const part of parts) {
      ctx.font = `${run.bold ? 800 : 500} ${size}px ${FONT}`;
      const pw = ctx.measureText(part).width;
      if (w + pw > maxW && /^\s/.test(part) === false && lines[lines.length - 1].length) {
        lines.push([]); w = 0;
      }
      if (/^\s+$/.test(part) && w === 0) continue;   // no leading space on a new line
      lines[lines.length - 1].push({ text: part, bold: run.bold, w: pw });
      w += pw;
    }
  }
  return lines.map(l => ({ items: l, width: l.reduce((a, b) => a + b.w, 0) }));
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawOverlay(ctx, W, H, state) {
  const { cap, chip, capAlpha, chipAlpha, priceAlpha, progress } = state;

  // ---- vignette ----
  const vg = ctx.createRadialGradient(W / 2, H * 0.46, H * 0.16, W / 2, H * 0.46, H * 0.62);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  // ---- brand ----
  ctx.save();
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,.75)'; ctx.shadowBlur = 28; ctx.shadowOffsetY = 4;
  ctx.fillStyle = GOLD;
  ctx.font = `800 38px ${FONT}`;
  ctx.letterSpacing = '14px';
  ctx.fillText('ANTILIA', W / 2 + 7, 100);
  ctx.font = `400 17px ${FONT}`;
  ctx.letterSpacing = '9px';
  ctx.fillStyle = 'rgba(255,255,255,.62)';
  ctx.fillText('MUMBAI', W / 2 + 4, 132);
  ctx.restore();

  // ---- chip ----
  if (chip && chipAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = chipAlpha;
    ctx.font = `700 23px ${FONT}`;
    ctx.letterSpacing = '4px';
    const tw = ctx.measureText(chip).width;
    const cw = tw + 60, ch = 54, cx = (W - cw) / 2, cy = 174;
    ctx.fillStyle = 'rgba(245,185,66,.14)';
    roundRect(ctx, cx, cy, cw, ch, ch / 2); ctx.fill();
    ctx.strokeStyle = 'rgba(245,185,66,.55)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(chip, W / 2 + 2, cy + ch / 2 + 1);
    ctx.restore();
  }

  // ---- price card ----
  if (priceAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = priceAlpha;
    const midY = H * 0.5;
    const scrim = ctx.createRadialGradient(W / 2, midY, 40, W / 2, midY, W * 0.62);
    scrim.addColorStop(0, 'rgba(3,6,12,.93)');
    scrim.addColorStop(0.45, 'rgba(3,6,12,.8)');
    scrim.addColorStop(1, 'rgba(3,6,12,0)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, midY - H * 0.22, W, H * 0.44);

    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.font = `900 118px ${FONT}`;
    ctx.letterSpacing = '2px';
    const grd = ctx.createLinearGradient(0, midY - 80, 0, midY + 30);
    grd.addColorStop(0, '#fff0c4'); grd.addColorStop(0.52, GOLD); grd.addColorStop(1, '#a86f14');
    ctx.shadowColor = 'rgba(245,185,66,.45)'; ctx.shadowBlur = 70;
    ctx.fillStyle = grd;
    ctx.fillText('₹17,000 Crore', W / 2, midY + 10);
    ctx.shadowBlur = 0;
    ctx.font = `400 25px ${FONT}`;
    ctx.letterSpacing = '11px';
    ctx.fillStyle = 'rgba(255,255,255,.72)';
    ctx.fillText("WORLD'S MOST EXPENSIVE HOME", W / 2 + 6, midY + 62);
    ctx.restore();
  }

  // ---- caption ----
  if (cap && capAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = capAlpha;
    ctx.letterSpacing = '0px';
    const size = 37, lineH = size * 1.4, padX = 32, padY = 24;
    const maxW = W - 112 - padX * 2;
    const lines = layout(ctx, parseRuns(cap), maxW, size);
    const boxW = Math.min(W - 112, Math.max(...lines.map(l => l.width)) + padX * 2);
    const boxH = lines.length * lineH + padY * 2;
    const boxX = (W - boxW) / 2;
    const boxY = H - 210 - boxH + (1 - capAlpha) * 14;

    ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 18;
    ctx.fillStyle = 'rgba(6,10,18,.82)';
    roundRect(ctx, boxX, boxY, boxW, boxH, 26); ctx.fill();
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.strokeStyle = 'rgba(255,255,255,.13)'; ctx.lineWidth = 1.5; ctx.stroke();

    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    lines.forEach((line, i) => {
      let x = boxX + (boxW - line.width) / 2;
      const y = boxY + padY + lineH * i + lineH / 2;
      for (const it of line.items) {
        ctx.font = `${it.bold ? 800 : 500} ${size}px ${FONT}`;
        ctx.fillStyle = it.bold ? GOLD : '#ffffff';
        ctx.fillText(it.text, x, y);
        x += it.w;
      }
    });
    ctx.restore();
  }

  // ---- progress bar ----
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, H - 7, W * progress, 7);
}
