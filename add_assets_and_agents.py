import json
import math
import os
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

WORK_DIR = os.path.dirname(os.path.abspath(__file__))
BASE_BLEND = os.path.join(WORK_DIR, "gedung_cahaya.blend")
OUT_BLEND = os.path.join(WORK_DIR, "gedung_lengkap.blend")
SLOTS_JSON = os.path.join(WORK_DIR, "slots.json")

# Elevasi permukaan atas meja kerja terukur dari gedung_cahaya.blend
Z_DESK_L1 = 0.064 + 0.055  # 0.119
Z_DESK_L2 = 0.464 + 0.055  # 0.519


def get_or_create_collection(name, parent=None):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    if parent is None:
        bpy.context.scene.collection.children.link(col)
    else:
        parent.children.link(col)
    return col


def get_material(name, color, roughness=0.65, emission_color=None, emission_strength=0.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        if emission_color is not None and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission_color, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def _add_box(bm, sx, sy, sz, loc, mat_idx=0, rot_euler=(0.0, 0.0, 0.0)):
    res = bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=res["verts"])
    if any(rot_euler):
        bmesh.ops.rotate(bm, verts=res["verts"], cent=(0, 0, 0), matrix=Euler(rot_euler).to_matrix())
    bmesh.ops.translate(bm, vec=loc, verts=res["verts"])
    for v in res["verts"]:
        for f in v.link_faces:
            f.material_index = mat_idx
    return res["verts"]


