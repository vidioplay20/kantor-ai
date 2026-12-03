import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { LIGHTING_PRESETS, STREETLAMP_POSITIONS } from '../config/lighting.js';
import Pedestrians from './Pedestrians.jsx';
import AgentLabels, { blenderToThree } from './AgentLabels.jsx';
import { agentMotionStore } from '../sim/agentMotionStore.js';

// ASUMSI: Angle kamera dalam koordinat Three.js (Y-up, hasil konversi glTF dari Blender Z-up)
// Tinggi Mata Pejalan = 0.054 (diturunkan dari posisi kepala karakter chibi di trotoar)
export const CAMERA_ANGLES = {
  reset: { label: 'Reset (R)', pos: [1.85, 1.35, 1.85], target: [0, 0.42, 0] },
  depan: { label: 'Depan', pos: [1.55, 0.72, 1.55], target: [0, 0.42, 0] },
  atas: { label: 'Dari Atas', pos: [0.01, 2.65, 0.01], target: [0, 0.40, 0] },
  kanan: { label: 'Samping Kanan', pos: [2.10, 0.68, 0.0], target: [0, 0.42, 0] },
  kiri: { label: 'Samping Kiri', pos: [-2.10, 0.68, 0.0], target: [0, 0.42, 0] },
  belakang: { label: 'Belakang', pos: [-1.75, 1.25, -1.75], target: [0, 0.42, 0] },
  pejalan: { label: 'Mata Pejalan', pos: [0.05, 0.054, 0.85], target: [0, 0.24, 0] },
};

