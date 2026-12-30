"use client";

import { useCallback, useEffect, useMemo, useRef, type MutableRefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { FullSpaScene } from "./FullSpaScene";
import { HeroModelPreloader } from "./GltfAssetSlot";
import { ReflexologyScene } from "./ReflexologyScene";
import { ZoneLeadersOverlay, updateZoneLeaders, type LeaderRefs, type LeaderSet } from "./ZoneLeaders";
import { HERO_BG, StudioLighting } from "./scene-config";
import { FULL_SPA_BEATS, FULL_SPA_ZONES, REFLEXOLOGY_ONLY_BEATS, REFLEXOLOGY_ZONES, type BranchCode } from "@/lib/branches";
import type { Locale, SceneProps } from "./hero3d-types";

type CameraKey = { pos: [number, number, number]; target: [number, number, number] };
const WORLD_UP = new THREE.Vector3(0, 1, 0);

const SPA_CAMERA: CameraKey[] = [
  { pos: [3.9, 2.75, 3.6], target: [0, 0.15, -0.1] },
  { pos: [3.0, 2.35, 4.9], target: [0, 0.2, 0.25] },
  { pos: [-3.6, 2.5, 3.4], target: [0, 0.2, 0.2] },
  { pos: [3.6, 3.6, -2.2], target: [0, 0.15, -0.5] },
];

const REFLEX_CAMERA: CameraKey[] = [
  { pos: [2.6, 2.7, -2.9], target: [0, 0.26, -0.2] },
  { pos: [-2.9, 2.4, 1.2], target: [0, 0.26, 0.2] },
  { pos: [2.7, 2.4, 2.5], target: [0, 0.26, 0.35] },
  { pos: [-1.8, 3.0, 3.2], target: [0, 0.26, 0.4] },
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
  sceneProps,
  onLoadingChange,
  fullWeightRef,
  reflexWeightRef,
  leaderSets,
  leaderRefs,
}: {
  branch: BranchCode;
  sceneProps: Omit<SceneProps, "weightRef" | "onLoadingChange">;
  onLoadingChange?: (loading: boolean) => void;
  fullWeightRef: MutableRefObject<number>;
  reflexWeightRef: MutableRefObject<number>;
  leaderSets: readonly LeaderSet[];
  leaderRefs: MutableRefObject<LeaderRefs>;
}) {
  const fullGroup = useRef<THREE.Group>(null);
  const reflexGroup = useRef<THREE.Group>(null);
  const fullLoading = useRef(false);
  const reflexLoading = useRef(false);

  const onFullLoading = useCallback(
    (v: boolean) => {
      fullLoading.current = v;
      onLoadingChange?.(fullLoading.current || reflexLoading.current);
    },
    [onLoadingChange],
  );
  const onReflexLoading = useCallback(
    (v: boolean) => {
      reflexLoading.current = v;
      onLoadingChange?.(fullLoading.current || reflexLoading.current);
    },
    [onLoadingChange],
  );

  const { camera, size } = useThree();
  const camTarget = useRef(new THREE.Vector3(...(branch === "FULL_SPA" ? SPA_CAMERA[0].target : REFLEX_CAMERA[0].target)));

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.08);
    fullWeightRef.current = THREE.MathUtils.damp(fullWeightRef.current, branch === "FULL_SPA" ? 1 : 0, 4.2, dt);
    reflexWeightRef.current = THREE.MathUtils.damp(reflexWeightRef.current, branch === "REFLEXOLOGY_ONLY" ? 1 : 0, 4.2, dt);

    if (fullGroup.current) applyOpacity(fullGroup.current, fullWeightRef.current);
    if (reflexGroup.current) applyOpacity(reflexGroup.current, reflexWeightRef.current);

    const progress = sceneProps.progressRef.current;
    const spaKey = sampleCamera(SPA_CAMERA, FULL_SPA_BEATS.map((b) => b.at), progress);
    const refKey = sampleCamera(REFLEX_CAMERA, REFLEXOLOGY_ONLY_BEATS.map((b) => b.at), progress);

    const blend = fullWeightRef.current / Math.max(fullWeightRef.current + reflexWeightRef.current, 0.0001);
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

    // Frame the subject slightly right & center-up in camera space so it never
    // sits under the bottom-left headline; center it again on narrow screens.
    const rightShift = size.width >= 1024 ? 0.62 : size.width >= 768 ? 0.34 : 0.0;
    const upShift = size.width >= 768 ? 0.42 : 0.1;
    const t = state.clock.elapsedTime;
    const driftX = Math.sin(t * 0.24) * 0.07;
    const driftY = Math.cos(t * 0.2) * 0.035;

    const desired = new THREE.Vector3(pos[0] + driftX, pos[1] + driftY, pos[2]);
    const focus = new THREE.Vector3(...tgt);
    const forward = focus.clone().sub(desired).normalize();
    const right = new THREE.Vector3().crossVectors(forward, WORLD_UP).normalize();
    const camUp = new THREE.Vector3().crossVectors(right, forward).normalize();
    const look = focus.addScaledVector(right, -rightShift).addScaledVector(camUp, -upShift);

    camera.position.lerp(desired, 1 - Math.exp(-3.4 * dt));
    camTarget.current.lerp(look, 1 - Math.exp(-4 * dt));
    camera.lookAt(camTarget.current);
    camera.updateMatrixWorld();
    updateZoneLeaders(leaderSets, sceneProps.locale, leaderRefs, camera, size, t);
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
      <HeroModelPreloader />
      <StudioLighting />
      <group ref={fullGroup}>
        <FullSpaScene {...sceneProps} weightRef={fullWeightRef} onLoadingChange={onFullLoading} />
      </group>
      <group ref={reflexGroup}>
        <ReflexologyScene {...sceneProps} weightRef={reflexWeightRef} onLoadingChange={onReflexLoading} />
      </group>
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
  useProcedural = false,
  onLoadingChange,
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
  onLoadingChange?: (loading: boolean) => void;
}) {
  const initialPos = branch === "FULL_SPA" ? SPA_CAMERA[0].pos : REFLEX_CAMERA[0].pos;
  const fullWeightRef = useRef(branch === "FULL_SPA" ? 1 : 0);
  const reflexWeightRef = useRef(branch === "REFLEXOLOGY_ONLY" ? 1 : 0);
  const leaderRefs = useRef<LeaderRefs>({ items: new Map() });
  const leaderSets = useMemo<LeaderSet[]>(
    () => [
      { key: "spa", zones: FULL_SPA_ZONES, activeZoneId, weightRef: fullWeightRef },
      { key: "reflex", zones: REFLEXOLOGY_ZONES, activeZoneId, weightRef: reflexWeightRef },
    ],
    [activeZoneId],
  );

  return (
    <div className="relative h-full w-full" data-hero-canvas-stage={branch}>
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
        <color attach="background" args={[HERO_BG]} />
        <fog attach="fog" args={[HERO_BG, 7, 18]} />
        <StageRig
          branch={branch}
          onLoadingChange={onLoadingChange}
          fullWeightRef={fullWeightRef}
          reflexWeightRef={reflexWeightRef}
          leaderSets={leaderSets}
          leaderRefs={leaderRefs}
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
      <ZoneLeadersOverlay sets={leaderSets} refs={leaderRefs} />
    </div>
  );
}
