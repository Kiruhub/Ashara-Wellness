"use client";

import { Component, Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import type { Group } from "three";
import { DRACO_PATH } from "./scene-config";

type SlotState = "checking" | "loading" | "absent";
const availabilityCache = new Map<string, boolean>();

export function GltfAssetSlot({
  url,
  fallback,
  onLoadingChange,
  targetSize,
  rotation = [0, 0, 0],
  children,
}: {
  url: string;
  fallback: ReactNode;
  onLoadingChange?: (loading: boolean) => void;
  targetSize: number;
  rotation?: [number, number, number];
  children: (scene: Group) => ReactNode;
}) {
  const [state, setState] = useState<SlotState>(() =>
    availabilityCache.has(url) ? (availabilityCache.get(url) ? "loading" : "absent") : "checking",
  );

  useEffect(() => {
    let cancelled = false;
    if (availabilityCache.has(url)) return () => { cancelled = true; };
    fetch(url, { method: "HEAD", cache: "no-cache" })
      .then((res) => {
        const ok = res.ok && !(res.headers.get("content-type") ?? "").includes("text/html");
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
    return () => { cancelled = true; };
  }, [url, onLoadingChange]);

  const handleReady = useCallback(() => onLoadingChange?.(false), [onLoadingChange]);

  if (state !== "loading") return <>{fallback}</>;
  return (
    <GltfErrorBoundary
      key={url}
      fallback={fallback}
      onError={() => {
        availabilityCache.set(url, false);
        onLoadingChange?.(false);
      }}
    >
      <Suspense fallback={null}>
        <GltfLoader
          url={url}
          targetSize={targetSize}
          rotation={rotation}
          onReady={handleReady}
        >
          {children}
        </GltfLoader>
      </Suspense>
    </GltfErrorBoundary>
  );
}

function GltfLoader({
  url,
  targetSize,
  rotation,
  onReady,
  children,
}: {
  url: string;
  targetSize: number;
  rotation: [number, number, number];
  onReady: () => void;
  children: (scene: Group) => ReactNode;
}) {
  const { scene } = useGLTF(url, DRACO_PATH);
  const cloned = useMemo(() => scene.clone(true), [scene]);
  useMemo(() => {
    const bounds = new THREE.Box3().setFromObject(cloned);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const scale = targetSize / Math.max(size.x, size.y, size.z, 0.001);
    cloned.scale.setScalar(scale);
    cloned.position.copy(center).multiplyScalar(-scale);
    cloned.rotation.set(rotation[0], rotation[1], rotation[2]);
  }, [cloned, targetSize, rotation]);

  useEffect(() => {
    onReady();
    return () => {
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      const textures = new Set<THREE.Texture>();
      cloned.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        geometries.add(mesh.geometry);
        const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        list.forEach((material) => {
          materials.add(material);
          Object.values(material).forEach((value) => {
            if (value && typeof value === "object" && (value as THREE.Texture).isTexture) {
              textures.add(value as THREE.Texture);
            }
          });
        });
      });
      textures.forEach((texture) => texture.dispose());
      materials.forEach((material) => material.dispose());
      geometries.forEach((geometry) => geometry.dispose());
      useGLTF.clear(url);
    };
  }, [url, onReady, cloned]);

  return <>{children(cloned)}</>;
}

export function HeroModelPreloader() {
  useEffect(() => {
    useGLTF.preload("/foot.glb", DRACO_PATH);
    useGLTF.preload("/body.glb", DRACO_PATH);
  }, []);
  return null;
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