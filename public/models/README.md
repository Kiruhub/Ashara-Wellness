# 3D Model Drop-in Slots

The homepage hero loads real `.glb` models automatically from these exact paths, with a clean loading state and an anatomically informed procedural sculpture as fallback.

| File | Branch | Expected content |
| --- | --- | --- |
| `public/models/full-spa-body.glb` | `FULL_SPA` | Prone human body lying along the Z axis, feet toward `-Z`, head toward `+Z`, back facing `+Y`, centered near the origin (~3.6 units long). |
| `public/models/reflexology-foot.glb` | `REFLEXOLOGY_ONLY` | High-detail right foot and toes with the sole facing `+Y`, heel toward `-Z`, toes toward `+Z`, centered near the origin (~2.5 units long). |

Both shipped models use **Draco compression**; the decoder is served locally from `public/draco/gltf/` (no external CDN dependency). Zone positions live in `src/lib/branches.ts` and can be tuned to any replacement model.

## Attribution (required by CC BY 4.0)

> Human body 3D model by [MolForge](https://molforge.ai), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), https://molforge.github.io/human-body/

Both `full-spa-body.glb` and `reflexology-foot.glb` are **adapted** from MolForge's CC BY 4.0 human skin mesh: the full body was posed prone with a gently turned head and rescaled, and the right foot was extracted, flipped sole-up and rescaled; both use a matte warm-clay `MeshStandardMaterial` at runtime in place of the original flat material.

## Replacing a model

- Formats: binary glTF (`.glb`), embedded or base64 textures, optional Draco compression (drei `useGLTF` with the local `/draco/gltf/` decoder).
- Detection: the client sends a `HEAD` request and only mounts `useGLTF` when the file exists with a `200` response and a non-HTML content type.
- Fallback: if a model is absent, still loading, fails to parse, or fails WebGL, the procedural sculpture and static editorial poster keep working seamlessly.
- Licensing: place only models licensed for commercial web use.
