"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { ContactShadows } from "@react-three/drei";
import * as THREE from "three";
import { GltfAssetSlot } from "./GltfAssetSlot";
import { ZoneMarkers } from "./ZoneMarkers";
import type { SceneProps } from "./hero3d-types";
import { REFLEXOLOGY_ZONES } from "@/lib/branches";
import { CLAY_FOOT, applyClayMaterial, createClayGrainTexture, createClayMaterial } from "./scene-config";

type FootProfile = { z: number; rx: number; ry: number; cx: number; cy: number };

const FOOT_PROFILE: FootProfile[] = [
  { z: -1.13, rx: 0.20, ry: 0.22, cx: 0.0, cy: 0.24 },
  { z: -0.9, rx: 0.34, ry: 0.26, cx: 0.0, cy: 0.25 },
  { z: -0.5, rx: 0.33, ry: 0.25, cx: -0.02, cy: 0.26 },
  { z: -0.05, rx: 0.29, ry: 0.22, cx: -0.03, cy: 0.28 },
  { z: 0.38, rx: 0.37, ry: 0.24, cx: -0.01, cy: 0.28 },
  { z: 0.72, rx: 0.45, ry: 0.27, cx: 0.0, cy: 0.27 },
  { z: 0.98, rx: 0.46, ry: 0.25, cx: 0.01, cy: 0.27 },
  { z: 1.08, rx: 0.42, ry: 0.20, cx: 0.01, cy: 0.27 },
];

function sampleFoot(z: number): FootProfile {
  const clamped = THREE.MathUtils.clamp(z, FOOT_PROFILE[0].z, FOOT_PROFILE[FOOT_PROFILE.length - 1].z);
  for (let i = 0; i < FOOT_PROFILE.length - 1; i++) {
    const a = FOOT_PROFILE[i];
    const b = FOOT_PROFILE[i + 1];
    if (clamped >= a.z && clamped <= b.z) {
      const t = (clamped - a.z) / (b.z - a.z);
      const s = t * t * (3 - 2 * t);
      return {
        z: clamped,
        rx: THREE.MathUtils.lerp(a.rx, b.rx, s),
        ry: THREE.MathUtils.lerp(a.ry, b.ry, s),
        cx: THREE.MathUtils.lerp(a.cx, b.cx, s),
        cy: THREE.MathUtils.lerp(a.cy, b.cy, s),
      };
    }
  }
  return FOOT_PROFILE[FOOT_PROFILE.length - 1];
}

/** Sculpted sole relief: recessed medial arch, fuller heel and ball pads. */
function soleRelief(x: number, z: number): number {
  const heelPad = 0.035 * Math.exp(-Math.pow((z + 0.86) / 0.28, 2)) * Math.exp(-Math.pow(x / 0.3, 2));
  const ballPad = 0.045 * Math.exp(-Math.pow((z - 0.68) / 0.26, 2)) * Math.exp(-Math.pow(x / 0.42, 2));
  const archCut =
    -0.09 * Math.exp(-Math.pow((z - 0.0) / 0.38, 2)) * Math.exp(-Math.pow((x - 0.14) / 0.22, 2));
  return heelPad + ballPad + archCut;
}

