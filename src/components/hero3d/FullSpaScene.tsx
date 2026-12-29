"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { ContactShadows, Environment, Html, Lightformer, Sparkles } from "@react-three/drei";
import * as THREE from "three";
import { GltfAssetSlot } from "./GltfAssetSlot";
import type { SceneProps } from "./hero3d-types";
import { FULL_SPA_ZONES, localized } from "@/lib/branches";

type Section = { z: number; rx: number; ry: number; cy: number };

function createLoftGeometry(sections: Section[], radial = 40, spineGroove = true): THREE.BufferGeometry {
  const rings = sections.length;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < rings; i++) {
    const s = sections[i];
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // Slightly squared-off superellipse gives a sculpted, organic body silhouette.
      const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 0.88);
      const sy = Math.sign(sa) * Math.pow(Math.abs(sa), 0.92);
      const x = s.rx * sx;
      let y = s.cy + s.ry * sy;

      if (spineGroove && sa > 0.15) {
        const groove = Math.exp(-Math.pow(x / 0.095, 2)) * Math.pow(sa, 1.4) * 0.055;
        y -= groove;
        // Subtle shoulder-blade relief near the upper back.
        const blade = Math.exp(-Math.pow((Math.abs(x) - 0.34) / 0.16, 2)) * Math.exp(-Math.pow((s.z - 0.78) / 0.35, 2));
        y += blade * 0.045 * sa;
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

  // Cap both ends so the sculpture is a closed solid.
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
  const cols = 24;
  const rows = 26;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < rows; i++) {
    const v = i / (rows - 1);
    const z = -1.15 - v * 1.45;
    for (let j = 0; j < cols; j++) {
      const u = j / (cols - 1);
      const x = (u - 0.5) * (1.05 + v * 0.2);
      const fold = Math.sin(u * Math.PI * 5 + v * 1.2) * 0.022 * (0.35 + v);
      const drape = Math.max(0, 0.42 - v * 0.62);
      const y = 0.1 + drape * Math.cos((u - 0.5) * Math.PI) * 0.55 + fold;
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
  { z: -1.42, rx: 0.40, ry: 0.20, cy: 0.15 },
  { z: -1.2, rx: 0.44, ry: 0.22, cy: 0.17 },
  { z: -0.85, rx: 0.38, ry: 0.22, cy: 0.18 },
  { z: -0.4, rx: 0.37, ry: 0.24, cy: 0.19 },
  { z: 0.05, rx: 0.42, ry: 0.26, cy: 0.21 },
  { z: 0.48, rx: 0.52, ry: 0.28, cy: 0.23 },
  { z: 0.85, rx: 0.62, ry: 0.27, cy: 0.23 },
  { z: 1.15, rx: 0.55, ry: 0.24, cy: 0.21 },
  { z: 1.4, rx: 0.20, ry: 0.16, cy: 0.18 },
];

function FullSpaSculpture({
  activeZoneId,
  onZoneSelect,
  onZoneHover,
  locale,
}: Pick<SceneProps, "activeZoneId" | "onZoneSelect" | "onZoneHover" | "locale">) {
  const torsoRef = useRef<THREE.Mesh>(null);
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
    };
  }, [geometries]);

  useFrame(({ clock }) => {
    if (!torsoRef.current) return;
    const breath = Math.sin(clock.elapsedTime * 0.85);
    torsoRef.current.scale.y = 1 + breath * 0.022;
    torsoRef.current.position.y = breath * 0.012;
  });

  const skin = "#d7c2a4";

  return (
    <group>
      {/* Massage table */}
      <mesh position={[0, -0.18, 0]} receiveShadow>
        <boxGeometry args={[1.7, 0.16, 4.2]} />
        <meshStandardMaterial color="#42251d" roughness={0.62} />
      </mesh>
      <mesh position={[0, -0.075, 0]} receiveShadow>
        <boxGeometry args={[1.62, 0.06, 4.1]} />
        <meshStandardMaterial color="#f2efe8" roughness={0.96} />
      </mesh>
      {[
        [-0.68, -1.72],
        [0.68, -1.72],
        [-0.68, 1.72],
        [0.68, 1.72],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, -0.85, z]}>
          <cylinderGeometry args={[0.055, 0.065, 1.3, 12]} />
          <meshStandardMaterial color="#275016" roughness={0.5} metalness={0.15} />
        </mesh>
      ))}

      {/* Bolster & face cradle */}
      <mesh position={[0, 0.06, -0.75]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.13, 0.13, 0.95, 24]} />
        <meshStandardMaterial color="#e7dbc4" roughness={0.92} />
      </mesh>
      <mesh position={[0, 0.02, 1.72]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.24, 0.06, 12, 32]} />
        <meshStandardMaterial color="#e7dbc4" roughness={0.9} />
      </mesh>

      {/* Sculpted prone torso */}
      <mesh ref={torsoRef} geometry={geometries.torso} castShadow receiveShadow>
        <meshStandardMaterial color={skin} roughness={0.72} metalness={0.02} />
      </mesh>

      {/* Head turned gently into the cradle */}
      <mesh position={[0.15, 0.25, 1.72]} scale={[0.85, 0.75, 1.05]} castShadow>
        <sphereGeometry args={[0.27, 32, 24]} />
        <meshStandardMaterial color={skin} roughness={0.72} />
      </mesh>
      <mesh position={[0.06, 0.36, 1.8]} scale={[0.8, 0.55, 0.95]}>
        <sphereGeometry args={[0.25, 24, 18]} />
        <meshStandardMaterial color="#42251d" roughness={0.85} />
      </mesh>

      {/* Deltoids + relaxed arms */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * 0.62, 0.19, 1.02]} scale={[1, 0.8, 1.15]} castShadow>
            <sphereGeometry args={[0.22, 24, 18]} />
            <meshStandardMaterial color={skin} roughness={0.72} />
          </mesh>
          <mesh
            position={[side * 0.78, 0.13, 0.32]}
            rotation={[Math.PI / 2 - 0.12, 0, side * 0.12]}
            castShadow
          >
            <capsuleGeometry args={[0.12, 1.05, 8, 18]} />
            <meshStandardMaterial color={skin} roughness={0.72} />
          </mesh>
          <mesh
            position={[side * 0.88, 0.11, -0.48]}
            rotation={[Math.PI / 2, 0, side * 0.05]}
            castShadow
          >
            <capsuleGeometry args={[0.095, 0.95, 8, 16]} />
            <meshStandardMaterial color={skin} roughness={0.72} />
          </mesh>
          <mesh position={[side * 0.9, 0.09, -1.0]} scale={[0.85, 0.5, 1.25]}>
            <sphereGeometry args={[0.11, 16, 12]} />
            <meshStandardMaterial color={skin} roughness={0.72} />
          </mesh>
        </group>
      ))}

      {/* Tapered legs */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh
            position={[side * 0.24, 0.14, -2.02]}
            rotation={[Math.PI / 2, 0, side * 0.04]}
            castShadow
          >
            <capsuleGeometry args={[0.18, 1.1, 8, 18]} />
            <meshStandardMaterial color={skin} roughness={0.72} />
          </mesh>
          <mesh
            position={[side * 0.26, 0.1, -3.02]}
            rotation={[Math.PI / 2 - 0.08, 0, 0]}
            castShadow
          >
            <capsuleGeometry args={[0.12, 0.95, 8, 16]} />
            <meshStandardMaterial color={skin} roughness={0.72} />
          </mesh>
          <mesh position={[side * 0.26, 0.06, -3.62]} scale={[0.85, 0.52, 1.45]}>
            <sphereGeometry args={[0.13, 16, 12]} />
            <meshStandardMaterial color={skin} roughness={0.72} />
          </mesh>
        </group>
      ))}

      {/* Draped towel over the lower body */}
      <mesh geometry={geometries.cloth} castShadow receiveShadow>
        <meshStandardMaterial color="#f2efe8" roughness={0.98} side={THREE.DoubleSide} />
      </mesh>

      {/* Interactive dorsal zone callouts */}
      {FULL_SPA_ZONES.map((zone) => {
        const active = activeZoneId === zone.id;
        return (
          <group key={zone.id} position={[zone.position[0], zone.position[1] + 0.04, zone.position[2]]}>
            <mesh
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
              <sphereGeometry args={[0.18, 16, 12]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
            <mesh scale={[1, 0.24, 1]}>
              <sphereGeometry args={[active ? 0.18 : 0.12, 20, 14]} />
              <meshStandardMaterial
                color="#b69865"
                emissive={active ? "#f3d9a4" : "#b69865"}
                emissiveIntensity={active ? 2.4 : 0.85}
                transparent
                opacity={active ? 0.95 : 0.55}
              />
            </mesh>
            {active && (
              <Html position={[0, 0.45, 0]} center distanceFactor={7} zIndexRange={[20, 0]}>
                <div className="hero3d-html-label">{localized(zone.label, locale)}</div>
              </Html>
            )}
          </group>
        );
      })}
    </group>
  );
}

