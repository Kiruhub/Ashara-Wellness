"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { ContactShadows } from "@react-three/drei";
import * as THREE from "three";
import { GltfAssetSlot } from "./GltfAssetSlot";
import { ZoneMarkers } from "./ZoneMarkers";
import type { SceneProps } from "./hero3d-types";
import { FULL_SPA_ZONES } from "@/lib/branches";
import { CLAY_BODY, applyClayMaterial, createClayGrainTexture, createClayMaterial } from "./scene-config";

type Section = { z: number; rx: number; ry: number; cy: number };

function createLoftGeometry(sections: Section[], radial = 48, anatomy = true): THREE.BufferGeometry {
  const rings = sections.length;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < rings; i++) {
    const s = sections[i];
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 0.9);
      const sy = Math.sign(sa) * Math.pow(Math.abs(sa), 0.92);
      const x = s.rx * sx;
      let y = s.cy + s.ry * sy;

      if (anatomy && sa > 0.1) {
        // Lumbar-to-thoracic spinal groove.
        const groove = Math.exp(-Math.pow(x / 0.075, 2)) * Math.pow(sa, 1.5) * 0.045;
        y -= groove;
        // Paired scapulae (shoulder blades) and erector spinae ridges.
        const blade = Math.exp(-Math.pow((Math.abs(x) - 0.30) / 0.13, 2)) *
          Math.exp(-Math.pow((s.z - 0.72) / 0.34, 2));
        y += blade * 0.05 * sa;
        const erector = Math.exp(-Math.pow((Math.abs(x) - 0.12) / 0.07, 2)) * 0.025 * sa;
        y += erector;
        // Gluteal cleft / sacral dimple below the lumbar curve.
        const sacrum = Math.exp(-Math.pow(x / 0.09, 2)) *
          Math.exp(-Math.pow((s.z + 0.85) / 0.28, 2));
        y -= sacrum * 0.035 * sa;
      }
      positions.push(x, y, s.z);
    }
  }

  for (let i = 0; i < rings - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const next = (j + 1) % radial;
      const a = i * radial + j;
      const b = i * radial + next;
      const c = (i + 1) * radial + j;
      const d = (i + 1) * radial + next;
      indices.push(a, c, b, b, c, d);
    }
  }

  for (const end of [0, rings - 1]) {
    const s = sections[end];
    const centerIdx = positions.length / 3;
    positions.push(0, s.cy, s.z);
    for (let j = 0; j < radial; j++) {
      const next = (j + 1) % radial;
      const a = end * radial + j;
      const b = end * radial + next;
      if (end === 0) indices.push(centerIdx, a, b);
      else indices.push(centerIdx, b, a);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createDrapedClothGeometry(): THREE.BufferGeometry {
  const cols = 28;
  const rows = 28;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < rows; i++) {
    const v = i / (rows - 1);
    const z = -0.42 - v * 1.8;
    for (let j = 0; j < cols; j++) {
      const u = j / (cols - 1);
      const x = (u - 0.5) * (0.92 + v * 0.22);
      const fold = Math.sin(u * Math.PI * 6 + v * 1.4) * 0.018 * (0.4 + v);
      const drape = Math.max(0, 0.44 - v * 0.62);
      const y = 0.16 + drape * Math.cos((u - 0.5) * Math.PI) * 0.52 + fold;
      positions.push(x, y, z);
    }
  }
  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

const TORSO_SECTIONS: Section[] = [
  { z: -1.15, rx: 0.34, ry: 0.18, cy: 0.22 },
  { z: -0.92, rx: 0.41, ry: 0.21, cy: 0.24 },
  { z: -0.55, rx: 0.36, ry: 0.20, cy: 0.23 },
  { z: -0.15, rx: 0.32, ry: 0.20, cy: 0.23 },
  { z: 0.25, rx: 0.36, ry: 0.22, cy: 0.24 },
  { z: 0.62, rx: 0.44, ry: 0.23, cy: 0.25 },
  { z: 0.95, rx: 0.47, ry: 0.22, cy: 0.25 },
  { z: 1.2, rx: 0.38, ry: 0.18, cy: 0.23 },
  { z: 1.36, rx: 0.16, ry: 0.13, cy: 0.20 },
];

/** Anatomically informed procedural fallback used only when no GLB is present. */
function FullSpaSculpture({
  activeZoneId,
  onZoneSelect,
  onZoneHover,
}: Pick<SceneProps, "activeZoneId" | "onZoneSelect" | "onZoneHover">) {
  const torsoRef = useRef<THREE.Mesh>(null);
  const grain = useMemo(() => createClayGrainTexture(), []);
  const skin = useMemo(() => createClayMaterial(CLAY_BODY, grain), [grain]);
  const geometries = useMemo(
    () => ({
      torso: createLoftGeometry(TORSO_SECTIONS),
      cloth: createDrapedClothGeometry(),
    }),
    [],
  );

  useEffect(() => {
    return () => {
      geometries.torso.dispose();
      geometries.cloth.dispose();
      skin.dispose();
      grain.dispose();
    };
  }, [geometries, skin, grain]);

  useFrame(({ clock }) => {
    if (!torsoRef.current) return;
    const breath = Math.sin(clock.elapsedTime * 0.85);
    torsoRef.current.scale.y = 1 + breath * 0.018;
    torsoRef.current.position.y = breath * 0.008;
  });

  return (
    <group>
      <mesh ref={torsoRef} geometry={geometries.torso} material={skin} castShadow receiveShadow />

      {/* Head turned into the cradle with facial profile, ear and swept hair */}
      <group position={[0.1, 0.26, 1.56]} rotation={[0, -0.35, 0]}>
        <mesh scale={[0.82, 0.78, 1.02]} material={skin} castShadow>
          <sphereGeometry args={[0.23, 32, 24]} />
        </mesh>
        <mesh position={[0, -0.05, 0.2]} scale={[0.5, 0.45, 0.65]} material={skin}>
          <sphereGeometry args={[0.12, 20, 16]} />
        </mesh>
        <mesh position={[-0.19, 0.02, -0.02]} scale={[0.22, 0.45, 0.55]} material={skin}>
          <sphereGeometry args={[0.12, 16, 12]} />
        </mesh>
        <mesh position={[0, 0.08, -0.04]} scale={[0.84, 0.66, 0.94]}>
          <sphereGeometry args={[0.225, 28, 20]} />
          <meshStandardMaterial color="#42251d" roughness={0.9} />
        </mesh>
      </group>

      {/* Neck, trapezius, deltoids and relaxed arms/hands */}
      <mesh position={[0, 0.24, 1.34]} rotation={[Math.PI / 2, 0, 0]} material={skin}>
        <cylinderGeometry args={[0.11, 0.14, 0.24, 18]} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * 0.46, 0.28, 1.05]} scale={[1, 0.55, 1.15]} material={skin} castShadow>
            <sphereGeometry args={[0.19, 24, 18]} />
          </mesh>
          <mesh position={[side * 0.56, 0.22, 0.56]} rotation={[Math.PI / 2, 0, side * 0.08]} material={skin} castShadow>
            <capsuleGeometry args={[0.105, 0.58, 8, 18]} />
          </mesh>
          <mesh position={[side * 0.62, 0.16, -0.02]} rotation={[Math.PI / 2, 0, side * 0.05]} material={skin} castShadow>
            <capsuleGeometry args={[0.085, 0.55, 8, 16]} />
          </mesh>
          <mesh position={[side * 0.64, 0.12, -0.42]} scale={[0.75, 0.42, 1.35]} material={skin}>
            <sphereGeometry args={[0.1, 16, 12]} />
          </mesh>
        </group>
      ))}

      {/* Gluteal curve, thighs, knees, calves and relaxed feet */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * 0.19, 0.26, -1.05]} scale={[0.92, 0.72, 1.15]} material={skin} castShadow>
            <sphereGeometry args={[0.22, 22, 16]} />
          </mesh>
          <mesh position={[side * 0.2, 0.22, -1.42]} rotation={[Math.PI / 2, 0, side * 0.03]} material={skin} castShadow>
            <capsuleGeometry args={[0.145, 0.52, 8, 18]} />
          </mesh>
          <mesh position={[side * 0.21, 0.16, -1.78]} rotation={[Math.PI / 2, 0, 0]} material={skin} castShadow>
            <capsuleGeometry args={[0.095, 0.48, 8, 16]} />
          </mesh>
          <mesh position={[side * 0.21, 0.1, -2.0]} scale={[0.8, 0.45, 1.35]} material={skin}>
            <sphereGeometry args={[0.1, 16, 12]} />
          </mesh>
        </group>
      ))}

      <mesh geometry={geometries.cloth} castShadow receiveShadow>
        <meshStandardMaterial color="#f2efe8" roughness={0.96} side={THREE.DoubleSide} />
      </mesh>

      <ZoneMarkers
        zones={FULL_SPA_ZONES}
        activeZoneId={activeZoneId}
        onZoneSelect={onZoneSelect}
        onZoneHover={onZoneHover}
        ringRadius={0.12}
      />
    </group>
  );
}

