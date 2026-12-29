# 3D Model Drop-in Slots

The homepage hero uses sculpted procedural geometry by default so it works immediately with zero external asset dependencies.

To use production `.glb` models instead, drop them at these exact paths:

| File | Branch | Expected content |
| --- | --- | --- |
| `public/models/full-spa-body.glb` | `FULL_SPA` | Prone human body lying on a massage table along the Z axis, feet toward `-Z`, back facing `+Y`, centered near the origin (~4 units long). |
| `public/models/reflexology-foot.glb` | `REFLEXOLOGY_ONLY` | High-detail foot and toes with the sole facing `+Y`, heel toward `-Z`, toes toward `+Z`, centered near the origin (~3 units long). |

## Notes

- Formats: binary glTF (`.glb`), embedded or base64 textures, optional Draco compression (drei `useGLTF` supports it).
- Detection: the client sends a `HEAD` request and only mounts `useGLTF` when the file exists with a `200` response and a non-HTML content type.
- Fallback: if a model is absent, still loading, fails to parse, or fails WebGL, the procedural sculpture and static editorial poster keep working seamlessly.
- Licensing: place only models licensed for commercial web use (GLB files are intentionally not committed to git unless added explicitly).
