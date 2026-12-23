import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { VrStereoRig } from '../js/render/vrStereo.js';

describe('Stereoscopic SBS & WebXR Rig', () => {
  it('renders distinct left and right eye viewports separated by IPD in SBS mode', () => {
    const viewports = [];
    const renderedCameras = [];
    const mockRenderer = {
      xr: { enabled: false, isPresenting: false, setReferenceSpaceType: () => {}, addEventListener: () => {} },
      setScissorTest: () => {},
      setViewport: (x, y, w, h) => viewports.push([x, y, w, h]),
      getSize: (v) => v.set(1600, 900),
      setScissor: () => {},
      render: (_scene, cam) => renderedCameras.push(cam.clone())
    };
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(52, 16 / 9, 0.4, 1000);
    cam.position.set(0, 2, 10);
    cam.lookAt(0, 2, 0);

    const rig = new VrStereoRig(mockRenderer, scene, cam);
    expect(mockRenderer.xr.enabled).toBe(true);
    rig.setRenderScale(0.85);
    expect(rig.renderScale).toBe(0.85);

    rig.setSbsMode('sbs');
    rig.setIpdMm(68);
    rig.renderFrame();

    expect(viewports).toEqual([[0, 0, 800, 900], [800, 0, 800, 900]]);
    expect(renderedCameras.length).toBe(2);
    const posL = new THREE.Vector3().setFromMatrixPosition(renderedCameras[0].matrixWorld);
    const posR = new THREE.Vector3().setFromMatrixPosition(renderedCameras[1].matrixWorld);
    const eyeSepM = posL.distanceTo(posR);
    expect(eyeSepM).toBeCloseTo(0.068, 4);
  });

  it('anchors WebXR headset rig at Pilot Stand in LOS mode and behind heli in Follow mode', () => {
    const mockRenderer = {
      xr: { enabled: false, isPresenting: true, setReferenceSpaceType: () => {}, addEventListener: () => {} },
      setScissorTest: () => {},
      setViewport: () => {},
      render: () => {}
    };
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(52, 1, 0.4, 1000);
    const rig = new VrStereoRig(mockRenderer, scene, cam);

    rig.syncXrAnchor('pilot', { x: 10, y: 14, z: 20 }, { x: 0, y: 0, z: 0 }, 0, 0);
    expect(rig.xrRig.position.x).toBe(10);
    expect(rig.xrRig.position.y).toBeCloseTo(12.25, 3);
    expect(rig.xrRig.position.z).toBe(20);

    rig.syncXrAnchor('follow', { x: 10, y: 14, z: 20 }, { x: -5, y: 18, z: 32 }, 0, 0);
    expect(rig.xrRig.position.x).toBe(-5);
    expect(rig.xrRig.position.y).toBeCloseTo(16.6, 3);
    expect(rig.xrRig.position.z).toBe(32);
  });
});