function createPavingTexture(c1, c2, mortar, rows = 8, cols = 4, repeat = 18) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = mortar;
  ctx.fillRect(0, 0, size, size);

  const w = size / cols;
  const h = size / rows;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 1 ? w * 0.5 : 0;
    for (let c = -1; c <= cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? c1 : c2;
      ctx.fillRect(c * w + offset + 2, r * h + 2, w - 4, h - 4);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWoodPlankTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#d4bc98';
  ctx.fillRect(0, 0, size, size);
  const rows = 8;
  const h = size / rows;
  for (let r = 0; r < rows; r++) {
    ctx.fillStyle = r % 2 === 0 ? '#d8c09c' : '#cbb08a';
    ctx.fillRect(0, r * h + 1, size, h - 2);
    ctx.fillStyle = 'rgba(130, 98, 62, 0.22)';
    ctx.fillRect(0, r * h, size, 1.5);
    const jointX = ((r * 83) % (size - 40)) + 20;
    ctx.fillRect(jointX, r * h, 1.5, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function OfficeModel({ onSelectAgent, onHoverAgent, agents, mood }) {
  const { scene } = useGLTF('/assets/gedung_kantor.glb');
  const bulbMatRef = useRef(null);

  useEffect(() => {
    const activeLabels = new Set((agents || []).map((a) => a.slotNama.replace('Slot_', '')));
    const cobbleTex = createPavingTexture('#8e8a85', '#7c7874', '#4d4a47', 10, 6, 26);
    const sidewalkTex = createPavingTexture('#c7c2ba', '#b9b4ac', '#8f8a82', 6, 4, 16);
    const woodTex = createWoodPlankTexture();

    scene.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        if (child.material) {
          if (child.material.name === 'Mat_StreetLamp_Bulb') {
            bulbMatRef.current = child.material;
          } else if (child.material.name === 'Mat_Street_Cobble' && !child.material.map) {
            child.material.map = cobbleTex;
            child.material.bumpMap = cobbleTex;
            child.material.bumpScale = 0.008;
            child.material.needsUpdate = true;
          } else if (child.material.name === 'Mat_Sidewalk_Paving' && !child.material.map) {
            child.material.map = sidewalkTex;
            child.material.bumpMap = sidewalkTex;
            child.material.bumpScale = 0.004;
            child.material.needsUpdate = true;
          } else if (child.material.name === 'Mat_Wood_Light' && !child.material.map) {
            child.material.map = woodTex;
            child.material.roughness = 0.72;
            child.material.needsUpdate = true;
          }
        }
      }

      // Sembunyikan Desk_<Nama>, Chair_<Nama>, dan Item_<Nama>_* jika agent-nya sudah dihapus
      if (child.name) {
        if (child.name.startsWith('Desk_') || child.name.startsWith('Chair_')) {
          const lbl = child.name.replace('Desk_', '').replace('Chair_', '');
          child.visible = activeLabels.has(lbl);
        } else if (child.name.startsWith('Item_')) {
          const parts = child.name.split('_');
          if (parts.length >= 2) child.visible = activeLabels.has(parts[1]);
        }
      }

      // Sembunyikan karakter & badge statis dari .glb (digantikan oleh sistem gerak menetap)
      if (child.name && (child.name.startsWith('Karakter_') || child.name.startsWith('Badge_') || child.name.startsWith('Label_'))) {
        child.visible = false;
      }
    });
  }, [scene, agents]);

  useFrame((_, delta) => {
    if (bulbMatRef.current) {
      const targetEmissive = LIGHTING_PRESETS[mood]?.bulbEmissive ?? 0.0;
      bulbMatRef.current.emissive.set('#ffd994');
      bulbMatRef.current.emissiveIntensity = THREE.MathUtils.lerp(
        bulbMatRef.current.emissiveIntensity,
        targetEmissive,
        Math.min(1, delta * 4)
      );
    }
  });

  const findSlot = (obj) => {
    let curr = obj;
    while (curr) {
      if (curr.name && curr.name.startsWith('Slot_')) return curr;
      curr = curr.parent;
    }
    return null;
  };

  const handlePointerDown = (e) => {
    const slotNode = findSlot(e.object);
    if (slotNode) {
      e.stopPropagation();
      const pos = new THREE.Vector3();
      slotNode.getWorldPosition(pos);
      onSelectAgent?.({ slotName: slotNode.name, position: [pos.x, pos.y, pos.z] });
    }
  };

  const handlePointerMove = (e) => {
    const slotNode = findSlot(e.object);
    if (slotNode) {
      e.stopPropagation();
      onHoverAgent?.(slotNode.name);
      document.body.style.cursor = 'pointer';
    }
  };

  const handlePointerOut = () => {
    onHoverAgent?.(null);
    document.body.style.cursor = 'auto';
  };

  return (
    <primitive
      object={scene}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerOut={handlePointerOut}
    />
  );
}