def create_desk_item_meshes():
    """Fase 1: Pustaka 7 model dasar item meja (linked duplicate, dasar di Z=0)."""
    mat_silver = get_material("Mat_Item_Silver", (0.78, 0.80, 0.82), 0.35)
    mat_dark = get_material("Mat_Item_Dark", (0.16, 0.17, 0.19), 0.45)
    mat_screen = get_material("Mat_Item_Screen", (0.20, 0.24, 0.30), 0.20, (0.35, 0.42, 0.52), 0.35)
    mat_white = get_material("Mat_Item_White", (0.92, 0.92, 0.91), 0.65)
    mat_paper = get_material("Mat_Item_Paper", (0.95, 0.94, 0.90), 0.80)
    mat_folder = get_material("Mat_Item_Folder", (0.76, 0.68, 0.56), 0.75)
    mat_cup = get_material("Mat_Item_Cup", (0.88, 0.86, 0.82), 0.40)
    mat_pencil = get_material("Mat_Item_Pencil", (0.85, 0.65, 0.35), 0.60)

    meshes = {}

    # 1. Laptop (menghadap ke -Y lokal agar menghadap kursi)
    bm = bmesh.new()
    _add_box(bm, 0.042, 0.028, 0.0025, (0.0, 0.0, 0.00125), 0)
    _add_box(bm, 0.036, 0.016, 0.001, (0.0, -0.003, 0.0028), 1)
    # Layar terbuka miring ke belakang (+Y)
    _add_box(bm, 0.042, 0.0025, 0.026, (0.0, 0.015, 0.015), 0, (math.radians(-15), 0.0, 0.0))
    _add_box(bm, 0.038, 0.0015, 0.022, (0.0, 0.014, 0.015), 2, (math.radians(-15), 0.0, 0.0))
    m_lap = bpy.data.meshes.new("Base_Item_Laptop_Mesh")
    bm.to_mesh(m_lap)
    bm.free()
    for m in (mat_silver, mat_dark, mat_screen):
        m_lap.materials.append(m)
    meshes["laptop"] = m_lap

    # 2. Monitor PC
    bm = bmesh.new()
    _add_box(bm, 0.020, 0.016, 0.002, (0.0, 0.0, 0.001), 0)
    _add_box(bm, 0.005, 0.005, 0.014, (0.0, 0.004, 0.008), 0)
    _add_box(bm, 0.052, 0.004, 0.032, (0.0, 0.002, 0.027), 1)
    _add_box(bm, 0.048, 0.002, 0.028, (0.0, 0.0005, 0.027), 2)
    m_mon = bpy.data.meshes.new("Base_Item_Monitor_Mesh")
    bm.to_mesh(m_mon)
    bm.free()
    for m in (mat_silver, mat_dark, mat_screen):
        m_mon.materials.append(m)
    meshes["monitor"] = m_mon

    # 3. Keyboard
    bm = bmesh.new()
    _add_box(bm, 0.038, 0.014, 0.003, (0.0, 0.0, 0.0015), 0)
    _add_box(bm, 0.034, 0.010, 0.001, (0.0, 0.0, 0.0032), 1)
    m_kb = bpy.data.meshes.new("Base_Item_Keyboard_Mesh")
    bm.to_mesh(m_kb)
    bm.free()
    for m in (mat_white, mat_silver):
        m_kb.materials.append(m)
    meshes["keyboard"] = m_kb

    # 4. Mouse
    bm = bmesh.new()
    _add_box(bm, 0.009, 0.014, 0.0045, (0.0, 0.0, 0.00225), 0)
    m_ms = bpy.data.meshes.new("Base_Item_Mouse_Mesh")
    bm.to_mesh(m_ms)
    bm.free()
    m_ms.materials.append(mat_white)
    meshes["mouse"] = m_ms

    # 5. Tumpukan Berkas (polos tanpa tulisan)
    bm = bmesh.new()
    _add_box(bm, 0.024, 0.030, 0.004, (0.0, 0.0, 0.002), 0)
    _add_box(bm, 0.022, 0.028, 0.0035, (0.001, -0.001, 0.0058), 1, (0.0, 0.0, 0.12))
    _add_box(bm, 0.022, 0.028, 0.003, (-0.001, 0.001, 0.0090), 1, (0.0, 0.0, -0.08))
    m_doc = bpy.data.meshes.new("Base_Item_Berkas_Mesh")
    bm.to_mesh(m_doc)
    bm.free()
    for m in (mat_folder, mat_paper):
        m_doc.materials.append(m)
    meshes["berkas"] = m_doc

    # 6. Kotak ATK + Pensil
    bm = bmesh.new()
    res_c = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=12, radius1=0.006, radius2=0.0065, depth=0.013, matrix=Matrix.Translation((0, 0, 0.0065)))
    for v in res_c["verts"]:
        for f in v.link_faces:
            f.material_index = 0
    for px, py, rz in [(-0.002, 0.001, 0.15), (0.002, -0.001, -0.18), (0.0, 0.002, 0.05)]:
        _add_box(bm, 0.0018, 0.0018, 0.018, (px, py, 0.011), 1, (rz, 0.08, 0.0))
    m_atk = bpy.data.meshes.new("Base_Item_ATK_Mesh")
    bm.to_mesh(m_atk)
    bm.free()
    for m in (mat_white, mat_pencil):
        m_atk.materials.append(m)
    meshes["atk"] = m_atk

    # 7. Cangkir / Mug
    bm = bmesh.new()
    res_m = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=14, radius1=0.0055, radius2=0.0055, depth=0.011, matrix=Matrix.Translation((0, 0, 0.0055)))
    for v in res_m["verts"]:
        for f in v.link_faces:
            f.material_index = 0
    _add_box(bm, 0.003, 0.002, 0.006, (0.006, 0.0, 0.0055), 0)
    m_mug = bpy.data.meshes.new("Base_Item_Mug_Mesh")
    bm.to_mesh(m_mug)
    bm.free()
    m_mug.materials.append(mat_cup)
    meshes["mug"] = m_mug

    return meshes


def place_item(name, mesh, loc, rot_z, col):
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = (0.0, 0.0, rot_z)
    col.objects.link(obj)
    return obj


def place_desk_sample_set(desk_name, desk_loc, rot_z, meshes, col):
    """Taruh satu set contoh item di atas meja untuk preview Fase 1."""
    z_top = desk_loc[2] + 0.055
    ca, sa = math.cos(rot_z), math.sin(rot_z)

    def to_world(lx, ly):
        return (desk_loc[0] + lx * ca - ly * sa, desk_loc[1] + lx * sa + ly * ca, z_top)

    place_item(f"{desk_name}_Laptop", meshes["laptop"], to_world(-0.010, 0.005), rot_z, col)
    place_item(f"{desk_name}_Mouse", meshes["mouse"], to_world(0.022, -0.006), rot_z, col)
    place_item(f"{desk_name}_Berkas", meshes["berkas"], to_world(-0.048, 0.002), rot_z + 0.1, col)
    place_item(f"{desk_name}_ATK", meshes["atk"], to_world(0.048, 0.018), rot_z, col)
    place_item(f"{desk_name}_Mug", meshes["mug"], to_world(0.045, -0.015), rot_z, col)


