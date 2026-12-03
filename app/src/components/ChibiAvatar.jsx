import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { agentMotionStore } from '../sim/agentMotionStore.js';

export default function ChibiAvatar({ agentId, appearance = {} }) {
  const {
    skinColor = '#f2cbb0',
    shirtColor = '#4b6b8a',
    pantsColor = '#374151',
    hairColor = '#3b2f2f',
    hairStyle = 'short',
    hijab = hairStyle === 'hijab',
    peci = hairStyle === 'peci',
  } = appearance;

  const rootRef = useRef();
  const upperRef = useRef();
  const headRef = useRef();
  const armLRef = useRef();
  const armRRef = useRef();
  const legLRef = useRef();
  const legRRef = useRef();
  const cupRef = useRef();
  const bookRef = useRef();

  useFrame(({ clock }) => {
    const st = agentMotionStore.states.get(agentId);
    if (!st || !rootRef.current || !upperRef.current) return;

    const t = clock.getElapsedTime();
    const pose = st.pose || 'sitting';
    const fade = 0.16;

    // Target pose sendi berdasarkan state gerak nyata
    let targetRootY = 0;
    let targetUpperX = 0;
    let targetLegL = 0;
    let targetLegR = 0;
    let targetArmLX = 0;
    let targetArmRX = 0;
    let targetArmRZ = 0;
    let targetHeadX = 0;
    let targetHeadY = 0;
    let targetHeadZ = 0;

    if (cupRef.current) cupRef.current.visible = pose === 'coffee';
    if (bookRef.current) bookRef.current.visible = pose === 'read';

    if (pose === 'walk' || pose === 'stairs_up' || pose === 'stairs_down') {
      const s = Math.sin(st.phase) * 0.62;
      targetRootY = 0.028 + Math.abs(Math.cos(st.phase)) * 0.003;
      targetLegL = s;
      targetLegR = -s;
      targetArmLX = -s * 0.8;
      targetArmRX = s * 0.8;
      targetHeadX = pose === 'stairs_up' ? -0.06 : pose === 'stairs_down' ? 0.10 : 0;
    } else if (pose === 'working') {
      targetRootY = 0.0;
      targetLegL = -Math.PI / 2;
      targetLegR = -Math.PI / 2;
      const k = Math.sin(t * 12.5) * 0.12;
      targetArmLX = -1.25 + k;
      targetArmRX = -1.25 - k;
      targetHeadX = 0.12;
    } else if (pose === 'sitting') {
      targetRootY = 0.0;
      targetLegL = -Math.PI / 2;
      targetLegR = -Math.PI / 2;
      targetArmLX = -0.9;
      targetArmRX = -0.9;
      targetUpperX = -0.12;
    } else if (pose === 'standing_up') {
      targetRootY = 0.028;
      targetLegL = 0;
      targetLegR = 0;
      targetArmLX = -0.15;
      targetArmRX = -0.15;
    } else if (pose === 'read') {
      targetRootY = 0.0;
      targetLegL = -Math.PI / 2;
      targetLegR = -Math.PI / 2;
      targetArmLX = -1.1;
      targetArmRX = -1.1;
      targetArmRZ = -0.3;
      targetHeadX = 0.30;
    } else if (pose === 'coffee') {
      targetRootY = 0.028;
      targetArmRX = -1.1;
      targetArmLX = -0.1;
      targetHeadY = Math.sin(t * 1.6) * 0.22;
    } else if (pose === 'talking') {
      targetRootY = 0.028;
      targetHeadY = Math.sin(t * 2.0) * 0.25;
      targetArmLX = -0.5 + Math.sin(t * 3.3) * 0.2;
      targetArmRX = -0.3 + Math.cos(t * 2.8) * 0.15;
    } else if (pose === 'stretch') {
      targetRootY = 0.0;
      targetLegL = -Math.PI / 2;
      targetLegR = -Math.PI / 2;
      targetArmLX = -3.0;
      targetArmRX = -3.0;
    }

    // Crossfade halus antar-pose
    rootRef.current.position.y = THREE.MathUtils.lerp(rootRef.current.position.y, targetRootY, fade);
    upperRef.current.rotation.x = THREE.MathUtils.lerp(upperRef.current.rotation.x, targetUpperX, fade);
    legLRef.current.rotation.x = THREE.MathUtils.lerp(legLRef.current.rotation.x, targetLegL, fade);
    legRRef.current.rotation.x = THREE.MathUtils.lerp(legRRef.current.rotation.x, targetLegR, fade);
    armLRef.current.rotation.x = THREE.MathUtils.lerp(armLRef.current.rotation.x, targetArmLX, fade);
    armRRef.current.rotation.x = THREE.MathUtils.lerp(armRRef.current.rotation.x, targetArmRX, fade);
    armRRef.current.rotation.z = THREE.MathUtils.lerp(armRRef.current.rotation.z, targetArmRZ, fade);
    headRef.current.rotation.x = THREE.MathUtils.lerp(headRef.current.rotation.x, targetHeadX, fade);
    headRef.current.rotation.y = THREE.MathUtils.lerp(headRef.current.rotation.y, targetHeadY, fade);
    headRef.current.rotation.z = THREE.MathUtils.lerp(headRef.current.rotation.z, targetHeadZ, fade);
  });

  return (
    <group ref={rootRef}>
      <group ref={upperRef}>
        <group ref={headRef} position={[0, 0.054, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[0.0235, 16, 12]} />
            <meshStandardMaterial color={skinColor} roughness={0.55} />
          </mesh>
          <mesh position={[-0.008, -0.001, 0.022]}>
            <sphereGeometry args={[0.0022, 8, 6]} />
            <meshStandardMaterial color="#1a1a1c" roughness={0.35} />
          </mesh>
          <mesh position={[0.008, -0.001, 0.022]}>
            <sphereGeometry args={[0.0022, 8, 6]} />
            <meshStandardMaterial color="#1a1a1c" roughness={0.35} />
          </mesh>

          {hijab ? (
            <group>
              <mesh position={[0, 0.002, -0.0025]} castShadow>
                <sphereGeometry args={[0.026, 16, 12]} />
                <meshStandardMaterial color={hairColor} roughness={0.60} />
              </mesh>
              <mesh position={[0, -0.014, -0.003]} castShadow>
                <cylinderGeometry args={[0.022, 0.0285, 0.028, 16]} />
                <meshStandardMaterial color={hairColor} roughness={0.60} />
              </mesh>
            </group>
          ) : (
            <group>
              <mesh position={[0, 0.003, -0.0025]} castShadow>
                <sphereGeometry args={[0.0258, 16, 12]} />
                <meshStandardMaterial color={hairColor} roughness={0.60} />
              </mesh>
              {hairStyle === 'bob' && (
                <>
                  <mesh position={[-0.019, -0.010, -0.002]} scale={[0.7, 1.3, 0.85]} castShadow>
                    <sphereGeometry args={[0.011, 10, 8]} />
                    <meshStandardMaterial color={hairColor} roughness={0.60} />
                  </mesh>
                  <mesh position={[0.019, -0.010, -0.002]} scale={[0.7, 1.3, 0.85]} castShadow>
                    <sphereGeometry args={[0.011, 10, 8]} />
                    <meshStandardMaterial color={hairColor} roughness={0.60} />
                  </mesh>
                </>
              )}
              {peci && (
                <mesh position={[0, 0.021, 0.001]} castShadow>
                  <cylinderGeometry args={[0.019, 0.021, 0.014, 16]} />
                  <meshStandardMaterial color="#18181b" roughness={0.50} />
                </mesh>
              )}
            </group>
          )}
        </group>

        <mesh position={[0, 0.018, 0]} castShadow>
          <cylinderGeometry args={[0.012, 0.014, 0.028, 14]} />
          <meshStandardMaterial color={shirtColor} roughness={0.65} />
        </mesh>

        <group ref={armLRef} position={[-0.015, 0.028, 0]}>
          <mesh position={[0, -0.011, 0]} castShadow>
            <cylinderGeometry args={[0.004, 0.004, 0.022, 8]} />
            <meshStandardMaterial color={shirtColor} roughness={0.65} />
          </mesh>
          <mesh position={[0, -0.022, 0]}>
            <sphereGeometry args={[0.004, 8, 6]} />
            <meshStandardMaterial color={skinColor} roughness={0.55} />
          </mesh>
          <mesh ref={bookRef} visible={false} position={[0.012, -0.024, 0.008]} rotation={[0.3, 0, 0]}>
            <boxGeometry args={[0.018, 0.004, 0.014]} />
            <meshStandardMaterial color="#d97706" roughness={0.7} />
          </mesh>
        </group>
        <group ref={armRRef} position={[0.015, 0.028, 0]}>
          <mesh position={[0, -0.011, 0]} castShadow>
            <cylinderGeometry args={[0.004, 0.004, 0.022, 8]} />
            <meshStandardMaterial color={shirtColor} roughness={0.65} />
          </mesh>
          <mesh position={[0, -0.022, 0]}>
            <sphereGeometry args={[0.004, 8, 6]} />
            <meshStandardMaterial color={skinColor} roughness={0.55} />
          </mesh>
          <mesh ref={cupRef} visible={false} position={[0, -0.024, 0.006]}>
            <cylinderGeometry args={[0.0045, 0.004, 0.010, 10]} />
            <meshStandardMaterial color="#f5ebe0" roughness={0.4} />
          </mesh>
        </group>
      </group>

      <group ref={legLRef} position={[-0.007, 0.004, 0]}>
        <mesh position={[0, -0.014, 0]} castShadow>
          <cylinderGeometry args={[0.0045, 0.0045, 0.028, 8]} />
          <meshStandardMaterial color={pantsColor} roughness={0.70} />
        </mesh>
        <mesh position={[0, -0.029, 0.003]}>
          <sphereGeometry args={[0.0052, 8, 6]} />
          <meshStandardMaterial color="#1a1a1c" roughness={0.5} />
        </mesh>
      </group>
      <group ref={legRRef} position={[0.007, 0.004, 0]}>
        <mesh position={[0, -0.014, 0]} castShadow>
          <cylinderGeometry args={[0.0045, 0.0045, 0.028, 8]} />
          <meshStandardMaterial color={pantsColor} roughness={0.70} />
        </mesh>
        <mesh position={[0, -0.029, 0.003]}>
          <sphereGeometry args={[0.0052, 8, 6]} />
          <meshStandardMaterial color="#1a1a1c" roughness={0.5} />
        </mesh>
      </group>
    </group>
  );
}
