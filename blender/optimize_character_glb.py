# 角色 GLB 遊戲輕量版：減面＋依材質合併零件，降低每幀繪製呼叫。
# 原始 GLB 不修改；輸出另存為 *-lite.glb。
#
# 用法（Blender 4.5）：
#   blender --background --factory-startup --python blender/optimize_character_glb.py -- <輸入.glb> <輸出.glb>
#
# 規則：
# - 三角形超過 HEAVY_TRIS 的零件以 Decimate（collapse）減到約 TARGET_TRIS，最少保留 MIN_RATIO。
# - 所有蒙皮零件依「單一材質」合併成一個物件；程式以名稱存取的零件保持獨立與原名：
#   消防靴｜短圓一體-L/R（腳底貼地與包圍盒）、含「紅色識別袖環」的袖環（隊員隱藏用）。
# - 骨架、骨骼名稱、四段動畫、材質與比例不變。
import bpy
import sys

HEAVY_TRIS = 12000
TARGET_TRIS = 9000
MIN_RATIO = 0.02
KEEP_SEPARATE = ('消防靴｜短圓一體-', '紅色識別袖環')

argv = sys.argv[sys.argv.index('--') + 1:]
src, dst = argv[0], argv[1]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)


def tris(ob):
    ob.data.calc_loop_triangles()
    return len(ob.data.loop_triangles)


meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
before = sum(tris(o) for o in meshes)

# 1. 減面：Decimate 放在修改器堆疊最前面再套用，骨架修改器保留。
for ob in meshes:
    n = tris(ob)
    if n <= HEAVY_TRIS:
        continue
    ratio = max(MIN_RATIO, TARGET_TRIS / n)
    bpy.context.view_layer.objects.active = ob
    mod = ob.modifiers.new('lite_decimate', 'DECIMATE')
    mod.decimate_type = 'COLLAPSE'
    mod.ratio = ratio
    mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=0)
    bpy.ops.object.modifier_apply(modifier=mod.name)
    print(f'decimate {ob.name}: {n} -> {tris(ob)}')


# 2. 依材質合併（同一父物件、同一骨架修改器、單一材質）。
def armature_of(ob):
    for m in ob.modifiers:
        if m.type == 'ARMATURE':
            return m.object
    return None


groups = {}
for ob in meshes:
    if any(k in ob.name for k in KEEP_SEPARATE):
        continue
    mats = [s.material for s in ob.material_slots]
    if len(mats) != 1 or ob.data.shape_keys:
        continue
    key = (ob.parent, ob.parent_type, ob.parent_bone, armature_of(ob), mats[0])
    groups.setdefault(key, []).append(ob)

merged = 0
for key, obs in groups.items():
    if len(obs) < 2:
        continue
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    active = max(obs, key=lambda o: len(o.data.vertices))
    bpy.context.view_layer.objects.active = active
    bpy.ops.object.join()
    active.name = f'lite｜{key[4].name}'
    merged += len(obs) - 1

meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
after = sum(tris(o) for o in meshes)
print(f'LITE RESULT tris {before} -> {after}, mesh objects -> {len(meshes)} (joined {merged})')

bpy.ops.export_scene.gltf(
    filepath=dst,
    export_format='GLB',
    export_animations=True,
    export_skins=True,
    export_yup=True,
    export_apply=False,
)
