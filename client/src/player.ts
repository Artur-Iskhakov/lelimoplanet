import { PLAYER } from '../../shared/config';
import { clampBounds, gravityAt } from '../../shared/planets';
import { FIT_MUL } from '../../shared/buildings';
import { heightAt, isIce } from '../../shared/terrain';
import { resolveCollision } from '../../shared/world';
import { Anim, LifeState } from '../../shared/protocol';
import { stats, type Owned, type Stats } from '../../shared/artifacts';
import { JumpAssist } from '../../shared/juice';
import { sfx } from './audio';

export class LocalPlayer {
  x = 0; y = 0; z = 0;
  vx = 0; vy = 0; vz = 0;
  kx = 0; kz = 0;            // knockback velocity
  yaw = 0;                   // character facing
  camYaw = Math.PI;          // camera orbit angle
  camPitch = 0.35;
  camDist = 7;
  onGround = false;
  airJumps = 0;
  fuel = 1;
  jumpHeld = 0;
  anim: Anim = Anim.Idle;
  life: LifeState = LifeState.Alive;
  st: Stats = stats({});
  /** 🏃 trained at a Gym: faster until this time (performance.now ms) */
  fitUntil = 0;
  hover = false;
  /** 🌗 on the other side there is no sea: the seabed is ground */
  dry = false;
  frozen = 0;
  zapT = 0;
  emoteT = 0;
  landed = 0;       // >0 right after landing (for dust)
  tookOff = false;  // true right after a jump (for the stretch and dust)
  readonly assist = new JumpAssist();
  turn = 0;
  setArts(a: Owned, tuned: Record<string, number> = {}) { this.st = stats(a, Object.fromEntries(Object.keys(tuned).map(k => [k, true]))); }
  dashReady = 0;
  dashT = 0;
  /** Quick burst forward (Q). Returns true if it happened. */
  dash(now: number) {
    if (now < this.dashReady || this.life !== LifeState.Alive || this.frozen > 0) return false;
    this.dashReady = now + 1.6;
    const dir = Math.hypot(this.vx, this.vz) > 1 ? Math.atan2(this.vx, this.vz) : this.camYaw;
    this.kx += Math.sin(dir) * 17; this.kz += Math.cos(dir) * 17;
    this.dashT = 0.25;
    if (!this.onGround) this.vy = Math.max(this.vy, 3);
    return true;
  }

  driving = false;
  carSpeed = 0;
  /** Moon Rover physics: W/S throttle, A/D steer, Space hop. */
  private drive(dt: number, keys: Set<string>, jumpPressed: boolean) {
    const top = this.st.roverSpeed || 20;
    const thr = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const steer = (keys.has('KeyA') ? 1 : 0) - (keys.has('KeyD') ? 1 : 0);
    const boost = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1.15 : 1;
    const ice = isIce(this.x, this.z);
    if (thr) this.carSpeed += thr * (thr * this.carSpeed < 0 ? 30 : 16) * dt;
    else this.carSpeed *= Math.exp(-(ice ? 0.3 : 1.4) * dt);
    this.carSpeed = Math.max(-top * 0.4, Math.min(top * boost, this.carSpeed));
    const turn = steer * Math.min(1, Math.abs(this.carSpeed) / 6) * 1.9 * Math.sign(this.carSpeed || 1);
    this.yaw += turn * dt;
    this.turn = turn * 0.4;
    // camera follows the rover heading
    let dc = this.yaw - this.camYaw; dc = Math.atan2(Math.sin(dc), Math.cos(dc));
    this.camYaw += dc * Math.min(1, dt * 2.5);
    const grip = ice ? 0.8 : 8;
    const wantVx = Math.sin(this.yaw) * this.carSpeed, wantVz = Math.cos(this.yaw) * this.carSpeed;
    this.vx += (wantVx - this.vx) * Math.min(1, dt * grip); this.vz += (wantVz - this.vz) * Math.min(1, dt * grip);
    if (this.assist.step(dt, this.onGround, jumpPressed)) { this.vy = 7; this.onGround = false; }
    this.vy -= PLAYER.gravity * gravityAt(this.x) * dt;
    this.kx *= Math.exp(-4 * dt); this.kz *= Math.exp(-4 * dt);
    let nx = this.x + (this.vx + this.kx) * dt, nz = this.z + (this.vz + this.kz) * dt;
    const r = resolveCollision(nx, nz, 1.3);
    if (Math.hypot(r.x - nx, r.z - nz) > 0.05) this.carSpeed *= 0.6; // bump
    [nx, nz] = clampBounds(r.x, r.z);
    let g = heightAt(nx, nz);
    if (g < -0.5) { this.carSpeed *= 0.2; nx = this.x; nz = this.z; g = heightAt(nx, nz); } // rovers don't swim
    this.x = nx; this.z = nz;
    this.y += this.vy * dt;
    if (this.y <= g) { if (!this.onGround && this.vy < -8) this.landed = Math.min(1, -this.vy / 20); this.y = g; this.vy = 0; this.onGround = true; } else this.onGround = false;
    this.anim = Anim.Drive;
  }

