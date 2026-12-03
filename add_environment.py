import math
import os
import bpy
import bmesh
from mathutils import Vector

WORK_DIR = os.path.dirname(os.path.abspath(__file__))
BASE_BLEND = os.path.join(WORK_DIR, "gedung_kantor.blend")
OUT_BLEND = os.path.join(WORK_DIR, "gedung_lingkungan.blend")

# Elevasi terukur dari gedung_kantor.blend
Z_SIDEWALK_TOP = 0.000
KERB_H = 0.025
Z_ROAD_TOP = Z_SIDEWALK_TOP - KERB_H  # -0.025

# Batas trotoar/plaza kantor (ASUMSI: menaungi Shell, CoffeeShop, TamanBaca)
SW_MIN_X = -2.40
SW_MAX_X = 0.92
SW_MIN_Y = -0.90
SW_MAX_Y = 2.40
SW_CORNER_R = 0.20


def get_or_create_collection(name):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def get_sidewalk_material():
    """Material paving/batu bata prosedural sederhana untuk trotoar."""
    mat_name = "Mat_Sidewalk_Paving"
    if mat_name in bpy.data.materials:
        return bpy.data.materials[mat_name]
    mat = bpy.data.materials.new(name=mat_name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    brick = nt.nodes.new("ShaderNodeTexBrick")
    brick.offset = 0.5
    brick.inputs["Color1"].default_value = (0.76, 0.75, 0.73, 1.0)
    brick.inputs["Color2"].default_value = (0.69, 0.68, 0.66, 1.0)
    brick.inputs["Mortar"].default_value = (0.55, 0.54, 0.52, 1.0)
    brick.inputs["Scale"].default_value = 32.0
    brick.inputs["Mortar Size"].default_value = 0.035
    brick.inputs["Mortar Smooth"].default_value = 0.1
    brick.inputs["Bias"].default_value = 0.0
    brick.inputs["Brick Width"].default_value = 0.5
    brick.inputs["Row Height"].default_value = 0.25

    nt.links.new(tex_coord.outputs["Object"], brick.inputs["Vector"])
    if bsdf:
        nt.links.new(brick.outputs["Color"], bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = 0.85
    return mat


def get_cobble_material():
    """Material paving/cobblestone prosedural untuk jalan pedestrian."""
    mat_name = "Mat_Street_Cobble"
    if mat_name in bpy.data.materials:
        return bpy.data.materials[mat_name]
    mat = bpy.data.materials.new(name=mat_name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    brick = nt.nodes.new("ShaderNodeTexBrick")
    brick.offset = 0.5
    brick.inputs["Color1"].default_value = (0.58, 0.57, 0.55, 1.0)
    brick.inputs["Color2"].default_value = (0.50, 0.49, 0.47, 1.0)
    brick.inputs["Mortar"].default_value = (0.38, 0.37, 0.36, 1.0)
    brick.inputs["Scale"].default_value = 55.0
    brick.inputs["Mortar Size"].default_value = 0.04
    brick.inputs["Mortar Smooth"].default_value = 0.1
    brick.inputs["Brick Width"].default_value = 0.4
    brick.inputs["Row Height"].default_value = 0.25

    nt.links.new(tex_coord.outputs["Object"], brick.inputs["Vector"])
    if bsdf:
        nt.links.new(brick.outputs["Color"], bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = 0.88
    return mat


def get_simple_material(name, color, roughness=0.8):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
    return mat


def build_tanah_dan_trotoar():
    """Fase 1: Tanah dasar dan pelat trotoar/plaza bertekstur prosedural."""
    col = get_or_create_collection("Lingkungan_Tanah")

    # 1. Tanah dasar luas (di bawah elevasi jalan)
    bpy.ops.mesh.primitive_plane_add(size=10.0, location=(0.0, 0.0, Z_ROAD_TOP - 0.005))
    ground = bpy.context.active_object
    ground.name = "Ground_Base"
    ground.data.materials.append(get_simple_material("Mat_Ground_Soil", (0.58, 0.58, 0.57), 0.95))
    col.objects.link(ground)
    bpy.context.scene.collection.objects.unlink(ground)

    # 2. Pelat trotoar / plaza utama dengan sudut depan (+X, -Y) membulat
    sx = SW_MAX_X - SW_MIN_X
    sy = SW_MAX_Y - SW_MIN_Y
    cx = 0.5 * (SW_MIN_X + SW_MAX_X)
    cy = 0.5 * (SW_MIN_Y + SW_MAX_Y)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(cx, cy, Z_SIDEWALK_TOP - KERB_H * 0.5))
    plaza = bpy.context.active_object
    plaza.name = "Plaza_Sidewalk"
    plaza.scale = (sx, sy, KERB_H)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    # Bevel sudut vertikal depan (+X, -Y)
    bm = bmesh.new()
    bm.from_mesh(plaza.data)
    target_edges = [
        e for e in bm.edges
        if abs(e.verts[0].co.z - e.verts[1].co.z) > KERB_H * 0.5
        and e.verts[0].co.x > 0 and e.verts[0].co.y < 0
    ]
    bmesh.ops.bevel(
        bm,
        geom=target_edges,
        offset=SW_CORNER_R,
        offset_type='OFFSET',
        segments=10,
        profile=0.5,
        affect='EDGES',
    )
    bm.to_mesh(plaza.data)
    bm.free()

    plaza.data.materials.append(get_sidewalk_material())
    col.objects.link(plaza)
    bpy.context.scene.collection.objects.unlink(plaza)


ROAD_WIDTH = 0.60


def build_jalan_paving():
    """Fase 2 (Revisi): Jalan paving/cobblestone pedestrian dengan sudut membulat & kerb."""
    col = get_or_create_collection("Lingkungan_Jalan")
    mat_cobble = get_cobble_material()
    mat_sidewalk = get_sidewalk_material()

    y_out = SW_MIN_Y - ROAD_WIDTH   # -1.50
    x_out = SW_MAX_X + ROAD_WIDTH   # +1.52

    # 1. Permukaan jalan paving/cobblestone
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.5 * (-3.20 + x_out), 0.5 * (y_out + 3.20), Z_ROAD_TOP - 0.002))
    street = bpy.context.active_object
    street.name = "Street_Paving_Main"
    street.scale = (x_out - (-3.20), 3.20 - y_out, 0.004)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    bm = bmesh.new()
    bm.from_mesh(street.data)
    outer_edges = [
        e for e in bm.edges
        if abs(e.verts[0].co.z - e.verts[1].co.z) > 0.002
        and e.verts[0].co.x > 0 and e.verts[0].co.y < 0
    ]
    bmesh.ops.bevel(bm, geom=outer_edges, offset=0.45, offset_type='OFFSET', segments=10, profile=0.5, affect='EDGES')
    bm.to_mesh(street.data)
    bm.free()
    street.data.materials.append(mat_cobble)
    col.objects.link(street)
    bpy.context.scene.collection.objects.unlink(street)

    # 2. Trotoar & kerb seberang jalan
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.20, -0.20, Z_SIDEWALK_TOP - KERB_H * 0.5))
    opp = bpy.context.active_object
    opp.name = "Sidewalk_Opposite"
    opp.scale = (6.40, 6.40, KERB_H)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.5 * (-3.40 + x_out), 0.5 * (y_out + 3.40), Z_SIDEWALK_TOP - KERB_H * 0.5))
    cut_opp = bpy.context.active_object
    cut_opp.name = "_Temp_Opp_Cutter"
    cut_opp.scale = (x_out - (-3.40), 3.40 - y_out, KERB_H + 0.04)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bm = bmesh.new()
    bm.from_mesh(cut_opp.data)
    c_edges = [
        e for e in bm.edges
        if abs(e.verts[0].co.z - e.verts[1].co.z) > 0.01
        and e.verts[0].co.x > 0 and e.verts[0].co.y < 0
    ]
    bmesh.ops.bevel(bm, geom=c_edges, offset=0.45, offset_type='OFFSET', segments=10, profile=0.5, affect='EDGES')
    bm.to_mesh(cut_opp.data)
    bm.free()

    b_mod = opp.modifiers.new(name="Bool_RoadCut", type='BOOLEAN')
    b_mod.operation = 'DIFFERENCE'
    b_mod.solver = 'EXACT'
    b_mod.object = cut_opp
    bpy.context.view_layer.objects.active = opp
    bpy.ops.object.modifier_apply(modifier="Bool_RoadCut")
    bpy.data.objects.remove(cut_opp, do_unlink=True)

    opp.data.materials.append(mat_sidewalk)
    col.objects.link(opp)
    bpy.context.scene.collection.objects.unlink(opp)


