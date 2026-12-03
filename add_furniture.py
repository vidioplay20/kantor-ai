import json
import math
import os
import bpy
import bmesh
from mathutils import Matrix, Vector

WORK_DIR = os.path.dirname(os.path.abspath(__file__))
BASE_BLEND = os.path.join(WORK_DIR, "gedung.blend")
OUT_BLEND = os.path.join(WORK_DIR, "gedung_kantor.blend")

# Elevasi terukur dari gedung.blend
Z_L1 = 0.064
Z_L2 = 0.464
Z_GROUND = 0.000

# ==============================================================================
# ASUMSI UKURAN FURNITURE (relatif terhadap gedung lebar 1.0, tinggi lantai 0.400)
# ==============================================================================
DESK_W = 0.14
DESK_D = 0.075
DESK_H = 0.055
CHAIR_OFFSET = 0.052  # Jarak pusat kursi dari pusat meja


def get_or_create_collection(name):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def get_material(name, color, roughness=0.6):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
    return mat


def create_base_meshes():
    """Buat satu template mesh per jenis furniture untuk linked duplicate."""
    mat_white = get_material("Mat_White_Matte", (0.92, 0.92, 0.92), 0.75)
    mat_wood = get_material("Mat_Wood_Light", (0.82, 0.70, 0.54), 0.45)
    mat_sofa = get_material("Mat_Sofa_Neutral", (0.64, 0.62, 0.59), 0.80)

    meshes = {}

    # 1. Base Desk Mesh (pusat XY di 0,0, dasar di Z=0)
    bm = bmesh.new()
    top_t = 0.008
    # Daun meja
    m_top = bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(DESK_W, DESK_D, top_t), verts=m_top["verts"])
    bmesh.ops.translate(bm, vec=(0, 0, DESK_H - top_t * 0.5), verts=m_top["verts"])
    for v in m_top["verts"]:
        for f in v.link_faces:
            f.material_index = 0
    # 4 Kaki meja
    leg_w = 0.008
    leg_h = DESK_H - top_t
    for sx in (-1, 1):
        for sy in (-1, 1):
            leg = bmesh.ops.create_cube(bm, size=1.0)
            bmesh.ops.scale(bm, vec=(leg_w, leg_w, leg_h), verts=leg["verts"])
            bmesh.ops.translate(
                bm,
                vec=(sx * (DESK_W * 0.5 - 0.012), sy * (DESK_D * 0.5 - 0.012), leg_h * 0.5),
                verts=leg["verts"],
            )
            for v in leg["verts"]:
                for f in v.link_faces:
                    f.material_index = 0

    desk_mesh = bpy.data.meshes.new("Base_Desk_Mesh")
    bm.to_mesh(desk_mesh)
    bm.free()
    desk_mesh.materials.append(mat_white)
    meshes["desk"] = desk_mesh

    # 2. Base Chair Mesh (menghadap +Y lokal, dasar di Z=0)
    bm = bmesh.new()
    cw, cd, seat_z = 0.042, 0.042, 0.032
    seat = bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(cw, cd, 0.007), verts=seat["verts"])
    bmesh.ops.translate(bm, vec=(0, 0, seat_z), verts=seat["verts"])

    back = bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(cw, 0.007, 0.034), verts=back["verts"])
    bmesh.ops.translate(bm, vec=(0, -cd * 0.5 + 0.004, seat_z + 0.017), verts=back["verts"])

    leg_c = bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(0.008, 0.008, seat_z), verts=leg_c["verts"])
    bmesh.ops.translate(bm, vec=(0, 0, seat_z * 0.5), verts=leg_c["verts"])

    base_c = bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(0.034, 0.034, 0.004), verts=base_c["verts"])
    bmesh.ops.translate(bm, vec=(0, 0, 0.002), verts=base_c["verts"])

    chair_mesh = bpy.data.meshes.new("Base_Chair_Mesh")
    bm.to_mesh(chair_mesh)
    bm.free()
    chair_mesh.materials.append(mat_white)
    meshes["chair"] = chair_mesh

    # 3. Base Sofa Mesh (menghadap +Y lokal, dasar di Z=0)
    bm = bmesh.new()
    sw, sd = 0.17, 0.072
    s_base = bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sw, sd, 0.028), verts=s_base["verts"])
    bmesh.ops.translate(bm, vec=(0, 0, 0.014), verts=s_base["verts"])

    s_back = bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sw, 0.016, 0.042), verts=s_back["verts"])
    bmesh.ops.translate(bm, vec=(0, -sd * 0.5 + 0.008, 0.035), verts=s_back["verts"])

    for sx in (-1, 1):
        arm = bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(0.016, sd, 0.036), verts=arm["verts"])
        bmesh.ops.translate(bm, vec=(sx * (sw * 0.5 - 0.008), 0, 0.024), verts=arm["verts"])

    sofa_mesh = bpy.data.meshes.new("Base_Sofa_Mesh")
    bm.to_mesh(sofa_mesh)
    bm.free()
    sofa_mesh.materials.append(mat_sofa)
    meshes["sofa"] = sofa_mesh

    # 4. Base Shelf Mesh (rak buku/arsip terbuka, dasar di Z=0)
    bm = bmesh.new()
    rw, rd, rh = 0.14, 0.038, 0.13
    for sx in (-1, 1):
        side = bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(0.007, rd, rh), verts=side["verts"])
        bmesh.ops.translate(bm, vec=(sx * (rw * 0.5 - 0.0035), 0, rh * 0.5), verts=side["verts"])
    for sz in (0.004, rh * 0.34, rh * 0.67, rh - 0.004):
        plank = bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(rw, rd, 0.007), verts=plank["verts"])
        bmesh.ops.translate(bm, vec=(0, 0, sz), verts=plank["verts"])

    shelf_mesh = bpy.data.meshes.new("Base_Shelf_Mesh")
    bm.to_mesh(shelf_mesh)
    bm.free()
    shelf_mesh.materials.append(mat_wood)
    meshes["shelf"] = shelf_mesh

    # 5. Base Outdoor Round Table Mesh (diameter 0.09, tinggi 0.055, dasar Z=0)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=16, radius1=0.045, radius2=0.045, depth=0.006, matrix=Matrix.Translation((0, 0, 0.052)))
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=12, radius1=0.005, radius2=0.005, depth=0.050, matrix=Matrix.Translation((0, 0, 0.025)))
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=16, radius1=0.025, radius2=0.025, depth=0.004, matrix=Matrix.Translation((0, 0, 0.002)))
    otable_mesh = bpy.data.meshes.new("Base_Outdoor_Table_Mesh")
    bm.to_mesh(otable_mesh)
    bm.free()
    otable_mesh.materials.append(mat_white)
    meshes["outdoor_table"] = otable_mesh

    return meshes


