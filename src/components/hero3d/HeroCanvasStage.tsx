"use client";

import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { FullSpaScene } from "./FullSpaScene";
import { ReflexologyScene } from "./ReflexologyScene";
import { FULL_SPA_BEATS, REFLEXOLOGY_ONLY_BEATS, type BranchCode } from "@/lib/branches";
import type { Locale, SceneProps } from "./hero3d-types";

type CameraKey = { pos: [number, number, number]; target: [number, number, number] };

const SPA_CAMERA: CameraKey[] = [
  { pos: [3.8, 2.9, 4.3], target: [0, 0.1, 0.2] },
  { pos: [1.9, 2.15, 2.0], target: [0, 0.32, 0.62] },
  { pos: [-2.2, 1.95, 2.6], target: [-0.12, 0.3, 0.95] },
  { pos: [3.2, 3.5, -0.6], target: [0, 0.05, -0.45] },
];

const REFLEX_CAMERA: CameraKey[] = [
  { pos: [2.6, 2.9, -2.8], target: [0, 0.05, -0.65] },
  { pos: [-2.5, 2.6, 0.6], target: [0.05, 0.05, 0.05] },
  { pos: [2.4, 2.45, 2.5], target: [0, 0.05, 0.8] },
  { pos: [-1.6, 3.1, 3.3], target: [0, 0.05, 1.15] },
];

function lerpTuple(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function sampleCamera(keys: CameraKey[], ats: number[], p: number): CameraKey {
  const clamped = THREE.MathUtils.clamp(p, 0, 1);
  for (let i = 0; i < keys.length - 1; i++) {
    const a0 = ats[i];
    const a1 = ats[i + 1];
    if (clamped >= a0 && clamped <= a1) {
      const t = (clamped - a0) / Math.max(a1 - a0, 0.0001);
      const ease = t * t * (3 - 2 * t);
      return {
        pos: lerpTuple(keys[i].pos, keys[i + 1].pos, ease),
        target: lerpTuple(keys[i].target, keys[i + 1].target, ease),
      };
    }
  }
  return keys[keys.length - 1];
}

function applyOpacity(group: THREE.Group, weight: number) {
  group.visible = weight > 0.004;
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (!(mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshBasicMaterial)) continue;
      if (mat.userData.baseOpacity === undefined) {
        mat.userData.baseOpacity = mat.opacity;
        mat.userData.baseDepthWrite = mat.depthWrite;
      }
      const base = mat.userData.baseOpacity as number;
      const nextOpacity = base * weight;
      if (Math.abs(mat.opacity - nextOpacity) > 0.004) mat.opacity = nextOpacity;
      const shouldBeTransparent = base < 1 || weight < 0.995;
      if (mat.transparent !== shouldBeTransparent) {
        mat.transparent = shouldBeTransparent;
        mat.needsUpdate = true;
      }
      mat.depthWrite = weight > 0.98 ? Boolean(mat.userData.baseDepthWrite) : false;
    }
  });
}

