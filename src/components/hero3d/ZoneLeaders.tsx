"use client";

import type { MutableRefObject } from "react";
import * as THREE from "three";
import { localized, type HeroZone } from "@/lib/branches";
import type { Locale } from "./hero3d-types";
import { GOLD } from "./scene-config";

type LeaderElements = {
  group: SVGGElement | null;
  line: SVGLineElement | null;
  dot: SVGCircleElement | null;
  halo: SVGCircleElement | null;
  label: SVGTextElement | null;
};

export type LeaderSet = {
  key: string;
  zones: readonly HeroZone[];
  activeZoneId: string | null;
  weightRef: MutableRefObject<number>;
};

export type LeaderRefs = {
  items: Map<string, LeaderElements>;
};

/** Plain DOM SVG overlay sibling of <Canvas>, driven by updateZoneLeaders(). */
export function ZoneLeadersOverlay({ sets, refs }: {
  sets: readonly LeaderSet[];
  refs: MutableRefObject<LeaderRefs>;
}) {
  const entryFor = (id: string): LeaderElements => {
    let entry = refs.current.items.get(id);
    if (!entry) {
      entry = { group: null, line: null, dot: null, halo: null, label: null };
      refs.current.items.set(id, entry);
    }
    return entry;
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-[2]" data-hero-zone-leaders>
      <svg className="h-full w-full overflow-visible" aria-hidden="true">
        {sets.flatMap((set) =>
          set.zones.map((zone) => {
            const key = `${set.key}:${zone.id}`;
            const active = set.activeZoneId === zone.id;
            return (
              <g
                key={key}
                ref={(el) => { entryFor(key).group = el; }}
                opacity="0"
              >
                <line
                  ref={(el) => { entryFor(key).line = el; }}
                  stroke={GOLD}
                  strokeWidth="0.8"
                  strokeOpacity="0.85"
                  x1="0" y1="0" x2="0" y2="0"
                />
                <circle
                  ref={(el) => { entryFor(key).halo = el; }}
                  fill="none"
                  stroke={GOLD}
                  strokeWidth="0.9"
                  cx="0" cy="0" r="6" opacity="0"
                />
                <circle
                  ref={(el) => { entryFor(key).dot = el; }}
                  fill={GOLD}
                  cx="0" cy="0" r={active ? "3" : "1.8"}
                />
                <text
                  ref={(el) => { entryFor(key).label = el; }}
                  fill="#f5dfb3"
                  fontSize="10"
                  fontFamily="var(--font-body), var(--font-ethiopic), sans-serif"
                  fontWeight="600"
                  letterSpacing="0.08em"
                  x="0" y="0"
                />
              </g>
            );
          }),
        )}
      </svg>
    </div>
  );
}

const vec = new THREE.Vector3();

/** Called from StageRig's useFrame after the camera is positioned. */
export function updateZoneLeaders(
  sets: readonly LeaderSet[],
  locale: Locale,
  refs: MutableRefObject<LeaderRefs>,
  camera: THREE.Camera,
  size: { width: number; height: number },
  elapsedTime: number,
  dx = 22,
  dy = -22,
) {
  const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 2.8);
  for (const set of sets) {
    const weight = THREE.MathUtils.clamp(set.weightRef.current, 0, 1);
    for (const zone of set.zones) {
      const key = `${set.key}:${zone.id}`;
      const els = refs.current.items.get(key);
      if (!els?.group) continue;
      if (weight <= 0.01) {
        els.group.setAttribute("opacity", "0");
        continue;
      }
      vec.set(zone.position[0], zone.position[1] + 0.04, zone.position[2]).project(camera);
      const active = set.activeZoneId === zone.id;
      if (vec.z > 1 || vec.z < -1) {
        els.group.setAttribute("opacity", "0");
        continue;
      }
      const x = (vec.x * 0.5 + 0.5) * size.width;
      const y = (-vec.y * 0.5 + 0.5) * size.height;
      const lx = x + dx;
      const ly = y + dy;

      els.group.setAttribute("opacity", (weight * (active ? 0.95 : 0.26)).toFixed(2));
      els.line?.setAttribute("x1", x.toFixed(1));
      els.line?.setAttribute("y1", y.toFixed(1));
      els.line?.setAttribute("x2", lx.toFixed(1));
      els.line?.setAttribute("y2", ly.toFixed(1));
      els.dot?.setAttribute("cx", lx.toFixed(1));
      els.dot?.setAttribute("cy", ly.toFixed(1));
      els.dot?.setAttribute("r", active ? "3" : "1.8");
      if (els.halo) {
        els.halo.setAttribute("cx", lx.toFixed(1));
        els.halo.setAttribute("cy", ly.toFixed(1));
        els.halo.setAttribute("r", (5 + pulse * 4).toFixed(1));
        els.halo.setAttribute("opacity", active ? (0.6 - pulse * 0.35).toFixed(2) : "0");
      }
      if (els.label) {
        els.label.setAttribute("x", (lx + 9).toFixed(1));
        els.label.setAttribute("y", (ly + 3.5).toFixed(1));
        els.label.textContent = active ? localized(zone.label, locale) : "";
      }
    }
  }
}
