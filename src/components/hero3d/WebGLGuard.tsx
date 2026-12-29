"use client";

import { Component, useCallback, useEffect, useState, type ReactNode } from "react";
import { BRANCH_META, localized } from "@/lib/branches";
import type { HeroPosterProps } from "./hero3d-types";

export type WebGLMode = "checking" | "3d" | "poster";

export type WebGLDecision = {
  mode: WebGLMode;
  reason: string;
  forceable: boolean;
};

/**
 * Pure DOM capability detection — intentionally free of any `three` import so
 * fallback visitors never download the 3D bundle.
 */
export function detectWebGL(): { ok: boolean; reason: string } {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return { ok: false, reason: "ssr" };
  }

  const params = new URLSearchParams(window.location.search);
  if (params.get("hero3d") === "poster") return { ok: false, reason: "forced-poster" };

  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (reducedMotion && params.get("hero3d") !== "1") {
    return { ok: false, reason: "reduced-motion" };
  }

  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const ua = nav.userAgent || "";
  const headless = nav.webdriver || /HeadlessChrome|PhantomJS|jsdom|Googlebot|Bingbot/i.test(ua);
  if (headless && params.get("hero3d") !== "1") {
    return { ok: false, reason: "headless" };
  }

  const lowPower =
    (typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency <= 2) ||
    (typeof nav.deviceMemory === "number" && nav.deviceMemory <= 2) ||
    Boolean(nav.connection?.saveData);
  if (lowPower && params.get("hero3d") !== "1") {
    return { ok: false, reason: "low-power" };
  }

  try {
    const canvas = document.createElement("canvas");
    const gl =
      (canvas.getContext("webgl2", { powerPreference: "high-performance" }) as WebGL2RenderingContext | null) ??
      (canvas.getContext("webgl") as WebGLRenderingContext | null);
    if (!gl) return { ok: false, reason: "no-webgl" };
    const lose = gl.getExtension("WEBGL_lose_context");
    lose?.loseContext();
    return { ok: true, reason: "ok" };
  } catch {
    return { ok: false, reason: "no-webgl" };
  }
}

export function useWebGLGuard(): WebGLDecision & { enable3D: () => void } {
  const [decision, setDecision] = useState<WebGLDecision>({ mode: "checking", reason: "checking", forceable: false });

  useEffect(() => {
    const evaluate = () => {
      const result = detectWebGL();
      const params = new URLSearchParams(window.location.search);
      const forced = params.get("hero3d") === "1";
      setDecision({
        mode: result.ok ? "3d" : "poster",
        reason: result.reason,
        forceable: !result.ok && result.reason !== "forced-poster" && !forced,
      });
    };
    evaluate();
    window.addEventListener("popstate", evaluate);
    return () => window.removeEventListener("popstate", evaluate);
  }, []);

  const enable3D = useCallback(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("hero3d", "1");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    setDecision({ mode: "3d", reason: "user-opt-in", forceable: false });
  }, []);

  return { ...decision, enable3D };
}

type BoundaryProps = {
  children: ReactNode;
  fallback: ReactNode;
  onError?: (error: Error) => void;
};
type BoundaryState = { hasError: boolean };

export class WebGLErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { hasError: false };

  static getDerivedStateFromError(): BoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error("[hero3d] WebGL scene error:", error);
    this.props.onError?.(error);
  }

  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

/** Editorial static poster artwork used behind the unified hero overlay. */
export function HeroPoster({
  branch,
  locale,
  reason,
}: HeroPosterProps) {
  const poster = branch === "FULL_SPA" ? "/site/hero-poster-full-spa.svg" : "/site/hero-poster-reflexology.svg";
  const meta = BRANCH_META[branch];

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0b3b2b]" data-hero-poster={branch} data-poster-reason={reason ?? "static"}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={poster}
        alt={localized(meta.eyebrow, locale)}
        className="hero3d-poster-img absolute inset-0 h-full w-full object-cover transition-opacity duration-700"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#06291e]/85 via-[#095d40]/25 to-[#06291e]/30" />
    </div>
  );
}