function AtmosphereLights({ mood }) {
  const hemiRef = useRef();
  const ambRef = useRef();
  const sunRef = useRef();
  const l1Ref = useRef();
  const l2Ref = useRef();
  const { scene } = useThree();

  const targetBg = useMemo(() => new THREE.Color(), []);
  const targetHemiSky = useMemo(() => new THREE.Color(), []);
  const targetHemiGround = useMemo(() => new THREE.Color(), []);
  const targetAmbColor = useMemo(() => new THREE.Color(), []);
  const targetSunColor = useMemo(() => new THREE.Color(), []);
  const targetIntColor = useMemo(() => new THREE.Color(), []);
  const targetSunPos = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, delta) => {
    const cfg = LIGHTING_PRESETS[mood] || LIGHTING_PRESETS.siang;
    const t = Math.min(1, delta * 4.0);

    targetBg.set(cfg.bg);
    if (!scene.background) scene.background = targetBg.clone();
    else scene.background.lerp(targetBg, t);

    if (hemiRef.current) {
      targetHemiSky.set(cfg.hemiSky || '#EAF6FF');
      targetHemiGround.set(cfg.hemiGround || '#7C9A6A');
      hemiRef.current.color.lerp(targetHemiSky, t);
      hemiRef.current.groundColor.lerp(targetHemiGround, t);
      hemiRef.current.intensity = THREE.MathUtils.lerp(hemiRef.current.intensity, cfg.hemiIntensity ?? 0.85, t);
    }
    if (ambRef.current) {
      targetAmbColor.set(cfg.ambientColor);
      ambRef.current.color.lerp(targetAmbColor, t);
      ambRef.current.intensity = THREE.MathUtils.lerp(ambRef.current.intensity, cfg.ambientIntensity, t);
    }
    if (sunRef.current) {
      targetSunColor.set(cfg.sunColor);
      targetSunPos.set(...cfg.sunPos);
      sunRef.current.color.lerp(targetSunColor, t);
      sunRef.current.intensity = THREE.MathUtils.lerp(sunRef.current.intensity, cfg.sunIntensity, t);
      sunRef.current.position.lerp(targetSunPos, t);
    }
    for (const ref of [l1Ref, l2Ref]) {
      if (ref.current) {
        targetIntColor.set(cfg.interiorColor);
        ref.current.color.lerp(targetIntColor, t);
        ref.current.intensity = THREE.MathUtils.lerp(ref.current.intensity, cfg.interiorIntensity, t);
      }
    }
  });

  const lampIntensity = LIGHTING_PRESETS[mood]?.streetLampIntensity ?? 0.0;

  return (
    <>
      <hemisphereLight ref={hemiRef} args={['#EAF6FF', '#7C9A6A', 0.85]} />
      <ambientLight ref={ambRef} intensity={0.25} color="#fff7ed" />
      <directionalLight
        ref={sunRef}
        position={[-2.6, 4.0, 2.2]}
        intensity={1.55}
        color="#FFF4E0"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-bias={-0.0005}
      />
      <pointLight ref={l1Ref} position={[0, 0.40, 0]} intensity={0.42} color="#ffe7c2" distance={1.4} />
      <pointLight ref={l2Ref} position={[0, 0.82, 0]} intensity={0.42} color="#ffe7c2" distance={1.4} />
      {lampIntensity > 0.01 &&
        STREETLAMP_POSITIONS.map((pos, i) => (
          <pointLight key={i} position={pos} intensity={lampIntensity} color="#ffd690" distance={1.2} />
        ))}
    </>
  );
}

function AgentHighlightRing({ position }) {
  const ringRef = useRef();
  useFrame(({ clock }) => {
    if (ringRef.current) {
      const s = 1 + Math.sin(clock.getElapsedTime() * 4) * 0.08;
      ringRef.current.scale.set(s, s, 1);
    }
  });
  return (
    <mesh ref={ringRef} position={[position[0], position[1] - 0.03, position[2]]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.032, 0.044, 24]} />
      <meshBasicMaterial color="#f59e0b" side={THREE.DoubleSide} transparent opacity={0.9} />
    </mesh>
  );
}

function CameraRig({ activeAngle, angleTrigger, focusTarget, tourActive, tourSpeed, onStopTour }) {
  const controlsRef = useRef();
  const { camera } = useThree();
  const desiredPos = useRef(new THREE.Vector3(...CAMERA_ANGLES.reset.pos));
  const desiredTarget = useRef(new THREE.Vector3(...CAMERA_ANGLES.reset.target));
  const isTransitioning = useRef(false);

  useEffect(() => {
    const preset = CAMERA_ANGLES[activeAngle] || CAMERA_ANGLES.reset;
    desiredPos.current.set(...preset.pos);
    desiredTarget.current.set(...preset.target);
    isTransitioning.current = true;
  }, [activeAngle, angleTrigger]);

  useEffect(() => {
    if (!focusTarget?.position) return;
    const [x, y, z] = focusTarget.position;
    desiredTarget.current.set(x, y + 0.04, z);
    desiredPos.current.set(x + 0.45, y + 0.25, z + 0.45);
    isTransitioning.current = true;
  }, [focusTarget]);

  useFrame((_, delta) => {
    if (!controlsRef.current) return;
    if (isTransitioning.current) {
      const alpha = Math.min(1, delta * 5.0);
      camera.position.lerp(desiredPos.current, alpha);
      controlsRef.current.target.lerp(desiredTarget.current, alpha);
      controlsRef.current.update();
      if (camera.position.distanceTo(desiredPos.current) < 0.01) {
        isTransitioning.current = false;
      }
    } else if (tourActive) {
      // Tur 360 mengelilingi target
      const target = controlsRef.current.target;
      const offset = camera.position.clone().sub(target);
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), delta * tourSpeed);
      camera.position.copy(target).add(offset);
      controlsRef.current.update();
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={0.35}
      maxDistance={4.8}
      maxPolarAngle={Math.PI * 0.495}
      onStart={() => {
        isTransitioning.current = false;
        if (tourActive) onStopTour();
      }}
    />
  );
}

