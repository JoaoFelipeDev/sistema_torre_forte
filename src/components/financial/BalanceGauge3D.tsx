import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { ALERT_THRESHOLD } from '../../lib/finance';

function GaugeNeedle({ targetPct }: { targetPct: number }) {
  const ref = useRef<Group>(null);
  const current = useRef(0);
  const reduced = useReducedMotion();

  useFrame(() => {
    if (!ref.current) return;
    const target = (-Math.PI * 0.75) + (Math.min(100, targetPct) / 100) * (Math.PI * 1.5);
    if (reduced) {
      current.current = target;
    } else {
      current.current += (target - current.current) * 0.06;
    }
    ref.current.rotation.z = current.current;
  });

  return (
    <group ref={ref}>
      <mesh position={[0, 0.15, 0]}>
        <boxGeometry args={[0.04, 0.35, 0.02]} />
        <meshStandardMaterial color="#0B1521" />
      </mesh>
    </group>
  );
}

function GaugeArc({ pct }: { pct: number }) {
  const isAlert = pct >= ALERT_THRESHOLD;
  return (
    <mesh rotation={[0, 0, Math.PI]}>
      <torusGeometry args={[0.9, 0.06, 8, 48, Math.PI * 1.5]} />
      <meshStandardMaterial color={isAlert ? '#e64343' : '#91AF00'} metalness={0.6} roughness={0.3} />
    </mesh>
  );
}

interface BalanceGauge3DProps {
  pctCommitted: number;
  size?: number;
  label?: string;
}

export default function BalanceGauge3D({ pctCommitted, size = 160, label = 'Consumo' }: BalanceGauge3DProps) {
  const clamped = Math.min(100, Math.max(0, pctCommitted));
  const isAlert = clamped >= ALERT_THRESHOLD;

  return (
    <div className="flex flex-col items-center" style={{ width: size, height: size }}>
      <Canvas camera={{ position: [0, 0, 2.5], fov: 45 }} style={{ width: size, height: size * 0.75 }}>
        <ambientLight intensity={0.5} />
        <directionalLight position={[2, 2, 2]} intensity={1} />
        <GaugeArc pct={clamped} />
        <GaugeNeedle targetPct={clamped} />
        <mesh position={[0, -0.05, 0]}>
          <cylinderGeometry args={[0.08, 0.08, 0.06, 16]} />
          <meshStandardMaterial color="#0B1521" metalness={0.8} roughness={0.2} />
        </mesh>
      </Canvas>
      <p className="text-xs text-steel-600 uppercase tracking-wider font-display">{label}</p>
      <p className={`text-2xl font-mono font-bold ${isAlert ? 'text-signal-red-600' : 'text-brass-500'}`}>
        {clamped.toFixed(1)}%
      </p>
    </div>
  );
}
