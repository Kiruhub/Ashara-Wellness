"use client";

import type { MutableRefObject } from "react";
import type { BranchCode, Bilingual, HeroBeat, HeroZone } from "@/lib/branches";
import type { Locale } from "@/lib/i18n";

export type { BranchCode, Bilingual, HeroBeat, HeroZone, Locale };

export type SceneProps = {
  /** Branch transition weight: 1 = fully visible, 0 = hidden. */
  weightRef: MutableRefObject<number>;
  /** Normalized scroll progress through the sticky hero section (0..1). */
  progressRef: MutableRefObject<number>;
  /** Index of the currently active scroll beat. */
  beatIndex: number;
  activeZoneId: string | null;
  onZoneSelect: (zoneId: string | null) => void;
  onZoneHover: (zoneId: string | null) => void;
  locale: Locale;
  /** Force procedural geometry (used when a GLB slot is absent). */
  useProcedural: boolean;
  /** Raised while a drop-in GLB is fetching/decoding. */
  onLoadingChange?: (loading: boolean) => void;
};

export type HeroPosterProps = {
  branch: BranchCode;
  locale: Locale;
  title: string;
  tagline: string;
  description: string;
  bookHref: string;
  onEnable3D?: () => void;
  reason?: string;
};