def place_linked(name, mesh, loc, rot_z, col):
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = (0.0, 0.0, rot_z)
    col.objects.link(obj)
    return obj


def place_workstation(label, desk_loc, rot_z, z_floor, meshes, col):
    """Taruh meja + kursi (menghadap meja). rot_z=0 berarti kursi di -Y menghadap +Y."""
    place_linked(f"Desk_{label}", meshes["desk"], (desk_loc[0], desk_loc[1], z_floor), rot_z, col)
    # Posisi kursi di belakang meja (-Y lokal diputar rot_z)
    cx = desk_loc[0] - (-CHAIR_OFFSET) * math.sin(rot_z)
    cy = desk_loc[1] + (-CHAIR_OFFSET) * math.cos(rot_z)
    place_linked(f"Chair_{label}", meshes["chair"], (cx, cy, z_floor), rot_z, col)
    return (cx, cy, z_floor, rot_z)


def build_counter_l2(col):
    """Konter melengkung sederhana di Lantai 2, di depan area tangga."""
    mat_wood = get_material("Mat_Wood_Light", (0.82, 0.70, 0.54), 0.45)
    mat_white = get_material("Mat_White_Matte", (0.92, 0.92, 0.92), 0.75)

    cx, cy = 0.02, -0.02
    r_in, r_out, h_c = 0.075, 0.115, 0.068
    a0, a1 = -math.pi * 0.75, math.pi * 0.15
    segs = 10

    mesh = bpy.data.meshes.new("Counter_L2_Mesh")
    obj = bpy.data.objects.new("Counter_L2", mesh)
    col.objects.link(obj)

    bm = bmesh.new()
    bi, bo, ti, to = [], [], [], []
    for s in range(segs + 1):
        a = a0 + (a1 - a0) * (s / segs)
        ca, sa = math.cos(a), math.sin(a)
        bi.append(bm.verts.new((cx + r_in * ca, cy + r_in * sa, Z_L2)))
        bo.append(bm.verts.new((cx + r_out * ca, cy + r_out * sa, Z_L2)))
        ti.append(bm.verts.new((cx + r_in * ca, cy + r_in * sa, Z_L2 + h_c)))
        to.append(bm.verts.new((cx + r_out * ca, cy + r_out * sa, Z_L2 + h_c)))
    for s in range(segs):
        bm.faces.new((ti[s], to[s], to[s + 1], ti[s + 1]))
        bm.faces.new((bi[s], bi[s + 1], bo[s + 1], bo[s]))
        bm.faces.new((bo[s], bo[s + 1], to[s + 1], to[s]))
        bm.faces.new((bi[s], ti[s], ti[s + 1], bi[s + 1]))
    bm.faces.new((bi[0], bo[0], to[0], ti[0]))
    bm.faces.new((bi[-1], ti[-1], to[-1], bo[-1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mat_wood)

    # Papan atas konter putih tipis
    top_obj = obj.copy()
    top_obj.data = obj.data.copy()
    top_obj.name = "Counter_L2_Top"
    top_obj.scale = (1.0, 1.0, 0.12)
    top_obj.location = (0.0, 0.0, Z_L2 * (1.0 - 0.12) + h_c)
    top_obj.data.materials[0] = mat_white
    col.objects.link(top_obj)


def build_lantai2(meshes):
    """Fase 1: Lantai 2 — 6 slot aktif, 1 slot cadangan, sofa, dan konter."""
    col = get_or_create_collection("Lantai2")
    build_counter_l2(col)
    place_linked("Sofa_L2", meshes["sofa"], (-0.30, -0.25, Z_L2), -math.pi * 0.5, col)

    stations_l2 = [
        ("Leader", (0.27, 0.25), math.pi),
        ("SPV", (0.27, 0.08), math.pi),
        ("Riska", (0.25, -0.14), math.pi * 0.5),
        ("Wulan", (0.25, -0.30), math.pi * 0.5),
        ("Tiara", (0.04, -0.28), 0.0),
        ("Dito", (-0.14, -0.28), 0.0),
        ("Cadangan_01", (0.08, 0.25), math.pi),
    ]
    slots = []
    for label, pos, rz in stations_l2:
        cx, cy, cz, rot = place_workstation(label, pos, rz, Z_L2, meshes, col)
        status = "kosong" if label.startswith("Cadangan") else "aktif"
        slots.append((f"Slot_{label}", (cx, cy, cz), rot, "Lantai2", status))
    return slots


def build_lantai1(meshes):
    """Fase 2: Lantai 1 — 5 slot aktif, 1 slot cadangan, dan rak sederhana."""
    col = get_or_create_collection("Lantai1")
    place_linked("Shelf_L1_01", meshes["shelf"], (0.06, 0.36, Z_L1), math.pi, col)

    stations_l1 = [
        ("Kino", (0.27, 0.25), math.pi),
        ("Lipo", (0.27, 0.08), math.pi),
        ("Zenvi", (0.25, -0.14), math.pi * 0.5),
        ("Bayu", (0.25, -0.30), math.pi * 0.5),
        ("Upload", (0.04, -0.24), 0.0),
        ("Cadangan_02", (-0.28, -0.14), -math.pi * 0.5),
    ]
    slots = []
    for label, pos, rz in stations_l1:
        cx, cy, cz, rot = place_workstation(label, pos, rz, Z_L1, meshes, col)
        status = "kosong" if label.startswith("Cadangan") else "aktif"
        slots.append((f"Slot_{label}", (cx, cy, cz), rot, "Lantai1", status))
    return slots


def build_coffee_shop(meshes):
    """Fase 4: Coffee shop di sudut kiri depan trotoar (tidak menghalangi pintu)."""
    col = get_or_create_collection("CoffeeShop")
    mat_white = get_material("Mat_White_Matte", (0.92, 0.92, 0.92), 0.75)
    mat_wood = get_material("Mat_Wood_Light", (0.82, 0.70, 0.54), 0.45)

    # 1. Kios / counter kecil + dinding belakang + kanopi polos
    kx, ky = -0.52, -0.58
    # Badan counter kayu
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(kx, ky, 0.040))
    k_base = bpy.context.active_object
    k_base.name = "Coffee_Kiosk_Counter"
    k_base.scale = (0.18, 0.08, 0.080)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    k_base.data.materials.append(mat_wood)
    col.objects.link(k_base)
    bpy.context.scene.collection.objects.unlink(k_base)

    # Dinding belakang kios + 2 tiang depan tipis
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(kx, ky + 0.035, 0.085))
    k_back = bpy.context.active_object
    k_back.name = "Coffee_Kiosk_Back"
    k_back.scale = (0.18, 0.015, 0.170)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    k_back.data.materials.append(mat_white)
    col.objects.link(k_back)
    bpy.context.scene.collection.objects.unlink(k_back)

    # Kanopi polos miring ringan tanpa tulisan
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(kx, ky - 0.015, 0.175))
    k_canopy = bpy.context.active_object
    k_canopy.name = "Coffee_Kiosk_Canopy"
    k_canopy.scale = (0.21, 0.14, 0.012)
    k_canopy.rotation_euler = (math.radians(8.0), 0.0, 0.0)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    k_canopy.data.materials.append(mat_white)
    col.objects.link(k_canopy)
    bpy.context.scene.collection.objects.unlink(k_canopy)

    # 2. Dua set meja luar + kursi luar + 1 payung polos
    tables = [
        ("01", (-0.44, -0.72), 0.0),
        ("02", (-0.60, -0.72), 0.0),
    ]
    slots = []
    for idx, (tx, ty), rot_z in tables:
        place_linked(f"Coffee_Table_{idx}", meshes["outdoor_table"], (tx, ty, Z_GROUND), 0.0, col)
        cx = tx - (-0.060) * math.sin(rot_z)
        cy = ty + (-0.060) * math.cos(rot_z)
        place_linked(f"Coffee_Chair_{idx}", meshes["chair"], (cx, cy, Z_GROUND), rot_z, col)
        slots.append((f"Slot_Luar_{idx}", (cx, cy, Z_GROUND), rot_z, "CoffeeShop", "kosong"))

    # Payung polos di meja 01
    ux, uy = tables[0][1]
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.004, depth=0.14, location=(ux, uy, 0.07))
    u_pole = bpy.context.active_object
    u_pole.name = "Coffee_Umbrella_Pole"
    u_pole.data.materials.append(mat_white)
    col.objects.link(u_pole)
    bpy.context.scene.collection.objects.unlink(u_pole)

    bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.085, radius2=0.005, depth=0.032, location=(ux, uy, 0.145))
    u_top = bpy.context.active_object
    u_top.name = "Coffee_Umbrella_Top"
    u_top.data.materials.append(mat_white)
    col.objects.link(u_top)
    bpy.context.scene.collection.objects.unlink(u_top)

    return slots


