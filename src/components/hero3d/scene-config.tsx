"use client";

import { Environment, Lightformer } from "@react-three/drei";
import * as THREE from "three";

export const HERO_BG = "#0b261c";
export const GOLD = "#d4af37";
export const CLAY_BODY = "#d9bea1";
export const CLAY_FOOT = "#dfc8ad";
export const DRACO_PATH = "/draco/gltf/";

/**
 * Fine matte clay / stone-ceramic grain so sculpted skin reads as a tactile,
 * softly lit surface instead of glossy plastic. Generated procedurally on a
 * small canvas and disposed with the owning material on unmount.
 */
export function createClayGrainTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, size, size);
    // Soft tonal mottling (warm ceramic variation, never high-contrast).
    for (let i = 0; i < 48; i++) {
      const x = ((i * 97) % size);
      const y = ((i * 173) % size);
      const r = 18 + (i % 7) * 9;
      const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, i % 3 === 0 ? "rgba(232,216,196,0.22)" : "rgba(196,171,146,0.14)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Subtle micro-pore grain for a matte finish.
    const img = ctx.getImageData(0, 0, size, size);
    const data = img.data;
    for (let i = 0; i < data.length; i += 4) {
      const n = ((i * 1103515245 + 12345) >>> 16) & 15;
      const delta = (n - 8) * 0.65;
      data[i] = Math.min(255, Math.max(0, data[i] + delta));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + delta));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + delta));
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createClayMaterial(color: string, grain: THREE.Texture): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    map: grain,
    bumpMap: grain,
    bumpScale: 0.008,
    roughness: 0.84,
    metalness: 0.0,
    envMapIntensity: 0.55,
  });
}

/** Apply the matte clay skin material to a loaded GLB without discarding cached resources. */
export function applyClayMaterial(root: THREE.Object3D, material: THREE.Material) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = material;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });
}


/** Preserve authored GLTF PBR maps while setting a restrained matte finish. */
export function applyFinePbrFinish(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((mat) => {
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.roughness = Math.max(mat.roughness, 0.78);
        mat.envMapIntensity = Math.min(mat.envMapIntensity || 1, 0.55);
      }
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });
}

/** Shared soft studio HDRI + warm back-right rim to separate clay from evergreen. */
export function StudioLighting() {
  return (
    <>
      <Environment resolution={128}>
        <Lightformer form="rect" intensity={2.2} color="#f8e7cf" position={[4, 6, 3]} scale={[7, 4, 1]} />
        <Lightformer form="rect" intensity={0.9} color="#d7ece0" position={[-5, 4, 1]} scale={[5, 4, 1]} />
        <Lightformer form="ring" intensity={1.3} color="#9ae6b4" position={[-3, 3, -4]} scale={4} />
        <Lightformer form="circle" intensity={1.5} color="#e8c891" position={[4, 2, -4]} scale={3} />
      </Environment>
      <ambientLight intensity={0.42} color="#f2efe8" />
      <directionalLight position={[2.8, 6.5, 3.2]} intensity={1.35} color="#fff1dc" />
      {/* Warm rim from back-right, grazing the silhouette against #0b261c. */}
      <directionalLight position={[4.5, 2.4, -4.2]} intensity={2.1} color="#e6b977" />
      <pointLight position={[3.4, 1.8, -3.2]} intensity={1.6} color={GOLD} distance={11} />
    </>
  );
}
