import math
import os
import bpy
import bmesh
from mathutils import Vector

# ==============================================================================
# PARAMETER & ASUMSI RASIO (Lebar gedung = 1.0)
# ==============================================================================
PARAMS = {
    "width": 1.0,
    "depth": 1.0,
    "height": 0.92,
    "corner_radius": 0.14,
    "wall_thickness": 0.06,
    "roof_thickness": 0.07,
    "roof_overhang": 0.03,
    "floor2_z": 0.46,
    "floor2_slab_thickness": 0.04,
    "frame_thickness": 0.015,
    "door_width": 0.22,
    "door_height": 0.34,
    "stair_radius_outer": 0.17,
    "stair_radius_inner": 0.03,
}

OUTPUT_DIR = os.path.dirname(os.path.abspath(__file__))


def clear_scene():
    """Hapus seluruh objek, mesh, material, dan collection yang ada."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_or_create_collection(name, parent=None):
    """Ambil atau buat collection baru."""
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    if parent is None:
        bpy.context.scene.collection.children.link(col)
    else:
        parent.children.link(col)
    return col


def link_to_collection(obj, col):
    """Pindahkan objek ke collection target."""
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)


def create_rounded_box(name, size_x, size_y, size_z, center, bevel_width, segments=6, col=None):
    """Buat kotak dengan semua rusuk di-bevel halus."""
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=center)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (size_x, size_y, size_z)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    bev = obj.modifiers.new(name="Bevel", type='BEVEL')
    bev.width = bevel_width
    bev.segments = segments
    bev.limit_method = 'NONE'
    bpy.ops.object.modifier_apply(modifier="Bevel")

    for poly in obj.data.polygons:
        poly.use_smooth = True

    if col is not None:
        link_to_collection(obj, col)
    return obj


def create_vertical_rounded_slab(name, min_x, max_x, min_y, max_y, min_z, max_z, radius, segments=8, col=None):
    """Buat pelat horizontal dengan sudut vertikal membulat."""
    sx = max_x - min_x
    sy = max_y - min_y
    sz = max_z - min_z
    cx = 0.5 * (min_x + max_x)
    cy = 0.5 * (min_y + max_y)
    cz = 0.5 * (min_z + max_z)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(cx, cy, cz))
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    # Bevel hanya rusuk vertikal
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    vert_edges = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > sz * 0.5]
    bmesh.ops.bevel(
        bm,
        geom=vert_edges,
        offset=radius,
        offset_type='OFFSET',
        segments=segments,
        profile=0.5,
        affect='EDGES',
    )
    bm.to_mesh(obj.data)
    bm.free()

    for poly in obj.data.polygons:
        poly.use_smooth = False

    if col is not None:
        link_to_collection(obj, col)
    return obj


def get_white_matte_material():
    """Material putih matte sederhana untuk preview dan cangkang."""
    mat_name = "Mat_White_Matte"
    if mat_name in bpy.data.materials:
        return bpy.data.materials[mat_name]
    mat = bpy.data.materials.new(name=mat_name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.92, 0.92, 0.92, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.75
    return mat


def get_glass_material():
    """Material kaca transparan dengan refraksi ringan."""
    mat_name = "Mat_Glass"
    if mat_name in bpy.data.materials:
        return bpy.data.materials[mat_name]
    mat = bpy.data.materials.new(name=mat_name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.92, 0.97, 1.0, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.05
        if "IOR" in bsdf.inputs:
            bsdf.inputs["IOR"].default_value = 1.45
        if "Transmission Weight" in bsdf.inputs:
            bsdf.inputs["Transmission Weight"].default_value = 0.9
        if "Alpha" in bsdf.inputs:
            bsdf.inputs["Alpha"].default_value = 0.12
    return mat


def get_light_wood_material():
    """Material kayu terang prosedural sederhana tanpa tekstur eksternal."""
    mat_name = "Mat_Wood_Light"
    if mat_name in bpy.data.materials:
        return bpy.data.materials[mat_name]
    mat = bpy.data.materials.new(name=mat_name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (12.0, 2.5, 12.0)

    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = 'BANDS'
    wave.bands_direction = 'Y'
    wave.inputs["Scale"].default_value = 3.5
    wave.inputs["Distortion"].default_value = 3.0
    wave.inputs["Detail"].default_value = 2.0

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.2
    ramp.color_ramp.elements[0].color = (0.76, 0.62, 0.45, 1.0)
    ramp.color_ramp.elements[1].position = 0.85
    ramp.color_ramp.elements[1].color = (0.87, 0.76, 0.60, 1.0)

    nt.links.new(tex_coord.outputs["Object"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], wave.inputs["Vector"])
    nt.links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    if bsdf:
        nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = 0.45
    return mat


def build_shell(col):
    """Fase 1a: Cangkang gedung 2 lantai dengan sudut membulat dan bukaan fasad di +X dan -Y."""
    w = PARAMS["width"]
    d = PARAMS["depth"]
    h = PARAMS["height"]
    r = PARAMS["corner_radius"]
    wt = PARAMS["wall_thickness"]
    rt = PARAMS["roof_thickness"]

    shell = create_rounded_box(
        name="Shell_Main",
        size_x=w,
        size_y=d,
        size_z=h,
        center=(0.0, 0.0, h * 0.5),
        bevel_width=r,
        segments=8,
        col=col,
    )

    # Cutter untuk membuka sisi depan (+X dan -Y) serta ruang interior
    cut_min_x = -w * 0.5 + wt
    cut_max_x = w * 0.5 + 0.2
    cut_min_y = -d * 0.5 - 0.2
    cut_max_y = d * 0.5 - wt
    cut_min_z = wt
    cut_max_z = h - rt

    cutter = create_rounded_box(
        name="_Temp_Shell_Cutter",
        size_x=cut_max_x - cut_min_x,
        size_y=cut_max_y - cut_min_y,
        size_z=cut_max_z - cut_min_z,
        center=(
            0.5 * (cut_min_x + cut_max_x),
            0.5 * (cut_min_y + cut_max_y),
            0.5 * (cut_min_z + cut_max_z),
        ),
        bevel_width=0.06,
        segments=6,
        col=col,
    )

    bool_mod = shell.modifiers.new(name="Bool_OpenFront", type='BOOLEAN')
    bool_mod.operation = 'DIFFERENCE'
    bool_mod.solver = 'EXACT'
    bool_mod.object = cutter
    bpy.context.view_layer.objects.active = shell
    bpy.ops.object.modifier_apply(modifier="Bool_OpenFront")

    bpy.data.objects.remove(cutter, do_unlink=True)

    # Tambahkan Weighted Normal agar shading permukaan rata & bevel sudut bersih
    wn = shell.modifiers.new(name="WeightedNormal", type='WEIGHTED_NORMAL')
    wn.keep_sharp = False
    bpy.ops.object.modifier_apply(modifier="WeightedNormal")

    shell.data.materials.append(get_white_matte_material())
    return shell


def build_roof(col):
    """Fase 1b: Atap pelat putih tebal dengan overhang dan sudut membulat seperti lantai."""
    w = PARAMS["width"]
    d = PARAMS["depth"]
    h = PARAMS["height"]
    rt = PARAMS["roof_thickness"]
    oh = PARAMS["roof_overhang"]
    r = PARAMS["corner_radius"]

    roof = create_vertical_rounded_slab(
        name="Roof_Overhang",
        min_x=-w * 0.5 - oh,
        max_x=w * 0.5 + oh,
        min_y=-d * 0.5 - oh,
        max_y=d * 0.5 + oh,
        min_z=h - rt,
        max_z=h + 0.003,
        radius=r + oh,
        segments=12,
        col=col,
    )

    # Bulatkan tepi atas & bawah atap secara halus
    bev = roof.modifiers.new(name="Bevel_Horizontal", type='BEVEL')
    bev.width = rt * 0.30
    bev.segments = 4
    bev.limit_method = 'ANGLE'
    bev.angle_limit = math.radians(40.0)
    bpy.context.view_layer.objects.active = roof
    bpy.ops.object.modifier_apply(modifier="Bevel_Horizontal")

    for poly in roof.data.polygons:
        poly.use_smooth = True

    wn = roof.modifiers.new(name="WeightedNormal", type='WEIGHTED_NORMAL')
    wn.keep_sharp = False
    bpy.ops.object.modifier_apply(modifier="WeightedNormal")

    roof.data.materials.append(get_white_matte_material())
    return roof


def build_floor2_slab(col):
    """Fase 1c: Pelat lantai 2 dengan tepi membulat yang terlihat dari luar."""
    w = PARAMS["width"]
    d = PARAMS["depth"]
    wt = PARAMS["wall_thickness"]
    f2_z = PARAMS["floor2_z"]
    slab_t = PARAMS["floor2_slab_thickness"]
    r = PARAMS["corner_radius"]

    # Pelat mengisi interior dari dinding belakang sampai batas fasad depan
    slab = create_vertical_rounded_slab(
        name="Floor2_Slab",
        min_x=-w * 0.5 + wt * 0.85,
        max_x=w * 0.5 - 0.012,
        min_y=-d * 0.5 + 0.012,
        max_y=d * 0.5 - wt * 0.85,
        min_z=f2_z - slab_t,
        max_z=f2_z,
        radius=max(0.02, r - 0.02),
        segments=8,
        col=col,
    )
    slab.data.materials.append(get_white_matte_material())
    return slab


def extrude_path_panel(name, points_xy, z_min, z_max, thickness, material, col):
    """Buat panel tipis melengkung dari daftar titik XY dengan ketebalan tertentu."""
    mesh = bpy.data.meshes.new(name + "_Mesh")
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)

    bm = bmesh.new()
    verts_bottom = [bm.verts.new((x, y, z_min)) for (x, y) in points_xy]
    verts_top = [bm.verts.new((x, y, z_max)) for (x, y) in points_xy]
    for i in range(len(points_xy) - 1):
        bm.faces.new((verts_bottom[i], verts_bottom[i + 1], verts_top[i + 1], verts_top[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    solid = obj.modifiers.new(name="Solidify", type='SOLIDIFY')
    solid.thickness = thickness
    solid.offset = 0.0
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="Solidify")

    obj.data.materials.append(material)
    return obj


def _facade_corner_points(y_front, x_right, r_corner, x_start, y_end, arc_steps=8):
    """Hasilkan titik-titik jalur fasad dari sisi -Y memutar ke sisi +X."""
    pts = [(x_start, y_front)]
    cx = x_right - r_corner
    cy = y_front + r_corner
    for i in range(arc_steps + 1):
        ang = -math.pi * 0.5 + (math.pi * 0.5) * (i / arc_steps)
        pts.append((cx + r_corner * math.cos(ang), cy + r_corner * math.sin(ang)))
    pts.append((x_right, y_end))
    return pts


def build_facade(col):
    """Fase 2: Fasad kaca, bingkai putih tipis, dan pintu kaca ganda di lantai 1."""
    w = PARAMS["width"]
    d = PARAMS["depth"]
    h = PARAMS["height"]
    wt = PARAMS["wall_thickness"]
    rt = PARAMS["roof_thickness"]
    r = PARAMS["corner_radius"]
    ft = PARAMS["frame_thickness"]
    dw = PARAMS["door_width"]
    dh = PARAMS["door_height"]
    f2_z = PARAMS["floor2_z"]
    slab_t = PARAMS["floor2_slab_thickness"]

    white_mat = get_white_matte_material()
    glass_mat = get_glass_material()

    # Bidang fasad sedikit masuk dari tepi luar agar rapi
    inset = 0.022
    y_front = -d * 0.5 + inset
    x_right = w * 0.5 - inset
    r_f = max(0.02, r - inset)
    x_start = -w * 0.5 + wt * 0.85
    y_end = d * 0.5 - wt * 0.85
    z_bot = wt
    z_top = h - rt

    # Pintu ganda di sisi -Y lantai 1
    door_x0 = -0.30
    door_x1 = door_x0 + dw
    door_z1 = z_bot + dh
    door_mid = 0.5 * (door_x0 + door_x1)

    # 1. Bingkai keliling fasad (bawah, atas, kiri, kanan)
    full_pts = _facade_corner_points(y_front, x_right, r_f, x_start, y_end)
    extrude_path_panel("Facade_Frame_Bottom", full_pts, z_bot, z_bot + ft, ft, white_mat, col)
    extrude_path_panel("Facade_Frame_Top", full_pts, z_top - ft, z_top, ft, white_mat, col)
    extrude_path_panel("Facade_Frame_Left", [(x_start, y_front), (x_start + ft, y_front)], z_bot, z_top, ft, white_mat, col)
    extrude_path_panel("Facade_Frame_Right", [(x_right, y_end - ft), (x_right, y_end)], z_bot, z_top, ft, white_mat, col)

    # Bingkai pintu (tiang kiri, tiang kanan hingga bawah ambang, ambang atas pintu)
    extrude_path_panel("Door_Frame_Left", [(door_x0 - ft * 0.5, y_front), (door_x0 + ft * 0.5, y_front)], z_bot + ft, door_z1 - ft, ft, white_mat, col)
    extrude_path_panel("Door_Frame_Right", [(door_x1 - ft * 0.5, y_front), (door_x1 + ft * 0.5, y_front)], z_bot + ft, door_z1 - ft, ft, white_mat, col)
    extrude_path_panel("Door_Frame_Top", [(door_x0 - ft * 0.5, y_front), (door_x1 + ft * 0.5, y_front)], door_z1 - ft, door_z1, ft, white_mat, col)

    # 2. Panel Kaca Fasad
    glass_t = 0.006
    # Kaca kiri pintu (lt 1)
    extrude_path_panel("Facade_Glass_L1_Left", [(x_start + ft, y_front), (door_x0 - ft * 0.5, y_front)], z_bot + ft, f2_z - slab_t, glass_t, glass_mat, col)
    # Kaca di atas pintu sampai pelat lantai 2
    extrude_path_panel("Facade_Glass_L1_AboveDoor", [(door_x0 - ft * 0.5, y_front), (door_x1 + ft * 0.5, y_front)], door_z1, f2_z - slab_t, glass_t, glass_mat, col)
    # Kaca kanan pintu memutar sudut sampai belakang kanan (lt 1)
    right_pts = _facade_corner_points(y_front, x_right, r_f, door_x1 + ft * 0.5, y_end - ft)
    extrude_path_panel("Facade_Glass_L1_Main", right_pts, z_bot + ft, f2_z - slab_t, glass_t, glass_mat, col)
    # Kaca lantai 2 penuh mengelilingi sudut
    l2_pts = _facade_corner_points(y_front, x_right, r_f, x_start + ft, y_end - ft)
    extrude_path_panel("Facade_Glass_L2", l2_pts, f2_z, z_top - ft, glass_t, glass_mat, col)

    # 3. Dua daun pintu kaca + bingkai tipis + gagang
    gap = 0.004
    leaves = [
        ("Door_Leaf_Left", door_x0 + ft * 0.5, door_mid - gap * 0.5, door_mid - 0.025),
        ("Door_Leaf_Right", door_mid + gap * 0.5, door_x1 - ft * 0.5, door_mid + 0.025),
    ]
    for leaf_name, lx0, lx1, hx in leaves:
        extrude_path_panel(f"{leaf_name}_Glass", [(lx0, y_front), (lx1, y_front)], z_bot + ft, door_z1 - ft, glass_t, glass_mat, col)
        # Gagang pintu tipis
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(hx, y_front - 0.01, z_bot + dh * 0.45))
        handle = bpy.context.active_object
        handle.name = f"{leaf_name}_Handle"
        handle.scale = (0.006, 0.008, 0.08)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        handle.data.materials.append(white_mat)
        link_to_collection(handle, col)


def build_floors(col):
    """Fase 3: Lapisan permukaan Lantai 1 (putih matte) dan Lantai 2 (kayu terang)."""
    w = PARAMS["width"]
    d = PARAMS["depth"]
    wt = PARAMS["wall_thickness"]
    f2_z = PARAMS["floor2_z"]
    r = PARAMS["corner_radius"]

    inset = 0.025
    floor_t = 0.004
    rad = max(0.02, r - inset)

    # Lantai 1 putih matte
    l1 = create_vertical_rounded_slab(
        name="Floor1_Surface",
        min_x=-w * 0.5 + wt * 0.95,
        max_x=w * 0.5 - inset,
        min_y=-d * 0.5 + inset,
        max_y=d * 0.5 - wt * 0.95,
        min_z=wt,
        max_z=wt + floor_t,
        radius=rad,
        segments=8,
        col=col,
    )
    l1.data.materials.append(get_white_matte_material())

    # Lantai 2 kayu terang di atas pelat Floor2_Slab
    l2 = create_vertical_rounded_slab(
        name="Floor2_Wood_Surface",
        min_x=-w * 0.5 + wt * 0.95,
        max_x=w * 0.5 - inset,
        min_y=-d * 0.5 + inset,
        max_y=d * 0.5 - wt * 0.95,
        min_z=f2_z,
        max_z=f2_z + floor_t,
        radius=rad,
        segments=8,
        col=col,
    )
    l2.data.materials.append(get_light_wood_material())
    return l1, l2


def build_staircase(col, floor2_objs):
    """Fase 4: Tangga spiral putih arsitektural, lubang tangga + trim, dan pagar pengaman."""
    wt = PARAMS["wall_thickness"]
    f2_z = PARAMS["floor2_z"]
    slab_t = PARAMS["floor2_slab_thickness"]
    r_out = PARAMS["stair_radius_outer"]
    r_in = PARAMS["stair_radius_inner"]
    w = PARAMS["width"]
    d = PARAMS["depth"]

    white_mat = get_white_matte_material()

    # Elevasi lantai 1 & lantai 2 (permukaan atas)
    floor_t = 0.004
    z1 = wt + floor_t             # 0.064
    z2 = f2_z + floor_t           # 0.464
    h_stair = z2 - z1             # 0.400

    # Perhitungan anak tangga dari rasio tinggi antar-lantai
    num_risers = 14
    num_steps = num_risers - 1    # 13 anak tangga fisik, langkah ke-14 mendarat di z2
    riser = h_stair / num_risers  # 0.02857
    tread_t = 0.012
    rail_height = 0.085

    # Posisi pusat spiral di area sudut belakang (-X, +Y) dengan jarak aman dari dinding
    margin = 0.025
    cx = -w * 0.5 + wt + r_out + margin   # -0.245
    cy = d * 0.5 - wt - r_out - margin    # +0.245

    # 1. Lubang tangga (stairwell) pada Floor2_Slab dan Floor2_Wood_Surface
    r_hole = r_out + 0.012
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=36,
        radius=r_hole,
        depth=0.20,
        location=(cx, cy, f2_z - 0.02),
    )
    hole_cutter = bpy.context.active_object
    hole_cutter.name = "_Temp_Stairwell_Cutter"

    for f_obj in floor2_objs:
        bool_mod = f_obj.modifiers.new(name="Bool_Stairwell", type='BOOLEAN')
        bool_mod.operation = 'DIFFERENCE'
        bool_mod.solver = 'EXACT'
        bool_mod.object = hole_cutter
        bpy.context.view_layer.objects.active = f_obj
        bpy.ops.object.modifier_apply(modifier="Bool_Stairwell")

    bpy.data.objects.remove(hole_cutter, do_unlink=True)

    # 1b. Trim / bingkai arsitektural putih di tepi lubang tangga lantai 2
    trim_h = slab_t + floor_t + 0.002
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=36,
        radius=r_hole + 0.008,
        depth=trim_h,
        location=(cx, cy, f2_z - slab_t * 0.5 + floor_t * 0.5),
    )
    trim = bpy.context.active_object
    trim.name = "Stairwell_Trim"
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=36,
        radius=r_hole,
        depth=trim_h + 0.02,
        location=(cx, cy, f2_z - slab_t * 0.5 + floor_t * 0.5),
    )
    trim_cut = bpy.context.active_object
    trim_cut.name = "_Temp_Trim_Cut"
    b_trim = trim.modifiers.new(name="Bool_Trim", type='BOOLEAN')
    b_trim.operation = 'DIFFERENCE'
    b_trim.solver = 'EXACT'
    b_trim.object = trim_cut
    bpy.context.view_layer.objects.active = trim
    bpy.ops.object.modifier_apply(modifier="Bool_Trim")
    bpy.data.objects.remove(trim_cut, do_unlink=True)
    trim.data.materials.append(white_mat)
    link_to_collection(trim, col)

    # 2. Tiang tengah tangga (tinggi pas selevel pagar lantai 2)
    pole_h = h_stair + rail_height
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=24,
        radius=r_in,
        depth=pole_h,
        location=(cx, cy, z1 + pole_h * 0.5),
    )
    pole = bpy.context.active_object
    pole.name = "Stair_Center_Pole"
    for p in pole.data.polygons:
        p.use_smooth = True
    pole.data.materials.append(white_mat)
    link_to_collection(pole, col)

    # 3. Anak tangga spiral (13 anak tangga rata & seragam, berputar 270 derajat)
    theta_start = -math.pi * 0.5
    total_angle = -1.5 * math.pi  # Searah jarum jam: -90 deg -> 0 deg (+X di lt 2)
    step_angle = total_angle / num_risers
    overlap = abs(step_angle) * 1.18
    rail_points = []

    for k in range(1, num_steps + 1):
        z_top = z1 + k * riser
        z_bot = z_top - tread_t
        ang_mid = theta_start + k * step_angle
        a0 = ang_mid - overlap * 0.5
        a1 = ang_mid + overlap * 0.5

        mesh = bpy.data.meshes.new(f"Stair_Step_{k:02d}_Mesh")
        step_obj = bpy.data.objects.new(f"Stair_Step_{k:02d}", mesh)
        col.objects.link(step_obj)

        bm = bmesh.new()
        arc_segs = 4
        bot_in, bot_out, top_in, top_out = [], [], [], []
        for s in range(arc_segs + 1):
            a = a0 + (a1 - a0) * (s / arc_segs)
            ca, sa = math.cos(a), math.sin(a)
            bot_in.append(bm.verts.new((cx + r_in * ca, cy + r_in * sa, z_bot)))
            bot_out.append(bm.verts.new((cx + r_out * ca, cy + r_out * sa, z_bot)))
            top_in.append(bm.verts.new((cx + r_in * ca, cy + r_in * sa, z_top)))
            top_out.append(bm.verts.new((cx + r_out * ca, cy + r_out * sa, z_top)))

        for s in range(arc_segs):
            bm.faces.new((top_in[s], top_out[s], top_out[s + 1], top_in[s + 1]))
            bm.faces.new((bot_in[s], bot_in[s + 1], bot_out[s + 1], bot_out[s]))
            bm.faces.new((bot_out[s], bot_out[s + 1], top_out[s + 1], top_out[s]))
            bm.faces.new((bot_in[s], top_in[s], top_in[s + 1], bot_in[s + 1]))
        bm.faces.new((bot_in[0], bot_out[0], top_out[0], top_in[0]))
        bm.faces.new((bot_in[-1], top_in[-1], top_out[-1], bot_out[-1]))

        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()

        bev = step_obj.modifiers.new(name="Bevel", type='BEVEL')
        bev.width = 0.002
        bev.segments = 2
        bpy.context.view_layer.objects.active = step_obj
        bpy.ops.object.modifier_apply(modifier="Bevel")
        step_obj.data.materials.append(white_mat)

        # Baluster vertikal pegangan
        r_rail = r_out - 0.008
        rx = cx + r_rail * math.cos(ang_mid)
        ry = cy + r_rail * math.sin(ang_mid)
        rail_points.append((rx, ry, z_top + rail_height))

        bpy.ops.mesh.primitive_cylinder_add(
            vertices=10,
            radius=0.003,
            depth=rail_height,
            location=(rx, ry, z_top + rail_height * 0.5),
        )
        bal = bpy.context.active_object
        bal.name = f"Stair_Baluster_{k:02d}"
        bal.data.materials.append(white_mat)
        link_to_collection(bal, col)

    # Titik akhir pegangan spiral menyambung ke lantai 2
    end_ang = theta_start + num_risers * step_angle  # 0 rad (+X)
    r_rail = r_out - 0.008
    rail_points.append((cx + r_rail * math.cos(end_ang), cy + r_rail * math.sin(end_ang), z2 + rail_height))

    # 4. Pegangan tangga spiral (curve tube)
    curve_data = bpy.data.curves.new("Stair_Handrail_Curve", type='CURVE')
    curve_data.dimensions = '3D'
    curve_data.bevel_depth = 0.0055
    curve_data.bevel_resolution = 4

    spline = curve_data.splines.new('NURBS')
    spline.points.add(len(rail_points) - 1)
    for idx, pt in enumerate(rail_points):
        spline.points[idx].co = (pt[0], pt[1], pt[2], 1.0)
    spline.use_endpoint_u = True

    rail_obj = bpy.data.objects.new("Stair_Handrail", curve_data)
    rail_obj.data.materials.append(white_mat)
    col.objects.link(rail_obj)

    # 5. Pagar pengaman (guardrail) di tepi lubang tangga lantai 2
    # Meninggalkan bukaan keluar di sekitar end_ang (0 deg .. -50 deg)
    guard_r = r_hole + 0.004
    guard_start = -math.pi * 0.30
    guard_end = -math.pi * 1.92
    guard_segs = 10
    guard_pts = []
    for g in range(guard_segs + 1):
        ga = guard_start + (guard_end - guard_start) * (g / guard_segs)
        gx = cx + guard_r * math.cos(ga)
        gy = cy + guard_r * math.sin(ga)
        guard_pts.append((gx, gy, z2 + rail_height))
        if g % 2 == 0 or g == guard_segs:
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=10,
                radius=0.0035,
                depth=rail_height,
                location=(gx, gy, z2 + rail_height * 0.5),
            )
            g_post = bpy.context.active_object
            g_post.name = f"Stairwell_GuardPost_{g:02d}"
            g_post.data.materials.append(white_mat)
            link_to_collection(g_post, col)

    g_curve = bpy.data.curves.new("Stairwell_Guardrail_Curve", type='CURVE')
    g_curve.dimensions = '3D'
    g_curve.bevel_depth = 0.0055
    g_curve.bevel_resolution = 4
    g_spline = g_curve.splines.new('NURBS')
    g_spline.points.add(len(guard_pts) - 1)
    for idx, pt in enumerate(guard_pts):
        g_spline.points[idx].co = (pt[0], pt[1], pt[2], 1.0)
    g_spline.use_endpoint_u = True
    g_obj = bpy.data.objects.new("Stairwell_Guardrail", g_curve)
    g_obj.data.materials.append(white_mat)
    col.objects.link(g_obj)

    return cx, cy, z1, z2, h_stair, num_risers, riser


def _create_shelf_unit(name_prefix, center, length, height, orientation, wood_mat, col):
    """Buat satu unit panel dinding kayu dengan rak kisi-kisi kosong."""
    back_t = 0.010
    shelf_d = 0.030
    board_t = 0.008
    cx, cy, cz = center

    def add_box(name, sx, sy, sz, loc):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
        obj = bpy.context.active_object
        obj.name = name
        obj.scale = (sx, sy, sz)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        obj.data.materials.append(wood_mat)
        link_to_collection(obj, col)
        return obj

    if orientation == 'X_WALL':  # Dinding X = -0.44, memanjang sepanjang Y, menonjol ke +X
        add_box(f"{name_prefix}_Back", back_t, length, height, (cx + back_t * 0.5, cy, cz))
        # 3 rak horizontal
        for i, fz in enumerate([-0.32, 0.0, 0.32]):
            add_box(f"{name_prefix}_H{i+1}", shelf_d, length, board_t, (cx + back_t + shelf_d * 0.5, cy, cz + fz * height))
        # 4 sekat vertikal (kiri, 2 tengah, kanan)
        for j, fy in enumerate([-0.48, -0.16, 0.16, 0.48]):
            add_box(f"{name_prefix}_V{j+1}", shelf_d, board_t, height * 0.68, (cx + back_t + shelf_d * 0.5, cy + fy * length, cz))
    else:  # Y_WALL: Dinding Y = +0.44, memanjang sepanjang X, menonjol ke -Y
        add_box(f"{name_prefix}_Back", length, back_t, height, (cx, cy - back_t * 0.5, cz))
        for i, fz in enumerate([-0.32, 0.0, 0.32]):
            add_box(f"{name_prefix}_H{i+1}", length, shelf_d, board_t, (cx, cy - back_t - shelf_d * 0.5, cz + fz * height))
        for j, fx in enumerate([-0.48, -0.16, 0.16, 0.48]):
            add_box(f"{name_prefix}_V{j+1}", board_t, shelf_d, height * 0.68, (cx + fx * length, cy - back_t - shelf_d * 0.5, cz))


def build_wall_shelf_panels(col):
    """Fase 5 (opsional): Panel rak dinding kayu bawaan di lantai 1 & 2 (tanpa produk)."""
    w = PARAMS["width"]
    d = PARAMS["depth"]
    wt = PARAMS["wall_thickness"]
    f2_z = PARAMS["floor2_z"]
    wood_mat = get_light_wood_material()

    x_wall = -w * 0.5 + wt  # -0.44
    y_wall = d * 0.5 - wt   # +0.44
    panel_len = 0.36
    panel_h = 0.22

    # Posisi digeser menjauh dari zona tangga spiral di (-0.245, +0.245)
    y_center_left = -0.18
    x_center_right = 0.18

    z_l1 = wt + 0.20
    z_l2 = f2_z + 0.20

    _create_shelf_unit("Shelf_L1_Left", (x_wall, y_center_left, z_l1), panel_len, panel_h, 'X_WALL', wood_mat, col)
    _create_shelf_unit("Shelf_L2_Left", (x_wall, y_center_left, z_l2), panel_len, panel_h, 'X_WALL', wood_mat, col)
    _create_shelf_unit("Shelf_L1_Right", (x_center_right, y_wall, z_l1), panel_len, panel_h, 'Y_WALL', wood_mat, col)
    _create_shelf_unit("Shelf_L2_Right", (x_center_right, y_wall, z_l2), panel_len, panel_h, 'Y_WALL', wood_mat, col)


def setup_studio_lighting_and_camera(cam_col):
    """Fase 6: Pencahayaan studio sederhana, lampu interior lembut, dan kamera isometrik."""
    world = bpy.data.worlds.new("Studio_World")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.86, 0.87, 0.90, 1.0)
        bg.inputs["Strength"].default_value = 0.70

    # Key light studio dari kiri-depan-atas
    bpy.ops.object.light_add(type='AREA', location=(1.8, -2.8, 2.8))
    key = bpy.context.active_object
    key.name = "Studio_Key_Light"
    key.data.energy = 120.0
    key.data.size = 2.5
    key.data.color = (1.0, 0.98, 0.95)
    key.rotation_euler = (target_rot := (Vector((0.0, 0.0, 0.45)) - key.location).to_track_quat('-Z', 'Y').to_euler())
    link_to_collection(key, cam_col)

    # Fill light studio dari kanan-depan
    bpy.ops.object.light_add(type='AREA', location=(2.8, 0.5, 1.8))
    fill = bpy.context.active_object
    fill.name = "Studio_Fill_Light"
    fill.data.energy = 60.0
    fill.data.size = 3.0
    fill.data.color = (0.94, 0.96, 1.0)
    fill.rotation_euler = (Vector((0.0, 0.0, 0.45)) - fill.location).to_track_quat('-Z', 'Y').to_euler()
    link_to_collection(fill, cam_col)

    # Rim light dari atas-belakang untuk menonjolkan tepi membulat atap
    bpy.ops.object.light_add(type='AREA', location=(-2.0, 2.0, 2.6))
    rim = bpy.context.active_object
    rim.name = "Studio_Rim_Light"
    rim.data.energy = 80.0
    rim.data.size = 2.5
    rim.rotation_euler = (Vector((0.0, 0.0, 0.45)) - rim.location).to_track_quat('-Z', 'Y').to_euler()
    link_to_collection(rim, cam_col)

    # Pencahayaan interior lembut di langit-langit Lantai 1 & Lantai 2
    for name, z_loc in [("Interior_Light_L1", 0.40), ("Interior_Light_L2", 0.83)]:
        bpy.ops.object.light_add(type='AREA', location=(-0.05, 0.05, z_loc))
        inl = bpy.context.active_object
        inl.name = name
        inl.data.energy = 6.5
        inl.data.size = 0.55
        inl.data.color = (1.0, 0.96, 0.90)
        link_to_collection(inl, cam_col)

    # Kamera ortografik sudut isometrik seperti gambar referensi
    bpy.ops.object.camera_add(location=(2.5, -2.5, 1.50))
    cam = bpy.context.active_object
    cam.name = "Camera_Isometric_Final"
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 1.78

    target = Vector((0.0, 0.0, PARAMS["height"] * 0.48))
    cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = cam
    link_to_collection(cam, cam_col)


def render_final(filename, res=1024):
    """Render akhir kualitas studio menggunakan Cycles + denoiser."""
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.cycles.transmission_bounces = 4
    scene.cycles.transparent_max_bounces = 4
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.filepath = os.path.join(OUTPUT_DIR, filename)
    bpy.ops.render.render(write_still=True)


def main():
    clear_scene()
    col_shell = get_or_create_collection("01_Shell")
    col_facade = get_or_create_collection("02_Facade")
    col_floors = get_or_create_collection("03_Floors")
    col_stairs = get_or_create_collection("04_Stairs")
    col_shelves = get_or_create_collection("05_WallShelves")
    col_studio = get_or_create_collection("06_Studio")

    build_shell(col_shell)
    build_roof(col_shell)
    floor2_slab = build_floor2_slab(col_shell)
    build_facade(col_facade)
    _, floor2_wood = build_floors(col_floors)
    build_staircase(col_stairs, [floor2_slab, floor2_wood])
    build_wall_shelf_panels(col_shelves)

    setup_studio_lighting_and_camera(col_studio)

    blend_path = os.path.join(OUTPUT_DIR, "gedung.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    render_final("gedung_final.png", res=1024)


if __name__ == "__main__":
    main()