def update_office_chairs_black():
    """Ubah warna kursi kerja di Lantai 1 & Lantai 2 menjadi hitam tanpa mengubah geometri."""
    mat_black = get_material("Mat_Chair_Black", (0.12, 0.12, 0.13), 0.50)
    for col_name in ("Lantai1", "Lantai2"):
        col = bpy.data.collections.get(col_name)
        if not col:
            continue
        for obj in col.objects:
            if obj.name.startswith("Chair_") and len(obj.material_slots) > 0:
                obj.material_slots[0].link = 'OBJECT'
                obj.material_slots[0].material = mat_black


def populate_all_active_desks(meshes, col):
    """Fase 2: Tempatkan item di 11 meja aktif (2 meja cadangan dibiarkan kosong)."""
    active_names = [
        "Leader", "SPV", "Riska", "Wulan", "Tiara", "Dito",
        "Kino", "Lipo", "Zenvi", "Bayu", "Upload",
    ]
    for idx, label in enumerate(active_names):
        desk = bpy.data.objects.get(f"Desk_{label}")
        if not desk:
            continue
        dx, dy, dz = desk.location
        rot_z = desk.rotation_euler.z
        z_top = dz + 0.055
        ca, sa = math.cos(rot_z), math.sin(rot_z)

        def to_world(lx, ly):
            return (dx + lx * ca - ly * sa, dy + lx * sa + ly * ca, z_top)

        use_monitor = (idx % 2 == 1)
        if use_monitor:
            place_item(f"Item_{label}_Monitor", meshes["monitor"], to_world(-0.005, 0.016), rot_z, col)
            place_item(f"Item_{label}_Keyboard", meshes["keyboard"], to_world(-0.005, -0.008), rot_z, col)
            place_item(f"Item_{label}_Mouse", meshes["mouse"], to_world(0.025, -0.008), rot_z, col)
        else:
            place_item(f"Item_{label}_Laptop", meshes["laptop"], to_world(-0.008, 0.004), rot_z, col)
            place_item(f"Item_{label}_Mouse", meshes["mouse"], to_world(0.024, -0.006), rot_z, col)

        # Pelengkap bervariasi (1-2 item)
        if idx % 3 == 0:
            place_item(f"Item_{label}_Berkas", meshes["berkas"], to_world(-0.048, 0.002), rot_z + 0.08, col)
            place_item(f"Item_{label}_Mug", meshes["mug"], to_world(0.046, -0.012), rot_z, col)
        elif idx % 3 == 1:
            place_item(f"Item_{label}_ATK", meshes["atk"], to_world(0.048, 0.016), rot_z, col)
            place_item(f"Item_{label}_Berkas", meshes["berkas"], to_world(-0.048, 0.004), rot_z - 0.06, col)
        else:
            place_item(f"Item_{label}_ATK", meshes["atk"], to_world(-0.048, 0.016), rot_z, col)
            place_item(f"Item_{label}_Mug", meshes["mug"], to_world(0.046, -0.010), rot_z, col)


