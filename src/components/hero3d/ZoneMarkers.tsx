"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { HeroZone } from "./hero3d-types";
import { GOLD } from "./scene-config";

/** Hairline glowing rings + surface-anchored leader dots; no flat floating discs. */
export function ZoneMarkers({
  zones,
  activeZoneId,
  onZoneSelect,
  onZoneHover,
  ringRadius = 0.13,
}: {
  zones: readonly HeroZone[];
  activeZoneId: string | null;
  onZoneSelect: (id: string | null) => void;
  onZoneHover: (id: string | null) => void;
  ringRadius?: number;
}) {
  const ringsRef = useRef<Map<string, THREE.Group>>(new Map());
  const matsRef = useRef<Map<string, THREE.MeshStandardMaterial>>(new Map());

  useFrame(({ clock }) => {
    const pulse = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 2.8);
    for (const zone of zones) {
      const active = activeZoneId === zone.id;
      const ring = ringsRef.current.get(zone.id);
      const mat = matsRef.current.get(zone.id);
      if (ring) {
        const s = active ? 1 + pulse * 0.08 : 0.92;
        ring.scale.set(s, s, s);
      }
      if (mat) {
        mat.emissiveIntensity = active ? 1.5 + pulse * 0.9 : 0.18;
        mat.opacity = active ? 0.9 : 0.22;
      }
    }
  });

  return (
    <group>
      {zones.map((zone) => {
        const active = activeZoneId === zone.id;
        const r = zone.id === "toes" ? ringRadius * 0.68 : ringRadius;
        return (
          <group key={zone.id} position={[zone.position[0], zone.position[1] + 0.014, zone.position[2]]}>
            {/* Invisible generous hit target aligned to the anatomical surface. */}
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
              <sphereGeometry args={[r * 1.35, 12, 10]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>

            <group
              ref={(el) => {
                if (el) ringsRef.current.set(zone.id, el);
                else ringsRef.current.delete(zone.id);
              }}
              rotation={[-Math.PI / 2, 0, 0]}
            >
              <mesh>
                <torusGeometry args={[r, 0.005, 8, 48]} />
                <meshStandardMaterial
                  ref={(el) => {
                    if (el) matsRef.current.set(zone.id, el);
                    else matsRef.current.delete(zone.id);
                  }}
                  color={GOLD}
                  emissive={GOLD}
                  emissiveIntensity={active ? 2.1 : 0.18}
                  roughness={0.35}
                  transparent
                  opacity={active ? 0.9 : 0.22}
                />
              </mesh>
            </group>
            <mesh>
              <sphereGeometry args={[active ? 0.022 : 0.014, 12, 10]} />
              <meshBasicMaterial color={GOLD} transparent opacity={active ? 1 : 0.32} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
