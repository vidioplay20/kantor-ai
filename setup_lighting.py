import math
import os
import bpy
from mathutils import Vector

WORK_DIR = os.path.dirname(os.path.abspath(__file__))
BASE_BLEND = os.path.join(WORK_DIR, "gedung_lingkungan.blend")
OUT_BLEND = os.path.join(WORK_DIR, "gedung_cahaya.blend")

# ==============================================================================
# ASUMSI VISUAL — KONFIGURASI PENCAHAYAAN & PRESET SUASANA
# ==============================================================================
LIGHTING_CONFIG = {
    "exposure_siang": -0.12,
    "exposure_sore": -0.05,
    "exposure_malam": 0.20,
    "sun_siang": {
        "energy": 2.9,
        "color": (1.0, 0.94, 0.85),
        "angle_deg": 5.5,
        "rotation_deg": (50.0, 10.0, 28.0),
    },
    "sun_sore": {
        "energy": 2.3,
        "color": (1.0, 0.68, 0.40),
        "angle_deg": 7.5,
        "rotation_deg": (72.0, 12.0, 42.0),
    },
    "sun_malam": {
        "energy": 0.25,
        "color": (0.42, 0.55, 0.92),
        "angle_deg": 10.0,
        "rotation_deg": (45.0, 10.0, 28.0),
    },
    "world_siang": {"zenith": (0.76, 0.82, 0.92), "horizon": (0.95, 0.91, 0.86), "strength": 0.55},
    "world_sore": {"zenith": (0.38, 0.42, 0.65), "horizon": (0.96, 0.62, 0.40), "strength": 0.45},
    "world_malam": {"zenith": (0.03, 0.05, 0.11), "horizon": (0.07, 0.09, 0.17), "strength": 0.22},
    "interior_siang_energy": 9.0,
    "interior_sore_energy": 11.5,
    "interior_malam_energy": 18.0,
    "interior_color": (1.0, 0.89, 0.72),
    "streetlamp_energy_malam": 2.0,
    "streetlamp_color": (1.0, 0.85, 0.58),
}


def setup_collections():
    """Buat hierarki Collection Cahaya -> Cahaya_Luar, Cahaya_Dalam."""
    root = bpy.data.collections.get("Cahaya")
    if root is None:
        root = bpy.data.collections.new("Cahaya")
        bpy.context.scene.collection.children.link(root)

    sub_cols = {}
    for sub in ("Cahaya_Luar", "Cahaya_Dalam"):
        c = bpy.data.collections.get(sub)
        if c is None:
            c = bpy.data.collections.new(sub)
            root.children.link(c)
        sub_cols[sub] = c
    return sub_cols["Cahaya_Luar"], sub_cols["Cahaya_Dalam"]


def clear_old_lights():
    """Hapus lampu lama dari scene dasar agar tidak tumpang tindih."""
    for obj in list(bpy.data.objects):
        if obj.type == 'LIGHT':
            bpy.data.objects.remove(obj, do_unlink=True)


def get_material(name, color, roughness=0.6, emission_color=None, emission_strength=0.0):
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