function StageRig({
  branch,
  inView,
  sceneProps,
}: {
  branch: BranchCode;
  inView: boolean;
  sceneProps: Omit<SceneProps, "weightRef">;
}) {
  const fullGroup = useRef<THREE.Group>(null);
  const reflexGroup = useRef<THREE.Group>(null);
  const fullWeight = useRef(branch === "FULL_SPA" ? 1 : 0);
  const reflexWeight = useRef(branch === "REFLEXOLOGY_ONLY" ? 1 : 0);
  const camTarget = useRef(new THREE.Vector3(...(branch === "FULL_SPA" ? SPA_CAMERA[0].target : REFLEX_CAMERA[0].target)));
  const { camera } = useThree();

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.08);
    fullWeight.current = THREE.MathUtils.damp(fullWeight.current, branch === "FULL_SPA" ? 1 : 0, 4.2, dt);
    reflexWeight.current = THREE.MathUtils.damp(reflexWeight.current, branch === "REFLEXOLOGY_ONLY" ? 1 : 0, 4.2, dt);

    if (fullGroup.current) applyOpacity(fullGroup.current, fullWeight.current);
    if (reflexGroup.current) applyOpacity(reflexGroup.current, reflexWeight.current);

    const progress = sceneProps.progressRef.current;
    const spaKey = sampleCamera(SPA_CAMERA, FULL_SPA_BEATS.map((b) => b.at), progress);
    const refKey = sampleCamera(REFLEX_CAMERA, REFLEXOLOGY_ONLY_BEATS.map((b) => b.at), progress);

    const blend = fullWeight.current / Math.max(fullWeight.current + reflexWeight.current, 0.0001);
    const pos: [number, number, number] = [
      THREE.MathUtils.lerp(refKey.pos[0], spaKey.pos[0], blend),
      THREE.MathUtils.lerp(refKey.pos[1], spaKey.pos[1], blend),
      THREE.MathUtils.lerp(refKey.pos[2], spaKey.pos[2], blend),
    ];
    const tgt: [number, number, number] = [
      THREE.MathUtils.lerp(refKey.target[0], spaKey.target[0], blend),
      THREE.MathUtils.lerp(refKey.target[1], spaKey.target[1], blend),
      THREE.MathUtils.lerp(refKey.target[2], spaKey.target[2], blend),
    ];

    const t = state.clock.elapsedTime;
    const driftX = Math.sin(t * 0.28) * 0.12;
    const driftY = Math.cos(t * 0.22) * 0.06;

    const desired = new THREE.Vector3(pos[0] + driftX, pos[1] + driftY, pos[2]);
    camera.position.lerp(desired, 1 - Math.exp(-4 * dt));
    camTarget.current.lerp(new THREE.Vector3(...tgt), 1 - Math.exp(-5 * dt));
    camera.lookAt(camTarget.current);
    camera.updateMatrixWorld();
  });

  // Explicit disposal of geometries, materials and textures owned by this stage.
  const resources = useMemo(() => ({ geometries: new Set<THREE.BufferGeometry>(), materials: new Set<THREE.Material>(), textures: new Set<THREE.Texture>() }), []);

  useEffect(() => {
    const roots = [fullGroup.current, reflexGroup.current].filter(Boolean) as THREE.Group[];
    for (const root of roots) {
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) resources.geometries.add(mesh.geometry);
        if (mesh.material) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) {
            resources.materials.add(m);
            for (const value of Object.values(m)) {
              if (value && typeof value === "object" && (value as THREE.Texture).isTexture) {
                resources.textures.add(value as THREE.Texture);
              }
            }
          }
        }
      });
    }
    return () => {
      resources.textures.forEach((t) => t.dispose());
      resources.materials.forEach((m) => m.dispose());
      resources.geometries.forEach((g) => g.dispose());
      resources.textures.clear();
      resources.materials.clear();
      resources.geometries.clear();
    };
  }, [resources]);

  return (
    <>
      <group ref={fullGroup}>
        <FullSpaScene {...sceneProps} weightRef={fullWeight} />
      </group>
      <group ref={reflexGroup}>
        <ReflexologyScene {...sceneProps} weightRef={reflexWeight} />
      </group>
      {/* `inView` also guards heavy continuous effects inside children via group visibility */}
      <group visible={inView} />
    </>
  );
}

export default function HeroCanvasStage({
  branch,
  inView,
  activeZoneId,
  onZoneSelect,
  onZoneHover,
  locale,
  progressRef,
  beatIndex,
  useProcedural = true,
}: {
  branch: BranchCode;
  inView: boolean;
  activeZoneId: string | null;
  onZoneSelect: (zoneId: string | null) => void;
  onZoneHover: (zoneId: string | null) => void;
  locale: Locale;
  progressRef: { current: number };
  beatIndex: number;
  useProcedural?: boolean;
}) {
  const initialPos = branch === "FULL_SPA" ? SPA_CAMERA[0].pos : REFLEX_CAMERA[0].pos;

  return (
    <div className="h-full w-full" data-hero-canvas-stage={branch}>
      <Canvas
        dpr={[1, 2]}
        frameloop={inView ? "always" : "never"}
        shadows={false}
        camera={{ position: initialPos, fov: 36, near: 0.1, far: 40 }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.05;
        }}
      >
        <color attach="background" args={["#0b3b2b"]} />
        <fog attach="fog" args={["#0b3b2b", 7, 18]} />
        <StageRig
          branch={branch}
          inView={inView}
          sceneProps={{
            progressRef,
            beatIndex,
            activeZoneId,
            onZoneSelect,
            onZoneHover,
            locale,
            useProcedural,
          }}
        />
      </Canvas>
    </div>
  );
}