def build_wall_assets(col):
    """Fase 3: Item dinding — binder/map polos di rak dinding & papan pengumuman kertas polos."""
    mat_wood = get_material("Mat_Wood_Light", (0.82, 0.70, 0.54), 0.45)
    mat_cork = get_material("Mat_Wall_Cork", (0.78, 0.69, 0.55), 0.85)
    mat_paper = get_material("Mat_Item_Paper", (0.95, 0.94, 0.90), 0.80)
    binder_mats = [
        get_material("Mat_Binder_White", (0.92, 0.92, 0.90), 0.70),
        get_material("Mat_Binder_Cream", (0.85, 0.80, 0.72), 0.70),
        get_material("Mat_Binder_Slate", (0.48, 0.52, 0.58), 0.65),
        get_material("Mat_Binder_Sage", (0.62, 0.70, 0.62), 0.70),
    ]

    # 1. Base Binder Mesh (dasar Z=0)
    bm = bmesh.new()
    _add_box(bm, 0.010, 0.022, 0.036, (0.0, 0.0, 0.018), 0)
    binder_mesh = bpy.data.meshes.new("Base_Wall_Binder_Mesh")
    bm.to_mesh(binder_mesh)
    bm.free()
    binder_mesh.materials.append(binder_mats[0])

    def add_binder(name, loc, rot_z, mat):
        obj = bpy.data.objects.new(name, binder_mesh)
        obj.location = loc
        obj.rotation_euler = (0.0, 0.0, rot_z)
        col.objects.link(obj)
        obj.material_slots[0].link = 'OBJECT'
        obj.material_slots[0].material = mat

    # Isi rak dinding kiri-belakang (X = -0.415, Y in [-0.30, -0.04]) di Lt.1 & Lt.2
    idx = 1
    for z_shelf in (0.194, 0.264, 0.594, 0.664):
        for k, y_pos in enumerate((-0.30, -0.285, -0.27, -0.18, -0.165, -0.07, -0.055)):
            add_binder(f"Binder_Left_{idx:02d}", (-0.415, y_pos, z_shelf), math.pi * 0.5, binder_mats[(idx + k) % 4])
            idx += 1

    # Isi rak dinding kanan-belakang (Y = 0.415, X in [0.05, 0.31]) di Lt.1 & Lt.2
    idx = 1
    for z_shelf in (0.194, 0.264, 0.594, 0.664):
        for k, x_pos in enumerate((0.06, 0.075, 0.09, 0.17, 0.185, 0.28, 0.295)):
            add_binder(f"Binder_Right_{idx:02d}", (x_pos, 0.415, z_shelf), 0.0, binder_mats[(idx + k) % 4])
            idx += 1

    # Isi rak lantai 1 (Shelf_L1_01 di (0.06, 0.36, 0.064))
    for k, x_pos in enumerate((0.01, 0.025, 0.04, 0.09, 0.105)):
        add_binder(f"Binder_FloorShelf_{k+1:02d}", (x_pos, 0.36, 0.064 + 0.046), 0.0, binder_mats[k % 4])

    # 2. Papan Pengumuman berbingkai kayu + kertas polos (tanpa tulisan) di Lantai 1 & 2
    boards = [
        ("NoticeBoard_L2", (0.18, 0.434, 0.506), (0.20, 0.008, 0.062), 0.0),
        ("NoticeBoard_L1", (-0.434, -0.18, 0.412), (0.008, 0.20, 0.062), 0.0),
    ]
    for b_name, loc, scale, rz in boards:
        bm = bmesh.new()
        _add_box(bm, 1.0, 1.0, 1.0, (0.0, 0.0, 0.0), 0)
        m_b = bpy.data.meshes.new(b_name + "_Mesh")
        bm.to_mesh(m_b)
        bm.free()
        m_b.materials.append(mat_cork)
        b_obj = bpy.data.objects.new(b_name, m_b)
        b_obj.location = loc
        b_obj.scale = scale
        b_obj.rotation_euler = (0.0, 0.0, rz)
        col.objects.link(b_obj)

        # Kertas-kertas polos menempel di papan
        for p_i, off in enumerate((-0.055, 0.0, 0.055)):
            bm_p = bmesh.new()
            _add_box(bm_p, 1.0, 1.0, 1.0, (0.0, 0.0, 0.0), 0)
            m_p = bpy.data.meshes.new(f"{b_name}_Paper_{p_i+1}_Mesh")
            bm_p.to_mesh(m_p)
            bm_p.free()
            m_p.materials.append(mat_paper)
            p_obj = bpy.data.objects.new(f"{b_name}_Paper_{p_i+1}", m_p)
            if scale[0] > scale[1]:  # Menempel di dinding Y
                p_obj.location = (loc[0] + off, loc[1] - 0.006, loc[2])
                p_obj.scale = (0.036, 0.002, 0.044)
            else:  # Menempel di dinding X
                p_obj.location = (loc[0] + 0.006, loc[1] + off, loc[2])
                p_obj.scale = (0.002, 0.036, 0.044)
            col.objects.link(p_obj)


def _add_sphere(bm, radius, scale_vec, loc, mat_idx=0, segs=16, rings=10):
    res = bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    bmesh.ops.scale(bm, vec=scale_vec, verts=res["verts"])
    bmesh.ops.translate(bm, vec=loc, verts=res["verts"])
    for v in res["verts"]:
        for f in v.link_faces:
            f.material_index = mat_idx
    return res["verts"]


