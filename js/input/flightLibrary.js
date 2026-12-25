const DB_NAME = 'pigeon_sim_flights';
const STORE_NAME = 'recordings';
const DB_VERSION = 1;

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

export class FlightLibrary {
  async saveRecording(name, payload) {
    const db = await openDb();
    const id = `flt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const frames = Array.isArray(payload?.frames) ? payload.frames : [];
    const last = frames[frames.length - 1];
    const dt = Number(payload?.meta?.fixedDt) || (1 / 240);
    const durationSec = typeof last?.t === 'number' ? last.t : frames.length * dt;

    const record = {
      id,
      name: String(name || 'Untitled Flight').trim() || 'Untitled Flight',
      createdAt: new Date().toISOString(),
      model: payload?.meta?.model || 'pro700',
      site: payload?.meta?.site || 'chmc',
      durationSec: Number(durationSec.toFixed(1)),
      frameCount: frames.length,
      payload
    };

    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    const slug = record.name.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || id;
    try {
      const res = await fetch('/save-flight', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Filename': slug + '.json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        const info = await res.json();
        record.diskPath = info.path || ('flight-logs/' + slug + '.json');
      }
    } catch (_) {}
    return record;
  }

  async listRecordings() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const items = Array.isArray(req.result) ? req.result : [];
        items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async deleteRecording(id) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}
