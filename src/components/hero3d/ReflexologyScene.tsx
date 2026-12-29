"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { ContactShadows, Environment, Html, Lightformer, Sparkles } from "@react-three/drei";
import * as THREE from "three";
import { GltfAssetSlot } from "./GltfAssetSlot";
import type { SceneProps } from "./hero3d-types";
import { REFLEXOLOGY_ZONES, localized } from "@/lib/branches";

type FootProfile = { z: number; rx: number; ry: number; cx: number };

const FOOT_PROFILE: FootProfile[] = [
  { z: -1.38, rx: 0.20, ry: 0.18, cx: 0 },
  { z: -1.12, rx: 0.40, ry: 0.27, cx: 0 },
  { z: -0.72, rx: 0.40, ry: 0.28, cx: -0.01 },
  { z: -0.25, rx: 0.34, ry: 0.22, cx: -0.02 },
  { z: 0.2, rx: 0.39, ry: 0.22, cx: -0.02 },
  { z: 0.62, rx: 0.50, ry: 0.25, cx: 0 },
  { z: 0.98, rx: 0.56, ry: 0.25, cx: 0.01 },
  { z: 1.18, rx: 0.51, ry: 0.21, cx: 0.02 },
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
      };
    }
  }
  return FOOT_PROFILE[FOOT_PROFILE.length - 1];
}

/** Sculpted sole relief: recessed medial arch, raised heel and ball pads. */
function soleRelief(x: number, z: number): number {
  const heelPad = 0.045 * Math.exp(-Math.pow((z + 1.05) / 0.3, 2)) * Math.exp(-Math.pow(x / 0.35, 2));
  const ballPad = 0.055 * Math.exp(-Math.pow((z - 0.85) / 0.28, 2)) * Math.exp(-Math.pow(x / 0.48, 2));
  const archCut =
    -0.105 *
    Math.exp(-Math.pow((z - 0.02) / 0.42, 2)) *
    Math.exp(-Math.pow((x - 0.17) / 0.24, 2));
  const toeMound = 0.02 * Math.exp(-Math.pow((z - 1.08) / 0.2, 2));
  return heelPad + ballPad + archCut + toeMound;
}

function soleY(x: number, z: number): number {
  const p = sampleFoot(z);
  const dx = (x - p.cx) / p.rx;
  const dome = Math.sqrt(Math.max(0.02, 1 - dx * dx));
  return p.ry * Math.pow(dome, 0.7) + soleRelief(x, z);
}

function createFootGeometry(lengthSteps = 64, radial = 40): THREE.BufferGeometry {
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
      const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 0.88);
      const sy = Math.sign(sa) * Math.pow(Math.abs(sa), 0.85);
      const x = p.cx + p.rx * sx;
      // Sole faces +Y; apply relief only to the upper half of each ring.
      const y = p.ry * sy + (sa > 0 ? soleRelief(x, z) * Math.pow(sa, 1.2) : 0);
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
    positions.push(p.cx, 0, p.z);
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
  { x: -0.4, z: 1.42, r: 0.135, len: 0.36, rot: -0.08 },
  { x: -0.2, z: 1.38, r: 0.105, len: 0.32, rot: -0.03 },
  { x: 0.0, z: 1.34, r: 0.095, len: 0.28, rot: 0.01 },
  { x: 0.2, z: 1.28, r: 0.085, len: 0.24, rot: 0.05 },
  { x: 0.38, z: 1.2, r: 0.072, len: 0.2, rot: 0.1 },
];