def _add_capsule_limb(bm, p0, p1, radius, mat_idx=0):
    v0 = Vector(p0)
    v1 = Vector(p1)
    diff = v1 - v0
    length = diff.length
    if length < 1e-5:
        return
    mid = (v0 + v1) * 0.5
    rot_q = diff.normalized().to_track_quat('Z', 'Y')
    res = bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=10,
        radius1=radius, radius2=radius, depth=length,
    )
    bmesh.ops.rotate(bm, verts=res["verts"], cent=(0, 0, 0), matrix=rot_q.to_matrix())
    bmesh.ops.translate(bm, vec=mid, verts=res["verts"])
    for v in res["verts"]:
        for f in v.link_faces:
            f.material_index = mat_idx
    _add_sphere(bm, radius, (1, 1, 1), p0, mat_idx, segs=10, rings=6)
    _add_sphere(bm, radius, (1, 1, 1), p1, mat_idx, segs=10, rings=6)


def _build_part_obj(name, bm, materials, parent_obj, loc, rot_euler, col):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    for m in materials:
        mesh.materials.append(m)
    obj = bpy.data.objects.new(name, mesh)
    obj.parent = parent_obj
    obj.location = loc
    obj.rotation_euler = rot_euler
    col.objects.link(obj)
    return obj