export function FullSpaScene(props: SceneProps) {
  const { weightRef, useProcedural, ...sculptureProps } = props;
  const groupRef = useRef<THREE.Group>(null);
  const smooth = useRef(0);

  useFrame((_, delta) => {
    smooth.current = THREE.MathUtils.damp(smooth.current, weightRef.current, 4.5, Math.min(delta, 0.1));
    if (groupRef.current) groupRef.current.visible = smooth.current > 0.005;
  });

  return (
    <group ref={groupRef}>
      <ContactShadows position={[0, -0.29, -0.3]} opacity={0.35} scale={10} blur={2.6} far={3} frames={1} />
      <Environment resolution={128}>
        <Lightformer form="rect" intensity={2.6} color="#f8e3c0" position={[4, 5, 3]} scale={[6, 3, 1]} />
        <Lightformer form="ring" intensity={1.4} color="#9ae6b4" position={[-4, 3, -3]} scale={4} />
      </Environment>
      <ambientLight intensity={0.35} color="#f2efe8" />
      <directionalLight position={[3.5, 6, 3]} intensity={1.9} color="#fff1dc" castShadow />
      <pointLight position={[-3.5, 2.5, -2]} intensity={1.6} color="#b69865" distance={12} />
      <Sparkles count={40} scale={[7, 3, 8]} size={1.6} speed={0.22} color="#e7dbc4" opacity={0.3} />

      {useProcedural ? (
        <FullSpaSculpture {...sculptureProps} />
      ) : (
        <GltfAssetSlot url="/models/full-spa-body.glb" fallback={<FullSpaSculpture {...sculptureProps} />}>
          {(scene) => <primitive object={scene} position={[0, -0.2, -0.6]} scale={0.9} />}
        </GltfAssetSlot>
      )}
    </group>
  );
}