def build_tumbuhan_hijau():
    """Tambahkan planter semak hijau di tepi kaca & pohon kecil ramah lingkungan."""
    col = get_or_create_collection("Lingkungan_Tanah")
    mat_white = get_simple_material("Mat_White_Matte", (0.92, 0.92, 0.92), 0.75)
    mat_green = get_simple_material("Mat_Plant_Green", (0.32, 0.58, 0.30), 0.80)
    mat_trunk = get_simple_material("Mat_Wood_Light", (0.82, 0.70, 0.54), 0.65)

    # 1. Planter box semak hijau di tepi fasad kaca (tidak menghalangi pintu)
    planters = [
        ("Planter_Front_01", (0.06, -0.55), 0.0),
        ("Planter_Front_02", (0.28, -0.55), 0.0),
        ("Planter_Right_01", (0.55, -0.24), math.pi * 0.5),
        ("Planter_Right_02", (0.55, -0.02), math.pi * 0.5),
    ]
    for name, (px, py), rot_z in planters:
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(px, py, 0.018))
        box = bpy.context.active_object
        box.name = f"{name}_Box"
        box.scale = (0.14, 0.048, 0.036)
        box.rotation_euler = (0.0, 0.0, rot_z)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        box.data.materials.append(mat_white)
        col.objects.link(box)
        bpy.context.scene.collection.objects.unlink(box)

        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(px, py, 0.044))
        shrub = bpy.context.active_object
        shrub.name = f"{name}_Shrub"
        shrub.scale = (0.125, 0.036, 0.030)
        shrub.rotation_euler = (0.0, 0.0, rot_z)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        bev = shrub.modifiers.new(name="Bevel", type='BEVEL')
        bev.width = 0.010
        bev.segments = 2
        bpy.context.view_layer.objects.active = shrub
        bpy.ops.object.modifier_apply(modifier="Bevel")
        shrub.data.materials.append(mat_green)
        col.objects.link(shrub)
        bpy.context.scene.collection.objects.unlink(shrub)

    # 2. Pohon kecil bulat di sudut-sudut trotoar
    trees = [
        ("Tree_Left_01", (-0.78, -0.32), 0.085),
        ("Tree_Corner_01", (0.74, -0.72), 0.080),
        ("Tree_Right_01", (0.76, -0.18), 0.085),
    ]
    for name, (tx, ty), crown_r in trees:
        bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.012, depth=0.14, location=(tx, ty, 0.07))
        trunk = bpy.context.active_object
        trunk.name = f"{name}_Trunk"
        trunk.data.materials.append(mat_trunk)
        col.objects.link(trunk)
        bpy.context.scene.collection.objects.unlink(trunk)

        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=crown_r, location=(tx, ty, 0.165))
        crown = bpy.context.active_object
        crown.name = f"{name}_Crown"
        crown.data.materials.append(mat_green)
        col.objects.link(crown)
        bpy.context.scene.collection.objects.unlink(crown)


