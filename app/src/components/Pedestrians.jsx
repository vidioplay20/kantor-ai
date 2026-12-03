import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

// ASUMSI: 10 pejalan kaki + 1 Barista Coffee Shop + siklus mampir duduk di Coffee Shop & Taman Baca
const PEDESTRIAN_SPECS = [
  { id: 1, lane: 'front', offset: 0.00, speed: 0.14, dir: 1, z: 1.08, shirt: '#e07a5f', head: 'short' },
  { id: 2, lane: 'front', offset: 0.25, speed: 0.13, dir: -1, z: 1.24, shirt: '#3d405b', head: 'hijab' },
  { id: 3, lane: 'front', offset: 0.52, speed: 0.15, dir: 1, z: 1.05, shirt: '#81b29a', head: 'peci' },
  { id: 4, lane: 'front', offset: 0.78, speed: 0.12, dir: -1, z: 1.30, shirt: '#f2cc8f', head: 'bob' },
  { id: 5, lane: 'right', offset: 0.10, speed: 0.14, dir: 1, x: 1.08, shirt: '#577590', head: 'short' },
  { id: 6, lane: 'right', offset: 0.42, speed: 0.13, dir: -1, x: 1.26, shirt: '#90be6d', head: 'hijab' },
  { id: 7, lane: 'right', offset: 0.70, speed: 0.15, dir: 1, x: 1.12, shirt: '#f9844a', head: 'peci' },
  { id: 8, lane: 'right', offset: 0.90, speed: 0.12, dir: -1, x: 1.32, shirt: '#9b5de5', head: 'bob' },
  { id: 9, lane: 'front', offset: 0.38, speed: 0.11, dir: 1, z: 0.76, shirt: '#43aa8b', head: 'short', stopSpot: [-0.44, 0.035, 0.78], stopRot: Math.PI }, // mampir Coffee Shop
  { id: 10, lane: 'right', offset: 0.65, speed: 0.11, dir: -1, x: 0.84, shirt: '#f4a261', head: 'hijab', stopSpot: [0.72, 0.035, -0.28], stopRot: -Math.PI * 0.5 }, // mampir Taman Baca
];

function Barista({ sharedGeo }) {
  return (
    <group position={[-0.52, 0.032, 0.53]} rotation={[0, 0, 0]} name="Barista_CoffeeShop">
      <mesh geometry={sharedGeo.head} position={[0, 0.054, 0]} castShadow>
        <meshStandardMaterial color="#f2cbb0" roughness={0.55} />
      </mesh>
      <mesh geometry={sharedGeo.hair} position={[0, 0.057, -0.002]} castShadow>
        <meshStandardMaterial color="#2f2723" roughness={0.6} />
      </mesh>
      <mesh geometry={sharedGeo.peci} position={[0, 0.074, 0]} castShadow>
        <meshStandardMaterial color="#78350f" roughness={0.55} />
      </mesh>
      <mesh geometry={sharedGeo.torso} position={[0, 0.018, 0]} castShadow>
        <meshStandardMaterial color="#6f4e37" roughness={0.65} />
      </mesh>
      <mesh geometry={sharedGeo.limb} position={[-0.015, 0.015, 0]} castShadow>
        <meshStandardMaterial color="#f5ebe0" roughness={0.65} />
      </mesh>
      <mesh geometry={sharedGeo.limb} position={[0.015, 0.015, 0]} castShadow>
        <meshStandardMaterial color="#f5ebe0" roughness={0.65} />
      </mesh>
      <mesh geometry={sharedGeo.limb} position={[-0.007, -0.012, 0]} castShadow>
        <meshStandardMaterial color="#1f2937" roughness={0.7} />
      </mesh>
      <mesh geometry={sharedGeo.limb} position={[0.007, -0.012, 0]} castShadow>
        <meshStandardMaterial color="#1f2937" roughness={0.7} />
      </mesh>
    </group>
  );
}