def setup_world_gradient(preset_key):
    """World langit prosedural gradasi lembut (tanpa HDRI eksternal)."""
    cfg = LIGHTING_CONFIG[f"world_{preset_key}"]
    world = bpy.context.scene.world
    if world is None:
        world = bpy.data.worlds.new("World_Studio_Sky")
        bpy.context.scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = cfg["strength"]

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (*cfg["horizon"], 1.0)
    ramp.color_ramp.elements[1].position = 0.65
    ramp.color_ramp.elements[1].color = (*cfg["zenith"], 1.0)

    nt.links.new(tex_coord.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def configure_eevee_shadows():
    """Aktifkan pengaturan bayangan lembut, AO, dan contact shadow di EEVEE."""
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    eevee = scene.eevee
    for attr, val in [
        ("use_shadows", True),
        ("use_raytracing", True),
        ("use_gtao", True),
        ("gtao_distance", 0.25),
        ("shadow_resolution_scale", 1.0),
    ]:
        if hasattr(eevee, attr):
            setattr(eevee, attr, val)

    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'None'
    scene.view_settings.exposure = LIGHTING_CONFIG["exposure_siang"]


def build_sun_and_streetlamps(col_luar):
    """Fase 1: Matahari utama + lampu jalan tepi trotoar (sesuai konfirmasi user)."""
    # 1. Sun Utama
    cfg = LIGHTING_CONFIG["sun_siang"]
    bpy.ops.object.light_add(type='SUN', location=(2.0, -2.0, 3.0))
    sun = bpy.context.active_object
    sun.name = "Sun_Main"
    sun.data.energy = cfg["energy"]
    sun.data.color = cfg["color"]
    sun.data.angle = math.radians(cfg["angle_deg"])
    sun.rotation_euler = tuple(math.radians(a) for a in cfg["rotation_deg"])
    if hasattr(sun.data, "use_shadow"):
        sun.data.use_shadow = True
    col_luar.objects.link(sun)
    bpy.context.scene.collection.objects.unlink(sun)

    # 2. Lampu jalan klasik hitam di tepi trotoar depan (tidak menghalangi pintu/CoffeeShop/TamanBaca)
    mat_pole = get_material("Mat_StreetLamp_Pole", (0.12, 0.12, 0.13), 0.50)
    mat_bulb = get_material("Mat_StreetLamp_Bulb", (1.0, 0.95, 0.85), 0.20, (1.0, 0.85, 0.58), 0.0)

    lamp_positions = [
        ("01", (-0.34, -0.83)),
        ("02", (0.48, -0.83)),
        ("03", (0.85, 0.04)),
    ]
    for idx, (lx, ly) in lamp_positions:
        # Tiang
        bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.008, depth=0.26, location=(lx, ly, 0.13))
        pole = bpy.context.active_object
        pole.name = f"StreetLamp_{idx}_Pole"
        pole.data.materials.append(mat_pole)
        col_luar.objects.link(pole)
        bpy.context.scene.collection.objects.unlink(pole)

        # Kepala lentera (bohlam)
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.018, depth=0.036, location=(lx, ly, 0.275))
        bulb = bpy.context.active_object
        bulb.name = f"StreetLamp_{idx}_Bulb"
        bulb.data.materials.append(mat_bulb)
        col_luar.objects.link(bulb)
        bpy.context.scene.collection.objects.unlink(bulb)

        # Topi lentera
        bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.026, radius2=0.004, depth=0.018, location=(lx, ly, 0.302))
        cap = bpy.context.active_object
        cap.name = f"StreetLamp_{idx}_Cap"
        cap.data.materials.append(mat_pole)
        col_luar.objects.link(cap)
        bpy.context.scene.collection.objects.unlink(cap)

        # Point light per lampu jalan (mati saat siang, menyala saat malam)
        bpy.ops.object.light_add(type='POINT', location=(lx, ly, 0.26))
        pt = bpy.context.active_object
        pt.name = f"StreetLamp_{idx}_Light"
        pt.data.energy = 0.0
        pt.data.color = LIGHTING_CONFIG["streetlamp_color"]
        pt.data.shadow_soft_size = 0.04
        col_luar.objects.link(pt)
        bpy.context.scene.collection.objects.unlink(pt)


def build_interior_lights(col_dalam):
    """Fase 2: Lampu area hangat lembut di Lantai 1, Lantai 2, dan kios Coffee Shop."""
    specs = [
        ("Interior_L1_Main", (-0.02, 0.02, 0.405), 0.56, LIGHTING_CONFIG["interior_siang_energy"]),
        ("Interior_L2_Main", (-0.02, 0.02, 0.835), 0.56, LIGHTING_CONFIG["interior_siang_energy"]),
        ("CoffeeShop_Warm_Light", (-0.52, -0.58, 0.155), 0.14, 0.65),
    ]
    for name, loc, size, energy in specs:
        bpy.ops.object.light_add(type='AREA', location=loc)
        l_obj = bpy.context.active_object
        l_obj.name = name
        l_obj.data.energy = energy
        l_obj.data.size = size
        l_obj.data.color = LIGHTING_CONFIG["interior_color"]
        col_dalam.objects.link(l_obj)
        bpy.context.scene.collection.objects.unlink(l_obj)


def tune_glass_reflection():
    """Atur pantulan kaca ringan pada fasad agar interior tetap terbaca jelas."""
    mat = bpy.data.materials.get("Mat_Glass")
    if mat and mat.use_nodes:
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        if bsdf:
            bsdf.inputs["Roughness"].default_value = 0.04
            if "IOR" in bsdf.inputs:
                bsdf.inputs["IOR"].default_value = 1.48
            if "Specular IOR Level" in bsdf.inputs:
                bsdf.inputs["Specular IOR Level"].default_value = 0.55
            if "Alpha" in bsdf.inputs:
                bsdf.inputs["Alpha"].default_value = 0.10