function MotionUpdater() {
  useFrame((_, rawDelta) => {
    agentMotionStore.stepAll(rawDelta);
  });
  return null;
}

export default function Scene3D({
  activeAngle,
  angleTrigger,
  tourActive,
  tourSpeed,
  onStopTour,
  mood = 'siang',
  pedestriansOn = true,
  highlightOn = true,
  selectedAgent,
  onSelectAgent,
  agents = [],
  teams = [],
  teamFilter = 'all',
  slots = [],
  hoveredSlot,
  onHoverAgent,
  pinnedSlot,
  onTogglePin,
  focusTarget,
  quality = 'sedang',
  hideLabels = false,
}) {
  const dpr = quality === 'rendah' ? 1 : quality === 'tinggi' ? [1, 2] : [1, 1.5];
  const selectedSlotObj = selectedAgent?.slotName
    ? slots.find((s) => s.nama === selectedAgent.slotName)
    : null;
  const highlightPos = selectedAgent?.position || (selectedSlotObj ? blenderToThree(selectedSlotObj.posisi) : null);

  // Sinkronkan agent ke store menetap (tanpa mereset posisi yang sudah berjalan)
  useEffect(() => {
    agentMotionStore.syncAgents(agents, slots);
  }, [agents, slots]);

  // Pemilihan tempat santai hanya menambah tujuan ke antrean (tidak memindahkan posisi)
  useEffect(() => {
    let tick = 0;
    const timer = setInterval(() => {
      tick += 1;
      agentMotionStore.triggerIdleRotation(tick);
    }, 10000);
    return () => clearInterval(timer);
  }, []);

  return (
    <Canvas
      shadows={quality !== 'rendah'}
      dpr={dpr}
      gl={{ preserveDrawingBuffer: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
      camera={{ position: CAMERA_ANGLES.reset.pos, fov: 40, near: 0.05, far: 30 }}
      style={{ width: '100vw', height: '100vh' }}
      onPointerMissed={() => onSelectAgent?.(null)}
    >
      <AtmosphereLights mood={mood} />
      <MotionUpdater />

      <React.Suspense fallback={null}>
        <OfficeModel
          onSelectAgent={onSelectAgent}
          onHoverAgent={onHoverAgent}
          agents={agents}
          mood={mood}
        />
      </React.Suspense>

      {!hideLabels && (
        <AgentLabels
          agents={agents}
          teams={teams}
          teamFilter={teamFilter}
          hoveredSlot={hoveredSlot}
          pinnedSlot={pinnedSlot}
          onTogglePin={onTogglePin}
        />
      )}

      {pedestriansOn && <Pedestrians />}
      {highlightOn && highlightPos && <AgentHighlightRing position={highlightPos} />}

      <CameraRig
        activeAngle={activeAngle}
        angleTrigger={angleTrigger}
        focusTarget={focusTarget}
        tourActive={tourActive}
        tourSpeed={tourSpeed}
        onStopTour={onStopTour}
      />
    </Canvas>
  );
}