export function FullSpaScene(props: SceneProps) {
  const { weightRef, useProcedural, onLoadingChange, ...sculptureProps } = props;
  const groupRef = useRef<THREE.Group>(null);
  const polishedRef = useRef<THREE.Group>(null);
  const smooth = useRef(0);
  const grain = useMemo(() => createClayGrainTexture(), []);
  const clay = useMemo(() => createClayMaterial(CLAY_BODY, grain), [grain]);

  useEffect(() => {
    return () => {
      clay.dispose();
      grain.dispose();
    };
  }, [clay, grain]);

  useFrame(({ clock }, delta) => {
    smooth.current = THREE.MathUtils.damp(smooth.current, weightRef.current, 4.5, Math.min(delta, 0.1));
    if (groupRef.current) groupRef.current.visible = smooth.current > 0.005;
    // Gentle breathing rise on the real GLB torso.
    if (polishedRef.current) {
      const breath = Math.sin(clock.elapsedTime * 0.85);
      polishedRef.current.scale.y = 1 + breath * 0.008;
      polishedRef.current.position.y = breath * 0.006;
    }
  });

  const fallback = <FullSpaSculpture {...sculptureProps} />;

  return (
    <group ref={groupRef}>
      <ContactShadows position={[0, -0.14, -0.1]} opacity={0.32} scale={9} blur={2.8} far={3} frames={1} />

      {/* Massage table — warm walnut frame & cream linen */}
      <group>
        <mesh position={[0, -0.2, 0]} receiveShadow>
          <boxGeometry args={[1.56, 0.14, 4.36]} />
          <meshStandardMaterial color="#42251d" roughness={0.72} />
        </mesh>
        <mesh position={[0, -0.1, 0]} receiveShadow>
          <boxGeometry args={[1.5, 0.08, 4.3]} />
          <meshStandardMaterial color="#f2efe8" roughness={0.96} />
        </mesh>
        {[
          [-0.62, -1.88],
          [0.62, -1.88],
          [-0.62, 1.88],
          [0.62, 1.88],
        ].map(([x, z], i) => (
          <mesh key={i} position={[x, -0.88, z]}>
            <cylinderGeometry args={[0.05, 0.06, 1.3, 12]} />
            <meshStandardMaterial color="#275016" roughness={0.48} metalness={0.18} />
          </mesh>
        ))}
        {/* Cushioned bolsters: one beneath the forehead and the face cradle beyond */}
        <mesh position={[0, 0.02, 1.36]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.11, 0.11, 0.76, 24]} />
          <meshStandardMaterial color="#e9dfcc" roughness={0.94} />
        </mesh>
        <mesh position={[0, -0.02, 1.98]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.21, 0.05, 12, 32]} />
          <meshStandardMaterial color="#e9dfcc" roughness={0.92} />
        </mesh>
      </group>

      {useProcedural ? (
        fallback
      ) : (
        <GltfAssetSlot
          url="/models/full-spa-body.glb"
          fallback={fallback}
          onLoadingChange={onLoadingChange}
        >
          {(scene) => {
            applyClayMaterial(scene, clay);
            return (
              <group ref={polishedRef}>
                <primitive object={scene} />
                <ZoneMarkers
                  zones={FULL_SPA_ZONES}
                  activeZoneId={sculptureProps.activeZoneId}
                  onZoneSelect={sculptureProps.onZoneSelect}
                  onZoneHover={sculptureProps.onZoneHover}
                  ringRadius={0.12}
                />
              </group>
            );
          }}
        </GltfAssetSlot>
      )}
    </group>
  );
}