function createFootGeometry(lengthSteps = 72, radial = 44): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const z0 = FOOT_PROFILE[0].z;
  const z1 = FOOT_PROFILE[FOOT_PROFILE.length - 1].z;

  for (let i = 0; i < lengthSteps; i++) {
    const z = THREE.MathUtils.lerp(z0, z1, i / (lengthSteps - 1));
    const p = sampleFoot(z);
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 0.9);
      const sy = Math.sign(sa) * Math.pow(Math.abs(sa), 0.86);
      const x = p.cx + p.rx * sx;
      // Sole (+Y) carries the anatomical relief; dorsum stays smooth.
      const y = p.cy + p.ry * sy + (sa > 0 ? soleRelief(x, z) * Math.pow(sa, 1.2) : 0);
      positions.push(x, y, z);
    }
  }

  for (let i = 0; i < lengthSteps - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const next = (j + 1) % radial;
      const a = i * radial + j;
      const b = i * radial + next;
      const c = (i + 1) * radial + j;
      const d = (i + 1) * radial + next;
      indices.push(a, c, b, b, c, d);
    }
  }

  for (const end of [0, lengthSteps - 1]) {
    const p = FOOT_PROFILE[end === 0 ? 0 : FOOT_PROFILE.length - 1];
    const center = positions.length / 3;
    positions.push(p.cx, p.cy, p.z);
    for (let j = 0; j < radial; j++) {
      const next = (j + 1) % radial;
      const a = end * radial + j;
      const b = end * radial + next;
      if (end === 0) indices.push(center, a, b);
      else indices.push(center, b, a);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

const TOES = [
  { x: 0.27, z: 1.14, r: 0.085, len: 0.24, rot: -0.06 },
  { x: 0.1, z: 1.16, r: 0.072, len: 0.22, rot: -0.02 },
  { x: -0.06, z: 1.12, r: 0.065, len: 0.19, rot: 0.02 },
  { x: -0.21, z: 1.06, r: 0.058, len: 0.16, rot: 0.06 },
  { x: -0.34, z: 0.98, r: 0.05, len: 0.13, rot: 0.1 },
];

/** Anatomically shaped procedural fallback when no GLB is present. */
function ReflexologySculpture({
  activeZoneId,
  onZoneSelect,
  onZoneHover,
}: Pick<SceneProps, "activeZoneId" | "onZoneSelect" | "onZoneHover">) {
  const rootRef = useRef<THREE.Group>(null);
  const footGeometry = useMemo(() => createFootGeometry(), []);
  const grain = useMemo(() => createClayGrainTexture(), []);
  const skin = useMemo(() => createClayMaterial(CLAY_FOOT, grain), [grain]);

  useEffect(() => {
    return () => {
      footGeometry.dispose();
      skin.dispose();
      grain.dispose();
    };
  }, [footGeometry, skin, grain]);

  useFrame(({ clock }) => {
    if (!rootRef.current) return;
    rootRef.current.rotation.z = Math.sin(clock.elapsedTime * 0.35) * 0.008;
  });

  return (
    <group ref={rootRef} rotation={[0, 0.06, 0]}>
      {/* Ankle & lower leg continuing from the heel */}
      <mesh position={[0, 0.14, -1.45]} rotation={[Math.PI / 2 - 0.08, 0, 0]} material={skin} castShadow>
        <capsuleGeometry args={[0.19, 0.72, 10, 22]} />
      </mesh>
      {/* Medial & lateral malleoli */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.22, 0.2, -1.08]} scale={[0.7, 0.8, 1.0]} material={skin}>
          <sphereGeometry args={[0.09, 16, 12]} />
        </mesh>
      ))}

      <mesh geometry={footGeometry} material={skin} castShadow receiveShadow />

      {TOES.map((toe, i) => (
        <group key={i} position={[toe.x, 0.3, toe.z]} rotation={[Math.PI / 2 - 0.12, 0, toe.rot]}>
          <mesh material={skin} castShadow>
            <capsuleGeometry args={[toe.r, toe.len, 8, 16]} />
          </mesh>
          <mesh position={[0, toe.r * 0.78, toe.len * 0.24]} scale={[0.82, 0.28, 0.95]}>
            <sphereGeometry args={[toe.r * 0.6, 14, 10]} />
            <meshStandardMaterial color="#f0e5d5" roughness={0.62} />
          </mesh>
        </group>
      ))}

      <ZoneMarkers
        zones={REFLEXOLOGY_ZONES}
        activeZoneId={activeZoneId}
        onZoneSelect={onZoneSelect}
        onZoneHover={onZoneHover}
        ringRadius={0.14}
      />
    </group>
  );
}

export function ReflexologyScene(props: SceneProps) {
  const { weightRef, useProcedural, onLoadingChange, ...sculptureProps } = props;
  const groupRef = useRef<THREE.Group>(null);
  const polishedRef = useRef<THREE.Group>(null);
  const smooth = useRef(0);
  const grain = useMemo(() => createClayGrainTexture(), []);
  const clay = useMemo(() => createClayMaterial(CLAY_FOOT, grain), [grain]);

  useEffect(() => {
    return () => {
      clay.dispose();
      grain.dispose();
    };
  }, [clay, grain]);

  useFrame((_, delta) => {
    smooth.current = THREE.MathUtils.damp(smooth.current, weightRef.current, 4.5, Math.min(delta, 0.1));
    if (groupRef.current) groupRef.current.visible = smooth.current > 0.005;
  });

  const fallback = <ReflexologySculpture {...sculptureProps} />;

  return (
    <group ref={groupRef}>
      <ContactShadows position={[0, -0.16, 0.05]} opacity={0.3} scale={7} blur={2.5} far={2.6} frames={1} />

      {/* Quiet linen pad beneath the foot */}
      <mesh position={[0, -0.16, -0.05]} receiveShadow>
        <boxGeometry args={[1.45, 0.06, 3.35]} />
        <meshStandardMaterial color="#f2efe8" roughness={0.96} />
      </mesh>
      <mesh position={[0, -0.22, -0.05]}>
        <boxGeometry args={[1.54, 0.08, 3.44]} />
        <meshStandardMaterial color="#42251d" roughness={0.74} />
      </mesh>

      {useProcedural ? (
        fallback
      ) : (
        <GltfAssetSlot
          url="/models/reflexology-foot.glb"
          fallback={fallback}
          onLoadingChange={onLoadingChange}
        >
          {(scene) => {
            applyClayMaterial(scene, clay);
            return (
              <group ref={polishedRef}>
                <primitive object={scene} />
                <ZoneMarkers
                  zones={REFLEXOLOGY_ZONES}
                  activeZoneId={sculptureProps.activeZoneId}
                  onZoneSelect={sculptureProps.onZoneSelect}
                  onZoneHover={sculptureProps.onZoneHover}
                  ringRadius={0.14}
                />
              </group>
            );
          }}
        </GltfAssetSlot>
      )}
    </group>
  );
}