def create_chibi_character(name, slot_obj, skin_color, shirt_color, pants_color, hair_color, style, col, add_label=True):
    """Buat figur chibi beranggota tubuh lengkap (Torso/Head, Arm_L/R, Leg_L/R) siap animasi."""
    mat_skin = get_material(f"Mat_Skin_{name}", skin_color, 0.55)
    mat_shirt = get_material(f"Mat_Shirt_{name}", shirt_color, 0.65)
    mat_pants = get_material(f"Mat_Pants_{name}", pants_color, 0.70)
    mat_hair = get_material(f"Mat_Hair_{name}", hair_color, 0.60)
    mat_eye = get_material("Mat_Chibi_Dark", (0.10, 0.10, 0.11), 0.35)
    mats = (mat_skin, mat_shirt, mat_pants, mat_hair, mat_eye)

    # Root Empty Karakter_<Nama> di-parent ke Slot_<Nama>
    root_obj = bpy.data.objects.new(name, None)
    root_obj.empty_display_type = 'PLAIN_AXES'
    root_obj.empty_display_size = 0.01
    root_obj.parent = slot_obj
    root_obj.location = (0.0, 0.0, 0.0)
    root_obj.rotation_euler = (0.0, 0.0, 0.0)
    col.objects.link(root_obj)

    # 1. Torso + Kepala + Rambut/Jilbab/Peci (pivot di pinggul Z=0)
    bm = bmesh.new()
    _add_sphere(bm, 0.024, (1.02, 0.96, 0.95), (0.0, 0.002, 0.054), 0, segs=20, rings=12)
    _add_capsule_limb(bm, (0.0, 0.0, 0.028), (0.0, 0.0, 0.036), 0.0055, 0)
    for sx in (-1, 1):
        _add_sphere(bm, 0.0022, (1.0, 0.8, 1.15), (sx * 0.0085, 0.023, 0.053), 4, segs=10, rings=6)
    _add_sphere(bm, 0.015, (1.0, 0.82, 1.15), (0.0, 0.0, 0.017), 1, segs=16, rings=10)

    if style == "short":
        _add_sphere(bm, 0.0265, (1.03, 0.99, 0.93), (0.0, -0.0025, 0.057), 3, segs=20, rings=12)
        _add_sphere(bm, 0.013, (1.30, 0.65, 0.65), (0.0, 0.013, 0.068), 3, segs=14, rings=8)
    elif style == "side_part":
        _add_sphere(bm, 0.0265, (1.04, 0.99, 0.94), (0.0, -0.0025, 0.057), 3, segs=20, rings=12)
        _add_sphere(bm, 0.014, (1.1, 0.75, 0.7), (0.006, 0.013, 0.068), 3, segs=14, rings=8)
    elif style == "bob":
        _add_sphere(bm, 0.0272, (1.06, 1.02, 1.02), (0.0, -0.003, 0.056), 3, segs=20, rings=12)
        for sx in (-1, 1):
            _add_sphere(bm, 0.011, (0.65, 0.85, 1.45), (sx * 0.020, -0.002, 0.044), 3, segs=12, rings=8)
    elif style == "hijab":
        # Model jilbab seperti contoh: tudung bulat atas + kerucut melebar ke bahu (wajah tetap terlihat)
        _add_sphere(bm, 0.0268, (1.04, 1.02, 0.98), (0.0, -0.0025, 0.056), 3, segs=20, rings=12)
        res_h = bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=20,
            radius1=0.0285, radius2=0.0225, depth=0.028,
            matrix=Matrix.Translation((0.0, -0.004, 0.040)),
        )
        for v in res_h["verts"]:
            for f in v.link_faces:
                f.material_index = 3
    elif style == "peci":
        _add_sphere(bm, 0.0262, (1.02, 0.98, 0.90), (0.0, -0.0025, 0.056), 3, segs=18, rings=10)
        res_p = bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=18,
            radius1=0.022, radius2=0.020, depth=0.014,
            matrix=Matrix.Translation((0.0, 0.001, 0.075)),
        )
        for v in res_p["verts"]:
            for f in v.link_faces:
                f.material_index = 4

    _build_part_obj(f"{name}_Torso", bm, mats, root_obj, (0.0, 0.0, 0.0), (0.0, 0.0, 0.0), col)

    # 2. Lengan Kiri & Kanan (pivot di bahu, turun sepanjang -Z lalu diputar ke depan untuk duduk)
    for side, sx in (("L", -1), ("R", 1)):
        bm_arm = bmesh.new()
        _add_capsule_limb(bm_arm, (0.0, 0.0, 0.0), (0.0, 0.0, -0.020), 0.0042, 1)
        _add_sphere(bm_arm, 0.0042, (1.0, 1.0, 1.0), (0.0, 0.0, -0.023), 0, segs=10, rings=6)
        _build_part_obj(
            f"{name}_Arm_{side}", bm_arm, mats, root_obj,
            (sx * 0.015, 0.0, 0.025), (math.radians(72), 0.0, 0.0), col,
        )

    # 3. Kaki Kiri & Kanan lengkap (pivot di pinggul, memanjang ke -Z agar bisa dianimasikan berjalan!)
    for side, sx in (("L", -1), ("R", 1)):
        bm_leg = bmesh.new()
        _add_capsule_limb(bm_leg, (0.0, 0.0, 0.0), (0.0, 0.0, -0.028), 0.0048, 2)
        _add_sphere(bm_leg, 0.0055, (0.95, 1.35, 0.75), (0.0, 0.003, -0.031), 4, segs=10, rings=6)
        # Pose duduk: kaki diangkat miring ke depan (rot_x = +55 deg di ruang lokal +Y depan)
        _build_part_obj(
            f"{name}_Leg_{side}", bm_leg, mats, root_obj,
            (sx * 0.007, 0.003, 0.004), (math.radians(55), 0.0, 0.0), col,
        )

    # Label nama melayang sebagai badge di atas kepala
    if add_label:
        label_text = name.replace("Karakter_", "")
        rot_badge = Euler((math.radians(65), 0.0, math.radians(45) - slot_obj.rotation_euler.z))

        badge_w = max(0.052, len(label_text) * 0.010 + 0.016)
        bm_bg = bmesh.new()
        _add_box(bm_bg, badge_w, 0.022, 0.003, (0.0, 0.005, 0.0), 0)
        m_bg = bpy.data.meshes.new(f"Badge_{label_text}_Mesh")
        bm_bg.to_mesh(m_bg)
        bm_bg.free()
        bg_mat = get_material("Mat_Badge_BG", (0.96, 0.96, 0.97), 0.40)
        m_bg.materials.append(bg_mat)
        bg_obj = bpy.data.objects.new(f"Badge_{label_text}", m_bg)
        bg_obj.parent = slot_obj
        bg_obj.location = (0.0, 0.0, 0.095)
        bg_obj.rotation_euler = rot_badge
        col.objects.link(bg_obj)
        bev = bg_obj.modifiers.new(name="Bevel", type='BEVEL')
        bev.width = 0.006
        bev.segments = 3
        bpy.context.view_layer.objects.active = bg_obj
        bpy.ops.object.modifier_apply(modifier="Bevel")

        curve = bpy.data.curves.new(name=f"Label_{label_text}_Curve", type='FONT')
        curve.body = label_text
        curve.size = 0.014
        curve.align_x = 'CENTER'
        curve.align_y = 'CENTER'
        curve.extrude = 0.0008
        lbl_obj = bpy.data.objects.new(f"Label_{label_text}", curve)
        lbl_obj.parent = bg_obj
        lbl_obj.location = (0.0, 0.005, 0.0022)
        lbl_obj.rotation_euler = (0.0, 0.0, 0.0)
        lbl_mat = get_material("Mat_Label_Dark", (0.12, 0.13, 0.16), 0.40)
        lbl_obj.data.materials.append(lbl_mat)
        col.objects.link(lbl_obj)

    return root_obj


