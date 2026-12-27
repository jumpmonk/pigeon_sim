import { chromium } from 'playwright';
import fs from 'node:fs';

const files = {
  high: `data:image/jpeg;base64,${fs.readFileSync('assets/scenes/tennis_court/IMG_8569.jpeg').toString('base64')}`,
  low: `data:image/jpeg;base64,${fs.readFileSync('assets/scenes/tennis_court/IMG_8567.jpeg').toString('base64')}`
};

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const jpgDataUrl = await page.evaluate(async (srcs) => {
    const loadImg = (src) => new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });

    const highImg = await loadImg(srcs.high);
    const lowImg = await loadImg(srcs.low);

    const outW = 4096, outH = 2048;
    const out = document.createElement('canvas');
    out.width = outW; out.height = outH;
    const og = out.getContext('2d');

    // Fill zenith sky & nadir court asphalt so no boundary ever appears
    og.fillStyle = '#5386cf';
    og.fillRect(0, 0, outW, 1024);
    og.fillStyle = '#364459';
    og.fillRect(0, 1024, outW, 1024);

    const drawWrappedStrip = (img, yTop, stripH, featherTopPx, featherBotPx) => {
      const tmp = document.createElement('canvas');
      tmp.width = outW; tmp.height = Math.round(stripH);
      const tg = tmp.getContext('2d');

      const frontW = outW * 0.5;
      const frontX = outW * 0.25;
      tg.drawImage(img, frontX, 0, frontW, tmp.height);

      tg.save();
      tg.translate(frontX, 0);
      tg.scale(-1, 1);
      tg.drawImage(img, 0, 0, frontW, tmp.height);
      tg.restore();

      tg.save();
      tg.translate(frontX + frontW * 2, 0);
      tg.scale(-1, 1);
      tg.drawImage(img, 0, 0, frontW, tmp.height);
      tg.restore();

      if (featherTopPx > 0 || featherBotPx > 0) {
        tg.globalCompositeOperation = 'destination-in';
        const mask = tg.createLinearGradient(0, 0, 0, tmp.height);
        const fTop = Math.min(0.45, featherTopPx / tmp.height);
        const fBot = Math.min(0.45, featherBotPx / tmp.height);
        mask.addColorStop(0, fTop > 0 ? 'rgba(0,0,0,0)' : 'rgba(0,0,0,1)');
        if (fTop > 0) mask.addColorStop(fTop, 'rgba(0,0,0,1)');
        if (fBot > 0) mask.addColorStop(1 - fBot, 'rgba(0,0,0,1)');
        mask.addColorStop(1, fBot > 0 ? 'rgba(0,0,0,0)' : 'rgba(0,0,0,1)');
        tg.fillStyle = mask;
        tg.fillRect(0, 0, outW, tmp.height);
      }

      og.drawImage(tmp, 0, Math.round(yTop));
    };

    // High sky & canopy (y = 0 .. 1010) blended smoothly into Lower court & trees (y = 890 .. 1660)
    drawWrappedStrip(highImg, 0, 840, 0, 140);
    drawWrappedStrip(lowImg, 670, 880, 110, 80);

    return out.toDataURL('image/jpeg', 0.90);
  }, files);

  fs.writeFileSync('assets/mt_tabor_pano.jpg', Buffer.from(jpgDataUrl.split(',')[1], 'base64'));
  console.log('Finalized seamless assets/mt_tabor_pano.jpg');
} finally {
  await browser.close();
}