def build_taman_baca(meshes):
    """Fase 5: Taman baca di sudut kanan depan trotoar (rak buku, bangku, tanaman)."""
    col = get_or_create_collection("TamanBaca")
    mat_white = get_material("Mat_White_Matte", (0.92, 0.92, 0.92), 0.75)
    mat_wood = get_material("Mat_Wood_Light", (0.82, 0.70, 0.54), 0.45)
    mat_green = get_material("Mat_Plant_Green", (0.32, 0.58, 0.30), 0.80)
    mat_book = get_material("Mat_Book_Neutral", (0.72, 0.68, 0.62), 0.70)

    # 1. Rak buku terbuka + buku balok sederhana tanpa judul
    sx, sy = 0.56, 0.44
    place_linked("Taman_Bookshelf", meshes["shelf"], (sx, sy, Z_GROUND), -math.pi * 0.5, col)
    book_offsets = [(-0.035, 0.048), (-0.015, 0.048), (0.020, 0.048), (-0.025, 0.091), (0.015, 0.091)]
    for i, (by_off, bz_off) in enumerate(book_offsets):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(sx, sy + by_off, bz_off + 0.014))
        bk = bpy.context.active_object
        bk.name = f"Taman_Book_{i+1:02d}"
        bk.scale = (0.022, 0.012, 0.026)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        bk.data.materials.append(mat_book if i % 2 == 0 else mat_wood)
        col.objects.link(bk)
        bpy.context.scene.collection.objects.unlink(bk)

    # 2. Bangku taman baca (dudukan kayu + kaki putih)
    bx, by = 0.72, 0.46
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(bx, by, 0.032))
    bench_seat = bpy.context.active_object
    bench_seat.name = "Taman_Bench_Seat"
    bench_seat.scale = (0.050, 0.150, 0.008)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bench_seat.data.materials.append(mat_wood)
    col.objects.link(bench_seat)
    bpy.context.scene.collection.objects.unlink(bench_seat)

    for j, ly in enumerate((-0.055, 0.055)):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(bx, by + ly, 0.014))
        bleg = bpy.context.active_object
        bleg.name = f"Taman_Bench_Leg_{j+1}"
        bleg.scale = (0.042, 0.012, 0.028)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        bleg.data.materials.append(mat_white)
        col.objects.link(bleg)
        bpy.context.scene.collection.objects.unlink(bleg)

    # 3. Meja baca bundar + 2 kursi luar (Slot_Luar_03, Slot_Luar_04)
    tx, ty = 0.66, 0.28
    place_linked("Taman_Table_01", meshes["outdoor_table"], (tx, ty, Z_GROUND), 0.0, col)
    slots = []
    chair_specs = [
        ("03", (tx + 0.060, ty), math.pi * 0.5),
        ("04", (tx, ty - 0.060), 0.0),
    ]
    for idx, (cx, cy), rot_z in chair_specs:
        place_linked(f"Taman_Chair_{idx}", meshes["chair"], (cx, cy, Z_GROUND), rot_z, col)
        slots.append((f"Slot_Luar_{idx}", (cx, cy, Z_GROUND), rot_z, "TamanBaca", "kosong"))

    # 4. Tanaman hijau dalam pot sederhana
    plants = [("01", (0.56, 0.20), 0.038), ("02", (0.76, 0.58), 0.045)]
    for idx, (px, py), rad in plants:
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=rad * 0.65, depth=0.040, location=(px, py, 0.020))
        pot = bpy.context.active_object
        pot.name = f"Taman_Pot_{idx}"
        pot.data.materials.append(mat_white)
        col.objects.link(pot)
        bpy.context.scene.collection.objects.unlink(pot)

        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=rad, location=(px, py, 0.040 + rad * 0.75))
        leaf = bpy.context.active_object
        leaf.name = f"Taman_Plant_{idx}"
        leaf.data.materials.append(mat_green)
        col.objects.link(leaf)
        bpy.context.scene.collection.objects.unlink(leaf)

    return slots


