import * as THREE from 'three';
import { terrainHeight } from '../core/math.js';

export class PipCloseUp {
  constructor(renderer, scene) {
    this.renderer = renderer;
    this.scene = scene;
    this.enabled = false;
    this.camera = new THREE.PerspectiveCamera(42, 1.38, 0.3, 6000);
    this.dir = new THREE.Vector3();
    this.target = new THREE.Vector3();
    this.cssSize = new THREE.Vector2();
    this.frameEl = document.getElementById('pipCloseUpFrame');
  }

  setEnabled(v) {
    this.enabled = Boolean(v);
    if (this.frameEl) this.frameEl.style.display = this.enabled ? 'block' : 'none';
  }

  render(heli, pilotPos, visualScale = 1.35) {
    if (!this.enabled || !heli || this.renderer.xr?.isPresenting) {
      if (this.frameEl) this.frameEl.style.display = 'none';
      return;
    }

    const gl = this.renderer;
    gl.getSize(this.cssSize);
    const cssW = Math.max(1, Math.floor(this.cssSize.x));
    const cssH = Math.max(1, Math.floor(this.cssSize.y));
    if (cssW < 260 || cssH < 200) return;

    // Top-left inset in CSS logical pixels (Three.js applies pixelRatio internally)
    const cssPipW = Math.max(200, Math.min(340, Math.round(cssW * 0.25)));
    const cssPipH = Math.round(cssPipW * 0.72);
    const cssMargin = 14;
    const cssX = cssMargin;
    const cssTop = cssMargin;
    const glBottomY = cssH - cssTop - cssPipH;

    if (this.frameEl) {
      this.frameEl.style.display = 'block';
      this.frameEl.style.left = `${cssX}px`;
      this.frameEl.style.top = `${cssTop}px`;
      this.frameEl.style.width = `${cssPipW}px`;
      this.frameEl.style.height = `${cssPipH}px`;
    }

    const px = pilotPos?.x ?? 0;
    const py = pilotPos?.y ?? 1.95;
    const pz = pilotPos?.z ?? 2.0;

    this.dir.set(heli.x - px, heli.y - py, heli.z - pz);
    const dist = this.dir.length();
    if (dist > 0.2) this.dir.divideScalar(dist);
    else this.dir.set(0, 0, -1);

    const standoff = 6.8 * Math.max(0.85, visualScale * 0.78);
    this.target.set(heli.x, heli.y + 0.06, heli.z);
    this.camera.position.copy(this.target).addScaledVector(this.dir, -standoff);
    this.camera.position.y += 0.50;

    const floorY = terrainHeight(this.camera.position.x, this.camera.position.z) + 0.85;
    if (this.camera.position.y < floorY) this.camera.position.y = floorY;

    this.camera.aspect = cssPipW / cssPipH;
    this.camera.updateProjectionMatrix();
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.target);

    gl.setScissorTest(true);
    gl.setViewport(cssX, glBottomY, cssPipW, cssPipH);
    gl.setScissor(cssX, glBottomY, cssPipW, cssPipH);
    gl.clear(true, true, false);
    gl.render(this.scene, this.camera);
    gl.setScissorTest(false);
    gl.setViewport(0, 0, cssW, cssH);
  }
}
