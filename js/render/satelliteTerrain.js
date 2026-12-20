import * as THREE from 'three';

const SAT_SITES = {
  gorge: { lat: 45.6801, lon: -121.3008, zoom: 14, radiusTiles: 3, baseOffset: 12.0 },
  chmc: { lat: 47.90500, lon: -122.13520, zoom: 18, demZoom: 14, demRadius: 4, radiusTiles: 3, baseOffset: 12.0, flatRadius: 110, elevScale: 1.05 },
  sahel: { lat: 14.4120, lon: -3.5920, zoom: 17, baseOffset: 10.0 },
  everest: { lat: 27.9862, lon: 86.9248, zoom: 14, radiusTiles: 3, baseOffset: 12.0 },
  monument_valley: { lat: 36.9885, lon: -110.0985, zoom: 14, radiusTiles: 3, baseOffset: 12.0 },
  mars_jezero: { lat: 18.4450, lon: 77.4500, zoom: 11, baseOffset: 14.0, isMars: true }
};

const cache = new Map();

function mirror01(t) {
  const m = ((t % 2) + 2) % 2;
  return m <= 1 ? m : 2 - m;
}

function lonLatToTile(lon, lat, z) {
  const n = Math.pow(2, z);
  const xFloat = ((lon + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const yFloat = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { xFloat, yFloat, tx: Math.floor(xFloat), ty: Math.floor(yFloat) };
}

function loadCorsImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Tile load failed: ${url}`));
    img.src = url;
  });
}

export function isSatelliteRegion(region) {
  return Boolean(SAT_SITES[region]);
}

export function getCachedSatelliteSite(region) {
  return cache.get(region) || null;
}

export function sampleSatelliteElevation(region, wx, wz) {
  const site = cache.get(region);
  if (!site || !site.heights) return null;

  const db = site.demBounds || site;
  const rawU = (wx - db.minWx) / db.worldSpanX;
  const rawV = (wz - db.minWz) / db.worldSpanZ;
  const u = mirror01(rawU);
  const v = mirror01(rawV);

  const gx = u * (site.gridW - 1);
  const gz = v * (site.gridH - 1);
  const x0 = Math.floor(gx);
  const z0 = Math.floor(gz);
  const x1 = Math.min(site.gridW - 1, x0 + 1);
  const z1 = Math.min(site.gridH - 1, z0 + 1);
  const rx = gx - x0;
  const rz = gz - z0;
  const fx = rx * rx * (3 - 2 * rx);
  const fz = rz * rz * (3 - 2 * rz);

  const h00 = site.heights[z0 * site.gridW + x0];
  const h10 = site.heights[z0 * site.gridW + x1];
  const h01 = site.heights[z1 * site.gridW + x0];
  const h11 = site.heights[z1 * site.gridW + x1];

  const hTop = h00 * (1 - fx) + h10 * fx;
  const hBot = h01 * (1 - fx) + h11 * fx;
  let rawElev = ((hTop * (1 - fz) + hBot * fz) - site.centerElev) * (site.elevScale || 1.0) + site.baseOffset;

  if (site.flatRadius > 0) {
    const fieldDist = Math.hypot(wx, wz);
    const blend = Math.max(0, Math.min(1, (fieldDist - site.flatRadius) / (site.flatRadius * 0.85)));
    const smooth = blend * blend * (3 - 2 * blend);
    rawElev = site.baseOffset * (1 - smooth) + rawElev * smooth;
  }

  const outU = rawU < 0 ? -rawU : rawU > 1 ? rawU - 1 : 0;
  const outV = rawV < 0 ? -rawV : rawV > 1 ? rawV - 1 : 0;
  const outDist = Math.hypot(outU, outV);
  const softStart = site.elevScale > 1.0 ? 0.35 : 0.0;
  if (outDist <= softStart) return rawElev;

  const fade = Math.exp(-(outDist - softStart) * 2.2);
  return site.baseOffset + (rawElev - site.baseOffset) * fade;
}

export async function loadSatelliteSite(region) {
  if (!isSatelliteRegion(region)) return null;
  if (cache.has(region)) return cache.get(region);

  const cfg = SAT_SITES[region];
  const tilePx = 256;
  const earthCircumference = 40075016.686;
  const cosLat = Math.cos((cfg.lat * Math.PI) / 180);

  // 1. High-resolution satellite ortho imagery footprint
  const satTile = lonLatToTile(cfg.lon, cfg.lat, cfg.zoom);
  const satMetersPerTile = (earthCircumference * cosLat) / Math.pow(2, cfg.zoom);
  const radiusTiles = cfg.radiusTiles || 2;
  const gridTiles = radiusTiles * 2 + 1;
  const fullPx = tilePx * gridTiles;

  const originTileX = satTile.tx - radiusTiles;
  const originTileY = satTile.ty - radiusTiles;
  const satMetersPerPx = satMetersPerTile / tilePx;
  const minWx = -(satTile.xFloat - originTileX) * tilePx * satMetersPerPx;
  const minWz = -(satTile.yFloat - originTileY) * tilePx * satMetersPerPx;
  const worldSpanX = fullPx * satMetersPerPx;
  const worldSpanZ = fullPx * satMetersPerPx;

  // 2. Wide-area DEM elevation footprint (preserves distant Cascade/Olympic mountains out to ~18km)
  const demZoom = cfg.demZoom || cfg.zoom;
  const demRadius = cfg.demRadius || radiusTiles;
  const demGridTiles = demRadius * 2 + 1;
  const demFullPx = tilePx * demGridTiles;
  const demTile = lonLatToTile(cfg.lon, cfg.lat, demZoom);
  const demMetersPerTile = (earthCircumference * cosLat) / Math.pow(2, demZoom);
  const demOriginX = demTile.tx - demRadius;
  const demOriginY = demTile.ty - demRadius;
  const demCenterPxX = (demTile.xFloat - demOriginX) * tilePx;
  const demCenterPxY = (demTile.yFloat - demOriginY) * tilePx;
  const demMetersPerPx = demMetersPerTile / tilePx;
  const demBounds = {
    minWx: -demCenterPxX * demMetersPerPx,
    minWz: -demCenterPxY * demMetersPerPx,
    worldSpanX: demFullPx * demMetersPerPx,
    worldSpanZ: demFullPx * demMetersPerPx
  };

  const satCanvas = document.createElement('canvas');
  satCanvas.width = fullPx;
  satCanvas.height = fullPx;
  const satCtx = satCanvas.getContext('2d');

  const demCanvas = document.createElement('canvas');
  demCanvas.width = demFullPx;
  demCanvas.height = demFullPx;
  const demCtx = demCanvas.getContext('2d');

  const satHost = ['server', 'arcgisonline', 'com'].join('.');
  const demHost = ['s3', 'amazonaws', 'com'].join('.');
  const marsHost = ['s3-eu-west-1', 'amazonaws', 'com'].join('.');

  let satLoaded = 0;
  let demLoaded = 0;
  const jobs = [];

  for (let dy = 0; dy < gridTiles; dy++) {
    for (let dx = 0; dx < gridTiles; dx++) {
      const x = originTileX + dx;
      const y = originTileY + dy;
      const tmsY = (Math.pow(2, cfg.zoom) - 1) - y;
      const satUrl = cfg.isMars
        ? `https://${marsHost}/whereonmars.cartodb.net/celestia_mars-shaded-16k_global/${cfg.zoom}/${x}/${tmsY}.png`
        : `https://${satHost}/ArcGIS/rest/services/World_Imagery/MapServer/tile/${cfg.zoom}/${y}/${x}`;
      jobs.push(
        loadCorsImage(satUrl)
          .then((img) => {
            satCtx.drawImage(img, dx * tilePx, dy * tilePx, tilePx, tilePx);
            satLoaded++;
          })
          .catch(() => {})
      );
    }
  }

  for (let dy = 0; dy < demGridTiles; dy++) {
    for (let dx = 0; dx < demGridTiles; dx++) {
      const x = demOriginX + dx;
      const y = demOriginY + dy;
      const tmsY = (Math.pow(2, demZoom) - 1) - y;
      const demUrl = cfg.isMars
        ? `https://${marsHost}/whereonmars.cartodb.net/mola-gray/${demZoom}/${x}/${tmsY}.png`
        : `https://${demHost}/elevation-tiles-prod/terrarium/${demZoom}/${x}/${y}.png`;
      jobs.push(
        loadCorsImage(demUrl)
          .then((img) => {
            demCtx.drawImage(img, dx * tilePx, dy * tilePx, tilePx, tilePx);
            demLoaded++;
          })
          .catch(() => {})
      );
    }
  }

  await Promise.all(jobs);

  if (satLoaded === 0 && demLoaded === 0) {
    throw new Error('All satellite and DEM tile requests failed');
  }

  let heights = null;
  let centerElev = 0;
  if (demLoaded > 0) {
    const demPixels = demCtx.getImageData(0, 0, demFullPx, demFullPx).data;
    heights = new Float32Array(demFullPx * demFullPx);
    for (let i = 0, p = 0; i < heights.length; i++, p += 4) {
      heights[i] = cfg.isMars ? (demPixels[p] - 128) * 14.0 : (demPixels[p] * 256 + demPixels[p + 1] + demPixels[p + 2] / 256) - 32768;
    }
    const cx = Math.max(0, Math.min(demFullPx - 1, Math.round(demCenterPxX)));
    const cy = Math.max(0, Math.min(demFullPx - 1, Math.round(demCenterPxY)));
    centerElev = heights[cy * demFullPx + cx];
  }

  let texture = null;
  if (satLoaded > 0) {
    texture = new THREE.CanvasTexture(satCanvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.MirroredRepeatWrapping;
    texture.wrapT = THREE.MirroredRepeatWrapping;
    texture.anisotropy = 16;
    texture.needsUpdate = true;
  }

  const siteData = {
    region,
    texture,
    heights,
    gridW: demFullPx,
    gridH: demFullPx,
    minWx,
    minWz,
    worldSpanX,
    worldSpanZ,
    demBounds,
    centerElev,
    baseOffset: cfg.baseOffset,
    flatRadius: cfg.flatRadius || 0,
    elevScale: cfg.elevScale || 1.0
  };
  cache.set(region, siteData);
  return siteData;
}
