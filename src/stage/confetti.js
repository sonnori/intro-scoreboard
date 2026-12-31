/**
 * The win, as paper in the air.
 *
 * WHY THIS IS THREE.JS AND THE FLIP IS NOT. Both are animation and they are
 * not the same job. A digit flipping is ONE element turning on one axis, and
 * CSS does that on the compositor with no canvas, no download and no frame
 * loop — reaching for WebGL there would cost 600 kB to do worse. Six hundred
 * pieces of paper, each with its own mass, spin and flutter, tumbling in
 * perspective and showing their backs as they turn, is the other kind: one
 * instanced draw call does it at 60fps, and the DOM would be on its knees.
 *
 * So this file is loaded by nothing until somebody actually wins. Until then
 * the board costs nothing to look at, which matters more than the celebration
 * does — a scoreboard is read for an hour and won once.
 *
 * Orthographic, in pixels: the camera's units ARE CSS pixels with the origin
 * at the centre of the screen, so "fall from above the top edge" is a number
 * read off the viewport rather than a guess in world units.
 */
import * as THREE from 'three';

const COUNT = 620;
const LIFE = 4.6; // seconds before the last piece is gone
const GRAVITY = 760; // px/s², about a third of real — paper, not gravel

/** Brass and paper, to go with whichever two colours the teams are wearing. */
const TRIM = ['#ffce4b', '#fff6da', '#ffffff'];

const rand = (lo, hi) => lo + Math.random() * (hi - lo);

export function createConfetti(canvas) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.setClearAlpha(0);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 4000);
  camera.position.z = 1200;

  // A rectangle of paper. DoubleSide is the point: a piece that has turned
  // edge-on and come back has to show its other face, or it reads as a sprite
  // that blinked rather than as something that tumbled.
  const geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.MeshBasicMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, COUNT);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  scene.add(mesh);

  // One flat array per quantity rather than 620 little objects: the loop runs
  // every frame and this is the difference between a GC pause and none.
  const px = new Float32Array(COUNT);
  const py = new Float32Array(COUNT);
  const pz = new Float32Array(COUNT);
  const vx = new Float32Array(COUNT);
  const vy = new Float32Array(COUNT);
  const spin = new Float32Array(COUNT * 3);
  const turn = new Float32Array(COUNT * 3);
  const size = new Float32Array(COUNT * 2);
  const drag = new Float32Array(COUNT);

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  let w = 1;
  let h = 1;

  function resize() {
    w = canvas.clientWidth || window.innerWidth;
    h = canvas.clientHeight || window.innerHeight;
    camera.left = -w / 2;
    camera.right = w / 2;
    camera.top = h / 2;
    camera.bottom = -h / 2;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  resize();
  window.addEventListener('resize', resize);

  let alive = false;
  let age = 0;
  let last = 0;
  let frameId = 0;

  function step(now) {
    frameId = 0;
    if (!alive) return;

    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    age += dt;

    const half = h / 2;
    const gone = age > LIFE;
    let onscreen = 0;

    for (let i = 0; i < COUNT; i += 1) {
      vy[i] -= GRAVITY * dt;
      // Air: a sideways wobble that depends on how fast the piece is falling,
      // which is what stops 620 rectangles descending as one sheet.
      vx[i] += Math.sin(age * drag[i] * 6 + i) * 34 * dt;
      vy[i] *= 1 - 0.7 * drag[i] * dt;

      px[i] += vx[i] * dt;
      py[i] += vy[i] * dt;
      pz[i] += 0;

      turn[i * 3] += spin[i * 3] * dt;
      turn[i * 3 + 1] += spin[i * 3 + 1] * dt;
      turn[i * 3 + 2] += spin[i * 3 + 2] * dt;

      // Below the bottom edge by its own height: gone for good.
      if (py[i] < -half - 40) continue;
      onscreen += 1;

      dummy.position.set(px[i], py[i], pz[i]);
      dummy.rotation.set(turn[i * 3], turn[i * 3 + 1], turn[i * 3 + 2]);
      dummy.scale.set(size[i * 2], size[i * 2 + 1], 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }

    // The last seconds take the paper down with them rather than cutting it.
    mat.opacity = gone ? Math.max(0, 1 - (age - LIFE) / 0.8) : 1;
    mesh.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);

    if (!onscreen || mat.opacity <= 0) {
      alive = false;
      mesh.count = 0;
      renderer.clear();
      return;
    }
    frameId = requestAnimationFrame(step);
  }

  return {
    /**
     * Throw the paper. `colors` are the match's own — the winner's first, so
     * most of what is in the air belongs to whoever just won.
     */
    fire(colors) {
      if (reduced) return; // somebody asked for no motion; a banner still says who won
      resize();

      const palette = [...colors.filter(Boolean), ...TRIM];
      const half = w / 2;

      for (let i = 0; i < COUNT; i += 1) {
        // Two cannons at the lower corners, the way a studio's actually sit.
        const left = i % 2 === 0;
        const from = left ? -half - 20 : half + 20;
        const aim = left ? rand(260, 900) : rand(-900, -260);

        px[i] = from;
        py[i] = -h / 2 + rand(-20, 60);
        pz[i] = rand(-240, 240);
        vx[i] = aim;
        vy[i] = rand(900, 1500);
        drag[i] = rand(0.35, 1.25);

        spin[i * 3] = rand(-7, 7);
        spin[i * 3 + 1] = rand(-9, 9);
        spin[i * 3 + 2] = rand(-5, 5);
        turn[i * 3] = rand(0, 6.283);
        turn[i * 3 + 1] = rand(0, 6.283);
        turn[i * 3 + 2] = rand(0, 6.283);

        const long = rand(9, 17);
        size[i * 2] = long;
        size[i * 2 + 1] = long * rand(0.38, 0.72);

        tint.set(palette[Math.floor(Math.random() * palette.length)]);
        mesh.setColorAt(i, tint);
      }

      mesh.count = COUNT;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mat.opacity = 1;
      age = 0;
      last = performance.now();
      alive = true;
      if (!frameId) frameId = requestAnimationFrame(step);
    },

    dispose() {
      alive = false;
      if (frameId) cancelAnimationFrame(frameId);
      window.removeEventListener('resize', resize);
      geo.dispose();
      mat.dispose();
      mesh.dispose();
      renderer.dispose();
    },
  };
}
