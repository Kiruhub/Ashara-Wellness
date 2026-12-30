"use client";

import { Component, Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import { useGLTF } from "@react-three/drei";
import type { Group } from "three";
import { DRACO_PATH } from "./scene-config";

type SlotState = "checking" | "loading" | "ready" | "absent";
const availabilityCache = new Map<string, boolean>();

/**
 * Drop-in GLB slot: when public/models/<name>.glb exists, it is loaded through
 * drei's useGLTF (with local Draco decoding) while the hero shows a clean
 * loading badge; the procedural sculpture is used only while checking, if
 * absent, or on error.
 */
export function GltfAssetSlot({
  url,
  fallback,
  onLoadingChange,
  children,
}: {
  url: string;
  fallback: ReactNode;
  onLoadingChange?: (loading: boolean) => void;
  children: (scene: Group) => ReactNode;
}) {
  const [state, setState] = useState<SlotState>(() =>
    availabilityCache.has(url) ? (availabilityCache.get(url) ? "loading" : "absent") : "checking",
  );

  useEffect(() => {
    let cancelled = false;
    if (availabilityCache.has(url)) {
      const cached = availabilityCache.get(url);
      queueMicrotask(() => {
        if (!cancelled) setState(cached ? "loading" : "absent");
      });
      return;
    }
    fetch(url, { method: "HEAD", cache: "no-cache" })
      .then((res) => {
        const ct = res.headers.get("content-type") ?? "";
        const ok = res.ok && !ct.includes("text/html");
        availabilityCache.set(url, ok);
        if (!cancelled) {
          setState(ok ? "loading" : "absent");
          onLoadingChange?.(ok);
        }
      })
      .catch(() => {
        availabilityCache.set(url, false);
        if (!cancelled) {
          setState("absent");
          onLoadingChange?.(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [url, onLoadingChange]);

  if (state === "loading" || state === "ready") {
    return (
      <GltfErrorBoundary
        key={url}
        onError={() => {
          availabilityCache.set(url, false);
          onLoadingChange?.(false);
        }}
        fallback={fallback}
      >
        <Suspense fallback={null}>
          <GltfLoader url={url} onReady={() => onLoadingChange?.(false)}>
            {children}
          </GltfLoader>
        </Suspense>
      </GltfErrorBoundary>
    );
  }

  return <>{fallback}</>;
}

function GltfLoader({
  url,
  onReady,
  children,
}: {
  url: string;
  onReady: () => void;
  children: (scene: Group) => ReactNode;
}) {
  const { scene } = useGLTF(url, DRACO_PATH);
  const cloned = useMemo(() => scene.clone(true), [scene]);

  useEffect(() => {
    onReady();
    return () => {
      useGLTF.clear(url);
    };
  }, [url, onReady]);

  return <>{children(cloned)}</>;
}

class GltfErrorBoundary extends Component<
  { fallback: ReactNode; onError: () => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    console.warn("[hero3d] GLB asset failed to load, using procedural geometry:", error.message);
    this.props.onError();
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