def create_slots(slot_records):
    """Fase 3: Buat Empty bernama Slot_<Nama> di tiap kursi dalam Collection Slots."""
    col = get_or_create_collection("Slots")
    exported = []
    for name, (x, y, z), rot_z, area, status in slot_records:
        # Posisi Z sedikit di atas dudukan kursi (z_floor + 0.035)
        empty = bpy.data.objects.new(name, None)
        empty.empty_display_type = 'PLAIN_AXES'
        empty.empty_display_size = 0.03
        empty.location = (x, y, z + 0.035)
        empty.rotation_euler = (0.0, 0.0, rot_z)
        empty["status"] = status
        empty["area"] = area
        col.objects.link(empty)

        exported.append({
            "nama": name,
            "posisi": {"x": round(x, 4), "y": round(y, 4), "z": round(z + 0.035, 4)},
            "rotasi_z": round(rot_z, 4),
            "lantai_area": area,
            "status": status,
        })
    return exported


def export_slots_json(exported):
    """Ekspor daftar slot ke d:\\KANTOR\\slots.json."""
    out_path = os.path.join(WORK_DIR, "slots.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(exported, f, indent=2, ensure_ascii=False)
    return out_path


def render_preview(filename, res=512):
    scene = bpy.context.scene
    if scene.camera and scene.camera.data.type == 'ORTHO':
        scene.camera.data.ortho_scale = 2.15
    scene.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in [
        e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items
    ] else 'BLENDER_EEVEE'
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.filepath = os.path.join(WORK_DIR, filename)
    bpy.ops.render.render(write_still=True)


def main():
    bpy.ops.wm.open_mainfile(filepath=BASE_BLEND)
    meshes = create_base_meshes()
    slots = []
    slots.extend(build_lantai2(meshes))
    slots.extend(build_lantai1(meshes))
    slots.extend(build_coffee_shop(meshes))
    slots.extend(build_taman_baca(meshes))

    exported = create_slots(slots)
    export_slots_json(exported)

    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
    render_preview("preview_kantor_fase5.png", res=512)


if __name__ == "__main__":
    main()