def create_base_bg_building_mesh():
    """Buat 1 mesh dasar gedung latar sesuai contoh.jpg (cornice, atap slate, lis lantai, jendela berkusen)."""
    mat_cream = get_simple_material("Mat_Bg_Cream", (0.86, 0.82, 0.75), 0.85)
    mat_win = get_simple_material("Mat_Bg_Window_Dark", (0.14, 0.16, 0.20), 0.28)
    mat_trim = get_simple_material("Mat_Bg_Trim_White", (0.92, 0.91, 0.88), 0.78)
    mat_roof = get_simple_material("Mat_Bg_Roof_Slate", (0.44, 0.45, 0.48), 0.75)

    bm = bmesh.new()

    def add_part(sx, sy, sz, loc, mat_idx):
        p = bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=p["verts"])
        bmesh.ops.translate(bm, vec=loc, verts=p["verts"])
        for v in p["verts"]:
            for f in v.link_faces:
                f.material_index = mat_idx

    # Badan utama 1x1x1 (dasar Z=0)
    add_part(1.0, 1.0, 1.0, (0.0, 0.0, 0.5), 0)

    # Cornice / lis atap putih berundak + atap slate abu-abu di tengah (seperti contoh.jpg)
    add_part(1.06, 1.06, 0.040, (0.0, 0.0, 0.990), 2)
    add_part(1.03, 1.03, 0.022, (0.0, 0.0, 0.958), 2)
    add_part(0.96, 0.96, 0.030, (0.0, 0.0, 1.015), 3)

    # Lis pemisah lantai (belt course) tipis di antara lantai
    for bz in (0.37, 0.65):
        add_part(1.02, 1.02, 0.018, (0.0, 0.0, bz), 2)

    # Jendela 3x3 pada 4 sisi lengkap dengan bingkai, ambang bawah, dan kusen silang
    win_w, win_h, win_d = 0.15, 0.17, 0.014
    frame_pad = 0.026
    for row_z in (0.22, 0.51, 0.80):
        for col_u in (-0.28, 0.0, 0.28):
            for sx in (-1, 1):
                add_part(0.012, win_w + frame_pad, win_h + frame_pad, (sx * 0.504, col_u, row_z), 2)
                add_part(0.024, win_w + frame_pad * 1.4, 0.016, (sx * 0.509, col_u, row_z - win_h * 0.5 - 0.008), 2)
                add_part(win_d, win_w, win_h, (sx * 0.506, col_u, row_z), 1)
                # Kusen silang jendela
                add_part(0.006, 0.010, win_h, (sx * 0.514, col_u, row_z), 2)
                add_part(0.006, win_w, 0.010, (sx * 0.514, col_u, row_z + 0.01), 2)
            for sy in (-1, 1):
                add_part(win_w + frame_pad, 0.012, win_h + frame_pad, (col_u, sy * 0.504, row_z), 2)
                add_part(win_w + frame_pad * 1.4, 0.024, 0.016, (col_u, sy * 0.509, row_z - win_h * 0.5 - 0.008), 2)
                add_part(win_w, win_d, win_h, (col_u, sy * 0.506, row_z), 1)
                add_part(0.010, 0.006, win_h, (col_u, sy * 0.514, row_z), 2)
                add_part(win_w, 0.006, 0.010, (col_u, sy * 0.514, row_z + 0.01), 2)

    mesh = bpy.data.meshes.new("Base_BgBuilding_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat_cream)
    mesh.materials.append(mat_win)
    mesh.materials.append(mat_trim)
    mesh.materials.append(mat_roof)
    return mesh


def build_gedung_sekitar():
    """Fase 3: Gedung-gedung sekitar (linked duplicate, variasi skala & warna)."""
    col = get_or_create_collection("Lingkungan_Gedung")
    base_mesh = create_base_bg_building_mesh()

    mat_cream = get_simple_material("Mat_Bg_Cream", (0.86, 0.82, 0.75), 0.85)
    mat_warm = get_simple_material("Mat_Bg_WarmWhite", (0.89, 0.88, 0.85), 0.82)
    mat_stone = get_simple_material("Mat_Bg_Stone", (0.78, 0.76, 0.72), 0.85)

    specs = [
        ("Bg_Building_01", (-1.45, 0.15, Z_SIDEWALK_TOP), (0.82, 0.90, 1.05), mat_cream),
        ("Bg_Building_02", (-1.45, 1.30, Z_SIDEWALK_TOP), (0.90, 1.00, 1.28), mat_warm),
        ("Bg_Building_03", (-0.35, 1.45, Z_SIDEWALK_TOP), (0.95, 0.85, 1.15), mat_stone),
        ("Bg_Building_04", (0.50, 1.48, Z_SIDEWALK_TOP), (0.72, 0.88, 0.96), mat_cream),
        ("Bg_Building_05", (-1.55, -0.52, Z_SIDEWALK_TOP), (0.75, 0.65, 0.88), mat_warm),
    ]
    for name, loc, scale, wall_mat in specs:
        obj = bpy.data.objects.new(name, base_mesh)
        obj.location = loc
        obj.scale = scale
        col.objects.link(obj)
        obj.material_slots[0].link = 'OBJECT'
        obj.material_slots[0].material = wall_mat


def render_preview(filename, res=512, ortho_scale=2.6):
    scene = bpy.context.scene
    if scene.camera and scene.camera.data.type == 'ORTHO':
        scene.camera.data.ortho_scale = ortho_scale
    scene.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in [
        e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items
    ] else 'BLENDER_EEVEE'
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.filepath = os.path.join(WORK_DIR, filename)
    bpy.ops.render.render(write_still=True)


def render_final(filename, res=1024, ortho_scale=2.8):
    scene = bpy.context.scene
    if scene.camera and scene.camera.data.type == 'ORTHO':
        scene.camera.data.ortho_scale = ortho_scale
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.cycles.transmission_bounces = 4
    scene.cycles.transparent_max_bounces = 4
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.filepath = os.path.join(WORK_DIR, filename)
    bpy.ops.render.render(write_still=True)


def main():
    bpy.ops.wm.open_mainfile(filepath=BASE_BLEND)
    build_tanah_dan_trotoar()
    build_jalan_paving()
    build_gedung_sekitar()
    build_tumbuhan_hijau()

    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)


if __name__ == "__main__":
    main()
