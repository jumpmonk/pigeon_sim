import * as THREE from 'three';
import { VrHudOverlay } from './vrHud.js';

export class VrStereoRig {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.sbsEnabled = false;
    this.ipdMm = 64;
    this.renderScale = 0.75;
    this.xrSupported = false;
    this.xrSession = null;

    this.stereoCam = new THREE.StereoCamera();
    this.stereoCam.aspect = 0.5;
    this.viewSize = new THREE.Vector2();

    this.xrRig = new THREE.Group();
    this.xrRig.add(camera);
    scene.add(this.xrRig);
    this.vrHud = new VrHudOverlay(camera);

    if (this.renderer.xr) {
      this.renderer.xr.enabled = true;
      this.renderer.xr.setReferenceSpaceType?.('local-floor');
      this.renderer.xr.setFramebufferScaleFactor?.(this.renderScale);
      this.renderer.xr.addEventListener?.('sessionstart', () => {
        this.xrSession = this.renderer.xr.getSession?.() || {};
        this.onSessionChange?.(true);
      });
      this.renderer.xr.addEventListener?.('sessionend', () => {
        this.xrSession = null;
        this.xrRig.position.set(0, 0, 0);
        this.xrRig.rotation.set(0, 0, 0);
        this.onSessionChange?.(false);
      });
    }
  }

  async detectSupport(onUpdate) {
    this.onSessionChange = onUpdate;
    if (typeof navigator === 'undefined' || !navigator.xr?.isSessionSupported) {
      this.xrSupported = false;
      onUpdate?.(false);
      return false;
    }
    try {
      this.xrSupported = await navigator.xr.isSessionSupported('immersive-vr');
    } catch (_) {
      this.xrSupported = false;
    }
    onUpdate?.(false);
    return this.xrSupported;
  }

  setSbsMode(mode) { this.sbsEnabled = mode === 'sbs'; }
  setIpdMm(mm) { this.ipdMm = Math.max(50, Math.min(75, Number(mm) || 64)); }
  setRenderScale(sc) {
    this.renderScale = Math.max(0.75, Math.min(1.25, Number(sc) || 1.0));
    this.renderer.xr?.setFramebufferScaleFactor?.(this.renderScale);
  }
  isPresenting() { return Boolean(this.renderer.xr?.isPresenting); }

  async toggleXrSession() {
    if (!this.renderer.xr || !navigator.xr) return false;
    if (this.xrSession) { await this.xrSession.end(); return false; }
    const session = await navigator.xr.requestSession('immersive-vr', {
      optionalFeatures: ['local-floor']
    });
    await this.renderer.xr.setSession(session);
    return true;
  }

  syncXrAnchor(cameraMode, pilotPos, followPos, followHeading, padHeading) {
    if (!this.isPresenting()) {
      this.xrRig.position.set(0, 0, 0);
      this.xrRig.rotation.set(0, 0, 0);
      return;
    }
    if (cameraMode === 'follow' && followPos) {
      this.xrRig.position.set(followPos.x, followPos.y - 1.4, followPos.z);
      this.xrRig.rotation.set(0, -followHeading - Math.PI * 0.5, 0);
    } else if (pilotPos) {
      const isPano = typeof window !== "undefined" && Boolean(window.__pigeonPanoSun);
      this.xrRig.position.set(pilotPos.x, isPano ? 0 : (pilotPos.y - 1.75), pilotPos.z);
      this.xrRig.rotation.set(0, padHeading + Math.PI, 0);
    }
  }

  renderFrame(heli = null) {
    const gl = this.renderer;
    this.vrHud?.update(this.isPresenting(), heli);
    gl.getSize(this.viewSize);
    const w = Math.max(1, Math.floor(this.viewSize.x));
    const h = Math.max(1, Math.floor(this.viewSize.y));
    if (this.isPresenting() || !this.sbsEnabled) {
      gl.setScissorTest(false);
      gl.setViewport(0, 0, w, h);
      gl.render(this.scene, this.camera);
      return;
    }

    const halfW = Math.max(1, Math.floor(w * 0.5));
    this.camera.updateMatrixWorld();
    this.stereoCam.eyeSep = this.ipdMm * 0.001;
    this.stereoCam.update(this.camera);

    gl.setScissorTest(true);
    gl.setViewport(0, 0, halfW, h);
    gl.setScissor(0, 0, halfW, h);
    gl.render(this.scene, this.stereoCam.cameraL);

    gl.setViewport(halfW, 0, w - halfW, h);
    gl.setScissor(halfW, 0, w - halfW, h);
    gl.render(this.scene, this.stereoCam.cameraR);
    gl.setScissorTest(false);
  }
}