def render_preview_iso(filename, res=512):
    scene = bpy.context.scene
    if scene.camera and scene.camera.data.type == 'ORTHO':
        scene.camera.data.ortho_scale = 1.85
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.filepath = os.path.join(WORK_DIR, filename)
    bpy.ops.render.render(write_still=True)


def render_closeup(target_loc, cam_loc, filename, res=512):
    scene = bpy.context.scene
    old_cam = scene.camera
    bpy.ops.object.camera_add(location=cam_loc)
    c = bpy.context.active_object
    c.name = "_Temp_Closeup_Cam"
    c.rotation_euler = (Vector(target_loc) - c.location).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = c

    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.filepath = os.path.join(WORK_DIR, filename)
    bpy.ops.render.render(write_still=True)

    scene.camera = old_cam
    bpy.data.objects.remove(c, do_unlink=True)


def populate_all_11_agents(col_karakter):
    """Fase 5 & 6: Buat 11 karakter bervariasi (termasuk jilbab & peci) + parent ke Slot_<Nama>."""
    agent_specs = [
        ("Leader", (0.95, 0.80, 0.68), (0.42, 0.62, 0.80), (0.24, 0.26, 0.32), (0.22, 0.16, 0.12), "short"),
        ("SPV", (0.92, 0.76, 0.63), (0.26, 0.36, 0.54), (0.22, 0.22, 0.24), (0.16, 0.14, 0.13), "peci"),
        ("Riska", (0.94, 0.79, 0.67), (0.52, 0.68, 0.58), (0.28, 0.30, 0.28), (0.86, 0.82, 0.75), "hijab"),
        ("Wulan", (0.96, 0.82, 0.71), (0.76, 0.52, 0.56), (0.26, 0.25, 0.28), (0.20, 0.15, 0.12), "bob"),
        ("Tiara", (0.90, 0.74, 0.61), (0.62, 0.56, 0.76), (0.25, 0.25, 0.28), (0.80, 0.82, 0.85), "hijab"),
        ("Dito", (0.88, 0.71, 0.58), (0.80, 0.66, 0.38), (0.24, 0.25, 0.27), (0.18, 0.15, 0.13), "side_part"),
        ("Kino", (0.95, 0.80, 0.68), (0.76, 0.46, 0.38), (0.24, 0.26, 0.30), (0.24, 0.18, 0.14), "short"),
        ("Lipo", (0.91, 0.75, 0.62), (0.48, 0.56, 0.40), (0.22, 0.23, 0.25), (0.16, 0.14, 0.13), "peci"),
        ("Zenvi", (0.96, 0.82, 0.70), (0.38, 0.62, 0.64), (0.25, 0.27, 0.30), (0.26, 0.19, 0.14), "bob"),
        ("Bayu", (0.89, 0.72, 0.59), (0.48, 0.54, 0.62), (0.22, 0.24, 0.28), (0.18, 0.15, 0.12), "side_part"),
        ("Upload", (0.94, 0.78, 0.66), (0.82, 0.56, 0.48), (0.26, 0.26, 0.29), (0.20, 0.16, 0.13), "short"),
    ]
    created = {}
    for label, skin, shirt, pants, hair, style in agent_specs:
        slot_obj = bpy.data.objects.get(f"Slot_{label}")
        if slot_obj:
            c_obj = create_chibi_character(
                f"Karakter_{label}", slot_obj, skin, shirt, pants, hair, style, col_karakter, add_label=True
            )
            created[f"Slot_{label}"] = c_obj.name
    return created


def main():
    bpy.ops.wm.open_mainfile(filepath=BASE_BLEND)
    col_meja = get_or_create_collection("Aset_Meja")
    col_dinding = get_or_create_collection("Aset_Dinding")
    col_karakter = get_or_create_collection("Karakter")
    meshes = create_desk_item_meshes()

    update_office_chairs_black()
    populate_all_active_desks(meshes, col_meja)
    build_wall_assets(col_dinding)
    populate_all_11_agents(col_karakter)

    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
    render_closeup((0.25, -0.14, Z_DESK_L2 + 0.02), (0.42, -0.28, Z_DESK_L2 + 0.14), "preview_hijab_sample.png", res=512)


if __name__ == "__main__":
    main()