function ReflexologySculpture({
  activeZoneId,
  onZoneSelect,
  onZoneHover,
  locale,
}: Pick<SceneProps, "activeZoneId" | "onZoneSelect" | "onZoneHover" | "locale">) {
  const rootRef = useRef<THREE.Group>(null);
  const footGeometry = useMemo(() => createFootGeometry(), []);

  useEffect(() => {
    return () => footGeometry.dispose();
  }, [footGeometry]);

  useFrame(({ clock }) => {
    if (!rootRef.current) return;
    // Subtle living pulse of the pressure zones, not of the anatomy.
    rootRef.current.rotation.z = Math.sin(clock.elapsedTime * 0.35) * 0.012;
  });

  const skin = "#d9c4a7";

  return (
    <group ref={rootRef} rotation={[0, 0.18, 0]} position={[0, 0.05, 0]}>
      {/* Ankle / lower leg continuing from the heel */}
      <mesh position={[-0.02, -0.05, -1.72]} rotation={[Math.PI / 2 - 0.22, 0, 0]} castShadow>
        <capsuleGeometry args={[0.21, 0.62, 10, 22]} />
        <meshStandardMaterial color={skin} roughness={0.7} />
      </mesh>

      {/* Parametric sole + dorsum */}
      <mesh geometry={footGeometry} castShadow receiveShadow>
        <meshStandardMaterial color={skin} roughness={0.72} metalness={0.02} />
      </mesh>

      {/* Five toes with subtle nails */}
      {TOES.map((toe, i) => (
        <group key={i} position={[toe.x, -0.02, toe.z]} rotation={[Math.PI / 2 - 0.14, 0, toe.rot]}>
          <mesh castShadow>
            <capsuleGeometry args={[toe.r, toe.len, 8, 16]} />
            <meshStandardMaterial color={skin} roughness={0.72} />
          </mesh>
          <mesh position={[0, toe.r * 0.78, toe.len * 0.26]} scale={[0.85, 0.3, 0.95]}>
            <sphereGeometry args={[toe.r * 0.62, 14, 10]} />
            <meshStandardMaterial color="#f2e6d5" roughness={0.45} />
          </mesh>
        </group>
      ))}

      {/* Glowing reflexology zone patches + interactive hit areas */}
      {REFLEXOLOGY_ZONES.map((zone) => {
        const x = zone.position[0];
        const z = zone.position[2];
        const y = soleY(x, z) + 0.018;
        const active = activeZoneId === zone.id;
        const scale = zone.id === "ball" ? 0.36 : zone.id === "heel" ? 0.32 : zone.id === "arch" ? 0.28 : 0.42;
        return (
          <group key={zone.id} position={[x, y, z]}>
            <mesh
              rotation={[-Math.PI / 2, 0, 0]}
              scale={[scale, zone.id === "toes" ? scale * 0.55 : scale * 0.8, 1]}
              onPointerOver={(e) => {
                e.stopPropagation();
                onZoneHover(zone.id);
                document.body.style.cursor = "pointer";
              }}
              onPointerOut={() => {
                onZoneHover(null);
                document.body.style.cursor = "auto";
              }}
              onClick={(e) => {
                e.stopPropagation();
                onZoneSelect(active ? null : zone.id);
              }}
            >
              <circleGeometry args={[1, 28]} />
              <meshStandardMaterial
                color={active ? "#f5dfb3" : "#b69865"}
                emissive={active ? "#ffdca0" : "#b69865"}
                emissiveIntensity={active ? 2.6 : 1.1}
                transparent
                opacity={active ? 0.9 : 0.45}
                depthWrite={false}
              />
            </mesh>
            <mesh position={[0, 0.12, 0]}>
              <sphereGeometry args={[0.035, 12, 10]} />
              <meshBasicMaterial color={active ? "#fff1d4" : "#e7dbc4"} />
            </mesh>
            {active && (
              <Html position={[0, 0.65, 0]} center distanceFactor={6.5} zIndexRange={[20, 0]}>
                <div className="hero3d-html-label">{localized(zone.label, locale)}</div>
              </Html>
            )}
          </group>
        );
      })}
    </group>
  );
}

export function ReflexologyScene(props: SceneProps) {
  const { weightRef, useProcedural, ...sculptureProps } = props;
  const groupRef = useRef<THREE.Group>(null);
  const smooth = useRef(0);

  useFrame((_, delta) => {
    smooth.current = THREE.MathUtils.damp(smooth.current, weightRef.current, 4.5, Math.min(delta, 0.1));
    if (groupRef.current) groupRef.current.visible = smooth.current > 0.005;
  });

  return (
    <group ref={groupRef}>
      <ContactShadows position={[0, -0.42, 0]} opacity={0.3} scale={7} blur={2.4} far={2.4} frames={1} />
      <Environment resolution={128}>
        <Lightformer form="rect" intensity={2.4} color="#f8e3c0" position={[3, 5, 2]} scale={[5, 3, 1]} />
        <Lightformer form="circle" intensity={1.6} color="#9ae6b4" position={[-3, 3, -3]} scale={4} />
      </Environment>
      <ambientLight intensity={0.4} color="#f2efe8" />
      <directionalLight position={[2.5, 6, 3.5]} intensity={1.8} color="#fff3df" castShadow />
      <pointLight position={[-3, 2, 1]} intensity={1.4} color="#b69865" distance={10} />
      <Sparkles count={32} scale={[5, 2, 6]} size={1.4} speed={0.2} color="#f3d9a4" opacity={0.32} />

      {useProcedural ? (
        <ReflexologySculpture {...sculptureProps} />
      ) : (
        <GltfAssetSlot url="/models/reflexology-foot.glb" fallback={<ReflexologySculpture {...sculptureProps} />}>
          {(scene) => <primitive object={scene} position={[0, -0.1, 0]} scale={1} />}
        </GltfAssetSlot>
      )}
    </group>
  );
}
