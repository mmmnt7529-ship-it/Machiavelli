import React from 'react';
import { ArmSpec, HIP_HEIGHT, Pose, Vec, toLocal } from '../components/Rig';
import { GROUND } from '../components/Room';

export const VS = 0.9; // victim scale
export const MS = 0.99; // Machiavelli scale (≈10% taller)
export const VX = 400;
export const VHIP = GROUND - HIP_HEIGHT * VS;
export const MHIP = GROUND - HIP_HEIGHT * MS;

export const REST_L: ArmSpec = { a: -7, b: 3 };
export const REST_R: ArmSpec = { a: 7, b: -3 };

export const stand = (o: Partial<Pose> = {}): Pose => ({ arms: { l: REST_L, r: REST_R }, ...o });

/** IK target given in world space. */
export const tgt = (world: Vec, at: Vec, scale: number, bend?: 1 | -1): ArmSpec => ({ target: toLocal(world, at, scale), bend });

/** blend two arm specs (angle specs only) */
export const mixArm = (a: { a: number; b: number }, b: { a: number; b: number }, t: number) => ({ a: a.a + (b.a - a.a) * t, b: a.b + (b.b - a.b) * t });

export const lerpV = (a: Vec, b: Vec, t: number): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** Heartbeat frames (absolute) shared by visuals and audio so they stay in sync. */
export const HEARTBEATS = [33, 42, 50, 56, 86, 92, 98, 104, 318, 330, 342];
export const beatFrom = (absFrame: number) => {
  let v = 0;
  for (const b of HEARTBEATS) {
    const d = absFrame - b;
    if (d >= 0 && d < 12) v = Math.max(v, Math.exp(-d / 2.2));
  }
  return v;
};

export const Shadowed: React.FC<{ children: React.ReactNode }> = ({ children }) => <>{children}</>;