  update(dt: number, keys: Set<string>, jumpPressed: boolean) {
    if (this.driving && this.life === LifeState.Alive) { this.drive(dt, keys, jumpPressed); return false; }
    this.carSpeed = 0;
    // camera rotation from keyboard (helps on trackpads)
    if (keys.has('ArrowLeft')) this.camYaw += 2.2 * dt;
    if (keys.has('ArrowRight')) this.camYaw -= 2.2 * dt;
    if (keys.has('ArrowUp')) this.camPitch = Math.min(1.2, this.camPitch + 1.2 * dt);
    if (keys.has('ArrowDown')) this.camPitch = Math.max(-0.3, this.camPitch - 1.2 * dt);

    const alive = this.life === LifeState.Alive;
    let ix = 0, iz = 0;
    if (alive) {
      if (keys.has('KeyW')) iz += 1;
      if (keys.has('KeyS')) iz -= 1;
      if (keys.has('KeyA')) ix += 1;
      if (keys.has('KeyD')) ix -= 1;
    }
    const fwdX = Math.sin(this.camYaw), fwdZ = Math.cos(this.camYaw);
    // right vector = (fwdZ, -fwdX) ; A = left (+ix) means -right
    let mx = fwdX * iz + fwdZ * ix, mz = fwdZ * iz - fwdX * ix;
    const ml = Math.hypot(mx, mz);
    if (ml > 0) { mx /= ml; mz /= ml; }

    const ground = heightAt(this.x, this.z);
    const inWater = !this.dry && ground < -0.4 && this.y < 0.2;
    this.frozen = Math.max(0, this.frozen - dt);
    if (this.frozen > 0) { mx = mz = 0; }
    const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
    let speed = PLAYER.walkSpeed * (sprint ? PLAYER.sprintMul : 1) * this.st.speedMul * (performance.now() < this.fitUntil ? FIT_MUL : 1);
    if (this.hover) speed = PLAYER.walkSpeed * this.st.hoverMul * (sprint ? 1.15 : 1);
    if (inWater && !this.hover) speed *= 0.6;
    const onIce = this.onGround && !this.hover && isIce(this.x, this.z);
    const accel = onIce ? 1.6 : this.hover ? 4 : this.onGround || inWater ? 14 : 4; // ice is slippery
    const k = 1 - Math.exp(-accel * dt);
    this.vx += (mx * speed - this.vx) * k;
    this.vz += (mz * speed - this.vz) * k;
    this.turn *= Math.exp(-dt * 6);
    if (ml > 0) {
      const target = Math.atan2(mx, mz);
      let d = target - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      const step = d * Math.min(1, dt * (this.hover ? 6 : 12));
      this.yaw += step; this.turn += step * 3;
    }
    if (this.zapT > 0) { this.yaw = this.camYaw; this.zapT -= dt; }

    // jumping / jetpack
    if (!alive || this.frozen > 0) this.assist.cancel();
    else if (inWater) { this.assist.cancel(); if (jumpPressed) { this.vy = PLAYER.jumpVel * 0.8; this.onGround = false; sfx.jump(); } }
    else if (this.assist.step(dt, this.onGround, jumpPressed)) { this.vy = PLAYER.jumpVel * (this.hover ? 1.1 : 1); this.onGround = false; this.jumpHeld = 0; this.tookOff = true; sfx.jump(); }
    else if (jumpPressed && this.airJumps > 0) { this.airJumps--; this.vy = PLAYER.jumpVel * 0.9; this.assist.used(); this.tookOff = true; sfx.jump(true); }
    const holding = alive && keys.has('Space');
    this.jumpHeld = holding ? this.jumpHeld + dt : 0;
    let thrust = false;
    if (holding && !this.onGround && this.st.jetFuel && this.fuel > 0 && this.jumpHeld > 0.25 && this.airJumps === 0) {
      this.vy = Math.min(8, this.vy + 42 * dt);
      this.fuel = Math.max(0, this.fuel - dt / this.st.jetFuel);
      thrust = true;
    }
    this.vy -= PLAYER.gravity * gravityAt(this.x) * this.assist.gravity(dt, holding) * dt;

    // integrate
    this.kx *= Math.exp(-4 * dt); this.kz *= Math.exp(-4 * dt);
    let nx = this.x + (this.vx + this.kx) * dt, nz = this.z + (this.vz + this.kz) * dt;
    const r = resolveCollision(nx, nz, PLAYER.radius);
    nx = r.x; nz = r.z;
    [nx, nz] = clampBounds(nx, nz);
    this.x = nx; this.z = nz;
    this.y += this.vy * dt;

    let g = heightAt(this.x, this.z);
    if (this.hover) g = Math.max(g, 0) + 0.25; // the board glides over water too
    const wasGround = this.onGround, fallSpeed = -this.vy;
    this.onGround = false;
    if (!this.dry && !this.hover && g < -0.4 && this.y < -0.9) { // swimming: float at the surface
      this.y = -0.9; this.vy = Math.max(0, this.vy);
    } else if (this.y <= g) {
      this.y = g; this.vy = 0; this.onGround = true;
      this.airJumps = this.st.airJumps;
      this.fuel = Math.min(1, this.fuel + dt * 0.5);
      if (!wasGround && fallSpeed > 6) { this.landed = Math.min(1, fallSpeed / 20); sfx.land(this.landed); }
    }

    const hs = Math.hypot(this.vx, this.vz);
    const swimming = !this.dry && !this.hover && g < -0.4 && this.y <= -0.85;
    this.anim = !alive ? Anim.Down : this.hover ? Anim.Hover : swimming ? Anim.Swim : !this.onGround ? Anim.Air : hs > 9 ? Anim.Run : hs > 0.6 ? Anim.Walk : Anim.Idle;
    this.emoteT = Math.max(0, this.emoteT - dt);
    this.dashT = Math.max(0, this.dashT - dt);
    return thrust;
  }

  knock(vx: number, vy: number, vz: number) { this.kx += vx; this.kz += vz; this.vy = vy; this.onGround = false; this.assist.cancel(); }
}