function Walker({ spec, sharedGeo }) {
  const groupRef = useRef();
  const legL = useRef();
  const legR = useRef();
  const armL = useRef();
  const armR = useRef();

  const yBase = spec.z && spec.z > 0.90 ? -0.025 : 0.0; // Jalan paving di Y=-0.025, trotoar di Y=0.0
  const yWalk = spec.lane === 'right' && spec.x > 0.92 ? -0.025 : yBase;

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    const t = clock.getElapsedTime();
    const u = ((t * spec.speed * 0.25 + spec.offset) % 1 + 1) % 1;

    // Jika pejalan kaki punya spot mampir (Coffee Shop / Taman Baca), duduk saat u in [0.42, 0.78]
    const isSitting = Boolean(spec.stopSpot && u >= 0.42 && u <= 0.78);
    if (isSitting) {
      groupRef.current.position.set(spec.stopSpot[0], spec.stopSpot[1], spec.stopSpot[2]);
      groupRef.current.rotation.y = spec.stopRot || 0;
      if (legL.current && legR.current) {
        legL.current.rotation.x = Math.PI * 0.4;
        legR.current.rotation.x = Math.PI * 0.4;
      }
      if (armL.current && armR.current) {
        armL.current.rotation.x = 0.2;
        armR.current.rotation.x = 0.2;
      }
      return;
    }

    if (spec.lane === 'front') {
      const minX = -1.6;
      const maxX = 1.15;
      const x = spec.dir > 0 ? THREE.MathUtils.lerp(minX, maxX, u) : THREE.MathUtils.lerp(maxX, minX, u);
      groupRef.current.position.set(x, yWalk + 0.032, spec.z);
      groupRef.current.rotation.y = spec.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    } else {
      const minZ = -1.5;
      const maxZ = 1.15;
      const z = spec.dir > 0 ? THREE.MathUtils.lerp(minZ, maxZ, u) : THREE.MathUtils.lerp(maxZ, minZ, u);
      groupRef.current.position.set(spec.x, yWalk + 0.032, z);
      groupRef.current.rotation.y = spec.dir > 0 ? 0 : Math.PI;
    }

    const swing = Math.sin(t * spec.speed * 45) * 0.45;
    if (legL.current && legR.current) {
      legL.current.rotation.x = swing;
      legR.current.rotation.x = -swing;
    }
    if (armL.current && armR.current) {
      armL.current.rotation.x = -swing * 0.8;
      armR.current.rotation.x = swing * 0.8;
    }
  });

  return (
    <group ref={groupRef}>
      {/* Kepala */}
      <mesh geometry={sharedGeo.head} position={[0, 0.054, 0]} castShadow>
        <meshStandardMaterial color="#f2cbb0" roughness={0.55} />
      </mesh>
      {/* Penutup kepala / rambut */}
      <mesh geometry={sharedGeo.hair} position={[0, 0.057, -0.002]} castShadow>
        <meshStandardMaterial color={spec.head === 'hijab' ? '#e2ddd5' : '#2f2723'} roughness={0.6} />
      </mesh>
      {spec.head === 'peci' && (
        <mesh geometry={sharedGeo.peci} position={[0, 0.074, 0]} castShadow>
          <meshStandardMaterial color="#1a1a1c" roughness={0.5} />
        </mesh>
      )}
      {/* Badan */}
      <mesh geometry={sharedGeo.torso} position={[0, 0.018, 0]} castShadow>
        <meshStandardMaterial color={spec.shirt} roughness={0.65} />
      </mesh>
      {/* Lengan */}
      <group ref={armL} position={[-0.015, 0.025, 0]}>
        <mesh geometry={sharedGeo.limb} position={[0, -0.01, 0]} castShadow>
          <meshStandardMaterial color={spec.shirt} roughness={0.65} />
        </mesh>
      </group>
      <group ref={armR} position={[0.015, 0.025, 0]}>
        <mesh geometry={sharedGeo.limb} position={[0, -0.01, 0]} castShadow>
          <meshStandardMaterial color={spec.shirt} roughness={0.65} />
        </mesh>
      </group>
      {/* Kaki */}
      <group ref={legL} position={[-0.007, 0.002, 0]}>
        <mesh geometry={sharedGeo.limb} position={[0, -0.014, 0]} castShadow>
          <meshStandardMaterial color="#374151" roughness={0.7} />
        </mesh>
      </group>
      <group ref={legR} position={[0.007, 0.002, 0]}>
        <mesh geometry={sharedGeo.limb} position={[0, -0.014, 0]} castShadow>
          <meshStandardMaterial color="#374151" roughness={0.7} />
        </mesh>
      </group>
    </group>
  );
}

export default function Pedestrians() {
  const sharedGeo = useMemo(() => ({
    head: new THREE.SphereGeometry(0.022, 14, 10),
    hair: new THREE.SphereGeometry(0.024, 14, 10),
    peci: new THREE.CylinderGeometry(0.018, 0.020, 0.012, 12),
    torso: new THREE.CylinderGeometry(0.012, 0.014, 0.028, 12),
    limb: new THREE.CylinderGeometry(0.004, 0.004, 0.024, 8),
  }), []);

  return (
    <group name="Pejalan_Kaki">
      <Barista sharedGeo={sharedGeo} />
      {PEDESTRIAN_SPECS.map((spec) => (
        <Walker key={spec.id} spec={spec} sharedGeo={sharedGeo} />
      ))}
    </group>
  );
}
