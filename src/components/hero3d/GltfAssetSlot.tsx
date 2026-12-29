"use client";

import { Component, Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import { useGLTF } from "@react-three/drei";
import type { Group } from "three";

const availabilityCache = new Map<string, boolean>();

/**
 * Drop-in GLB slot: when public/models/<name>.glb exists, it is loaded through
 * drei's useGLTF; otherwise (or on any load error) `fallback` procedural scene renders.
 */
export function GltfAssetSlot({
  url,
  fallback,
  children,
}: {
  url: string;
  fallback: ReactNode;
  children: (scene: Group) => ReactNode;
}) {
  const [state, setState] = useState<"checking" | "ready" | "absent">(() =>
    availabilityCache.has(url) ? (availabilityCache.get(url) ? "ready" : "absent") : "checking",
  );

  useEffect(() => {
    let cancelled = false;
    if (availabilityCache.has(url)) {
      const cached = availabilityCache.get(url);
      queueMicrotask(() => {
        if (!cancelled) setState(cached ? "ready" : "absent");
      });
      return;
    }
    fetch(url, { method: "HEAD", cache: "no-cache" })
      .then((res) => {
        const ct = res.headers.get("content-type") ?? "";
        const ok = res.ok && !ct.includes("text/html");
        availabilityCache.set(url, ok);
        if (!cancelled) setState(ok ? "ready" : "absent");
      })
      .catch(() => {
        availabilityCache.set(url, false);
        if (!cancelled) setState("absent");
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (state !== "ready") return <>{fallback}</>;

  return (
    <GltfErrorBoundary key={url} onError={() => availabilityCache.set(url, false)} fallback={fallback}>
      <Suspense fallback={fallback}>
        <GltfLoader url={url}>{children}</GltfLoader>
      </Suspense>
    </GltfErrorBoundary>
  );
}

function GltfLoader({
  url,
  children,
}: {
  url: string;
  children: (scene: Group) => ReactNode;
}) {
  const { scene } = useGLTF(url);
  const cloned = useMemo(() => scene.clone(true), [scene]);

  useEffect(() => {
    return () => {
      useGLTF.clear(url);
    };
  }, [url]);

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