def apply_lighting_preset(preset_name):
    """Aktifkan preset suasana ('siang', 'sore', atau 'malam') tanpa mengubah geometri."""
    scene = bpy.context.scene
    setup_world_gradient(preset_name)

    sun_cfg = LIGHTING_CONFIG[f"sun_{preset_name}"]
    sun = bpy.data.objects.get("Sun_Main")
    if sun and sun.type == 'LIGHT':
        sun.data.energy = sun_cfg["energy"]
        sun.data.color = sun_cfg["color"]
        sun.data.angle = math.radians(sun_cfg["angle_deg"])
        sun.rotation_euler = tuple(math.radians(a) for a in sun_cfg["rotation_deg"])

    int_energy = LIGHTING_CONFIG[f"interior_{preset_name}_energy"]
    l1_obj = bpy.data.objects.get("Interior_L1_Main")
    if l1_obj and l1_obj.type == 'LIGHT':
        l1_obj.data.energy = int_energy * 0.65
    l2_obj = bpy.data.objects.get("Interior_L2_Main")
    if l2_obj and l2_obj.type == 'LIGHT':
        l2_obj.data.energy = int_energy * 0.85

    coffee_l = bpy.data.objects.get("CoffeeShop_Warm_Light")
    if coffee_l and coffee_l.type == 'LIGHT':
        coffee_l.data.energy = 0.65 if preset_name == "siang" else (1.2 if preset_name == "sore" else 2.2)

    # Lampu jalan menyala hanya saat malam (atau redup saat sore)
    sl_energy = 0.0 if preset_name == "siang" else (0.5 if preset_name == "sore" else LIGHTING_CONFIG["streetlamp_energy_malam"])
    for obj in bpy.data.objects:
        if obj.name.startswith("StreetLamp_") and obj.type == 'LIGHT':
            obj.data.energy = sl_energy

    mat_bulb = bpy.data.materials.get("Mat_StreetLamp_Bulb")
    if mat_bulb and mat_bulb.use_nodes:
        bsdf = mat_bulb.node_tree.nodes.get("Principled BSDF")
        if bsdf and "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = 0.0 if preset_name == "siang" else (1.5 if preset_name == "sore" else 6.0)

    scene.view_settings.view_transform = 'AgX'
    try:
        scene.view_settings.look = 'AgX - Medium High Contrast'
    except Exception:
        scene.view_settings.look = 'None'
    scene.view_settings.exposure = LIGHTING_CONFIG[f"exposure_{preset_name}"]


def update_floor1_and_desk_materials():
    """Samakan material Floor1_Surface dengan Floor2 (kayu terang) & ubah meja ke coklat tua."""
    mat_wood_l2 = bpy.data.materials.get("Mat_Wood_Light")
    floor1 = bpy.data.objects.get("Floor1_Surface")
    if floor1 and mat_wood_l2:
        if len(floor1.data.materials) > 0:
            floor1.data.materials[0] = mat_wood_l2
        else:
            floor1.data.materials.append(mat_wood_l2)

    mat_dark_wood = get_material("Mat_Desk_DarkWood", (0.12, 0.12, 0.13), 0.50)
    desk_mesh = bpy.data.meshes.get("Base_Desk_Mesh")
    if desk_mesh:
        if len(desk_mesh.materials) > 0:
            desk_mesh.materials[0] = mat_dark_wood
        else:
            desk_mesh.materials.append(mat_dark_wood)


def render_preview(filename, res=512, ortho_scale=2.8):
    scene = bpy.context.scene
    if scene.camera and scene.camera.data.type == 'ORTHO':
        scene.camera.data.ortho_scale = ortho_scale
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.filepath = os.path.join(WORK_DIR, filename)
    bpy.ops.render.render(write_still=True)


def main():
    bpy.ops.wm.open_mainfile(filepath=BASE_BLEND)
    clear_old_lights()
    col_luar, col_dalam = setup_collections()
    configure_eevee_shadows()
    build_sun_and_streetlamps(col_luar)
    build_interior_lights(col_dalam)
    tune_glass_reflection()
    update_floor1_and_desk_materials()

    # Render preview Fase 4 untuk Sore
    apply_lighting_preset("sore")
    render_preview("preview_light_sore_v2.png", res=512, ortho_scale=2.8)

    # Kembalikan default siang sebelum simpan .blend
    apply_lighting_preset("siang")
    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)


if __name__ == "__main__":
    main()
