import {clamp, ease, wrap} from '../engine/space.mjs';

const RAD = Math.PI / 180;

function approachHeading(value, target, limit) {
  return wrap(value + clamp(wrap(target - value), -limit, limit));
}

// Angles use the simulation convention. The mesh turns around Three's negative Y axis.
export function updateWaist(drive, body, aim, dt, heavy = false) {
  if (!Number.isFinite(drive.hips)) {
    drive.hips = body.yaw;
    drive.reverse = false;
    drive.stepping = false;
    drive.stride = 0;
    drive.chest = body.yaw;
  }
  const speed = Math.hypot(body.vx || 0, body.vz || 0);
  const air = body.grounded === false || (body.grounded == null && body.y > 2);
  const thrust = Boolean(body.ab || body.flight?.dash > 0 || body.bossMotion);
  const moving = speed > (heavy ? 1.8 : 1.1);
  const limit = (thrust ? 24 : heavy ? 55 : 68) * RAD;
  const yawError = wrap(aim - drive.hips);
  const before = drive.hips;
  let goal = drive.hips;
  if (moving || thrust) {
    let travel = moving ? Math.atan2(body.vx, -body.vz) : body.yaw;
    const difference = Math.abs(wrap(travel - aim));
    if (difference > 105 * RAD) drive.reverse = true;
    if (difference < 75 * RAD) drive.reverse = false;
    if (drive.reverse && !thrust) travel = wrap(travel + Math.PI);
    const strafe = (heavy ? 43 : 54) * RAD;
    goal = thrust ? body.yaw : wrap(aim + clamp(wrap(travel - aim), -strafe, strafe));
    drive.stepping = false;
  } else {
    if (Math.abs(yawError) > limit * .82) drive.stepping = true;
    if (Math.abs(yawError) < limit * .25) drive.stepping = false;
    if (drive.stepping) goal = aim;
  }
  const rate = (thrust ? 73 : heavy ? (moving ? 110 : 78) : (moving ? 176 : 118)) * RAD;
  const hipStep = Math.min(rate * dt, Math.abs(wrap(goal - drive.hips)) * ease(thrust ? 5 : 7.5, dt));
  drive.hips = approachHeading(drive.hips, goal, hipStep);
  const stretch = approachHeading(drive.chest, aim, (heavy ? 260 : 515) * RAD * dt);
  drive.twist = clamp(wrap(stretch - drive.hips), -limit, limit);
  drive.chest = wrap(drive.hips + drive.twist);
  const pivotDelta = wrap(drive.hips - before);
  const pivoting = !moving && !air && Math.abs(pivotDelta) > .0002;
  drive.stride = (drive.stride + Math.abs(pivotDelta) * 5.2 + (moving && !air ? Math.min(speed, 17)*dt*.45 : 0)) % (2*Math.PI);
  drive.turnStep = pivoting ? Math.sin(drive.stride) * Math.min(1, Math.abs(pivotDelta)/Math.max(dt,.001)) : 0;
  drive.turnLift = pivoting ? Math.abs(drive.turnStep) : 0;
  return drive;
}

export function noteWeaponDirection(rig, dir) {
  if (!rig || !dir || Math.hypot(dir.x,dir.z)<.0001) return;
  rig.aimPulse = .28;
  rig.shotYaw = Math.atan2(dir.x, -dir.z);
}

