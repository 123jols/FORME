# Asset contract (3D engineer and garment engineer)

Source of truth: `pipeline/out/canonical.npz` from `pipeline/src/canonical.py`. **Vertex order 0..13379, joint order and rest pose are frozen.**
Metres, Y up, facing +Z, wearer's left is +X, arms down. Python: `~/.forme-blender/Scripts/python` (bpy 4.5, numpy, scipy, PIL, trimesh).

Body: `public/assets/body/mannequin.glb` (skin, 53 joints) and `body.bin` + `body.json` with morph deltas for verts and joints, measurement loops.
The 3D engineer may smooth surface detail (faceless head, no toes/nipples/navel), but must stay within about 1 cm below the neck so garments keep fitting.

Garment GLB: `public/assets/garments/<id>.glb`
- same 53 joint names, same bind pose; standard JOINTS_0/WEIGHTS_0
- `_BINDIDX` (vec4, float) and `_BINDWT` (vec4): the 4 canonical body verts each garment vertex follows. The runtime adds
  `sum(wt * bodyDelta[idx])` on the CPU when measurements change, so garments need **no** body morphs. Binding must be smooth.
- morph targets, position only: `fit_fitted`, `fit_relaxed`, `fit_oversized`, `fit_extra` (base mesh = regular), plus the names listed in `controls`
- `_WELD` (scalar): id shared by verts split at UV seams, for seamless normals
- UVs in metres/1 so fabric textures tile at real-world scale. One material per part, named `<fabric slot>` : `main`, `rib`, `lining`, `hardware`, `sole`, `accent`
- extras on the root node: `{ "hides": "<id>.hides.bin" }`, a bitset over body verts fully covered. The runtime drops body faces, and faces of lower
  layers whose bind verts are all covered, which is how clipping is prevented.
Budget: 8k to 25k verts and under 1.5 MB each after meshopt. Three loads KHR_mesh_quantization and EXT_meshopt_compression.
Fabrics: `public/assets/fabrics/<fabric>/{normal,rough,albedo}.webp`, tileable, 1k, albedo is neutral grey detail multiplied by the garment colour.
Every third-party file is recorded in `public/assets/LICENSES.json` with source URL and licence. CC0 only for meshes and textures.
