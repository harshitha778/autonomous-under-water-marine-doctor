import { PATROL_ZONES, STATIC_OBSTACLES } from './config.js';

/**
 * Autonomous Underwater Vehicle (AUV) navigation, waypoint patrol,
 * sonar obstacle avoidance, and depth/power telemetry controller.
 */
export class RobotNavigator {
  constructor() {
    this.waypoints = PATROL_ZONES;
    this.obstacles = STATIC_OBSTACLES;
    this.reset();
  }

  reset() {
    this.mode = 'AUTONOMOUS'; // AUTONOMOUS | HOLD | RETURN_HOME
    this.paused = false;
    this.waypointIndex = 0;
    this.x = this.waypoints[0].x;
    this.y = this.waypoints[0].y;
    this.depth = this.waypoints[0].depth;
    this.headingDeg = 45;
    this.speedKnots = 1.8;
    this.batteryPct = 98.5;
    this.distanceTraveledM = 0;
    this.obstacleAvoidedCount = 0;
    this.avoidanceActive = false;
    this.lastAvoidedObstacle = null;
    this.trail = [{ x: this.x, y: this.y }];
    this.ticks = 0;
  }

  setMode(mode) {
    const allowed = ['AUTONOMOUS', 'HOLD', 'RETURN_HOME'];
    if (!allowed.includes(mode)) {
      throw new Error(`Unsupported AUV mode: ${mode}`);
    }
    this.mode = mode;
    if (mode === 'AUTONOMOUS' && this.paused) {
      this.paused = false;
    }
    if (mode === 'HOLD') {
      this.speedKnots = 0;
    }
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    if (this.paused) {
      this.speedKnots = 0;
    }
  }

  jumpToZone(zoneId) {
    const idx = this.waypoints.findIndex((z) => z.id === zoneId);
    if (idx === -1) {
      throw new Error(`Unknown patrol zone: ${zoneId}`);
    }
    this.waypointIndex = idx;
    this.mode = 'AUTONOMOUS';
    this.paused = false;
  }

  getTargetWaypoint() {
    if (this.mode === 'RETURN_HOME') {
      return this.waypoints.find((z) => z.id === 'zone-sanctuary-core') || this.waypoints[0];
    }
    return this.waypoints[this.waypointIndex];
  }

  getCurrentZone() {
    let closest = this.waypoints[0];
    let bestDist = Infinity;
    for (const z of this.waypoints) {
      const d = Math.hypot(z.x - this.x, z.y - this.y);
      if (d < bestDist) {
        bestDist = d;
        closest = z;
      }
    }
    return {
      ...closest,
      distanceUnits: Number(bestDist.toFixed(2)),
    };
  }

  /**
   * Advances AUV motion by one simulation step (approx 1.5s real-time).
   */
  step(dtSeconds = 1.5) {
    this.ticks += 1;

    if (this.paused || this.mode === 'HOLD') {
      this.speedKnots = 0;
      this.avoidanceActive = false;
      // Gentle buoyancy hover recharge only when docked at Sanctuary Core
      const current = this.getCurrentZone();
      if (current.id === 'zone-sanctuary-core' && current.distanceUnits < 3) {
        this.batteryPct = Math.min(100, this.batteryPct + 0.4);
      }
      return this.getSnapshot();
    }

    // Auto-return if battery drops below 18%
    if (this.batteryPct < 18 && this.mode === 'AUTONOMOUS') {
      this.mode = 'RETURN_HOME';
    }

    const target = this.getTargetWaypoint();
    const dx = target.x - this.x;
    const dy = target.y - this.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 2.2) {
      if (this.mode === 'RETURN_HOME') {
        this.mode = 'HOLD';
        this.speedKnots = 0;
        this.batteryPct = Math.min(100, this.batteryPct + 2.5);
        return this.getSnapshot();
      }
      this.waypointIndex = (this.waypointIndex + 1) % this.waypoints.length;
    }

    // Compute desired vector toward waypoint
    const nextTarget = this.getTargetWaypoint();
    let vx = nextTarget.x - this.x;
    let vy = nextTarget.y - this.y;
    const norm = Math.hypot(vx, vy) || 1;
    vx /= norm;
    vy /= norm;

    // Sonar obstacle avoidance vector field
    this.avoidanceActive = false;
    this.lastAvoidedObstacle = null;
    for (const obs of this.obstacles) {
      const odx = this.x - obs.x;
      const ody = this.y - obs.y;
      const oDist = Math.hypot(odx, ody);
      const safeRadius = obs.radius + 4.5;
      if (oDist < safeRadius && oDist > 0.001) {
        const strength = (safeRadius - oDist) / safeRadius;
        // Tangential + repulsive steering to smoothly skirt around obstacle
        const rx = odx / oDist;
        const ry = ody / oDist;
        const tx = -ry;
        const ty = rx;
        vx += (rx * 1.4 + tx * 0.9) * strength * 1.8;
        vy += (ry * 1.4 + ty * 0.9) * strength * 1.8;
        if (!this.avoidanceActive) {
          this.obstacleAvoidedCount += 1;
        }
        this.avoidanceActive = true;
        this.lastAvoidedObstacle = obs.name;
      }
    }

    const finalNorm = Math.hypot(vx, vy) || 1;
    vx /= finalNorm;
    vy /= finalNorm;

    const stepDist = 1.35 * (dtSeconds / 1.5);
    this.x = Math.max(4, Math.min(96, this.x + vx * stepDist));
    this.y = Math.max(4, Math.min(96, this.y + vy * stepDist));

    // Smooth depth transition toward target zone depth + slight wave oscillation
    const depthDiff = nextTarget.depth - this.depth;
    this.depth = Number(
      Math.max(2, this.depth + depthDiff * 0.14 + Math.sin(this.ticks * 0.35) * 0.08).toFixed(2)
    );

    const rad = Math.atan2(vy, vx);
    this.headingDeg = Math.round(((rad * 180) / Math.PI + 360) % 360);
    this.speedKnots = Number((this.avoidanceActive ? 1.3 : 2.1 + Math.sin(this.ticks * 0.4) * 0.15).toFixed(2));
    this.distanceTraveledM = Number((this.distanceTraveledM + stepDist * 12).toFixed(1));

    // Battery consumption (recharges when returning & docked)
    this.batteryPct = Number(Math.max(5, this.batteryPct - 0.04).toFixed(2));

    this.trail.push({ x: Number(this.x.toFixed(2)), y: Number(this.y.toFixed(2)) });
    if (this.trail.length > 45) {
      this.trail.shift();
    }

    return this.getSnapshot();
  }

  getSnapshot() {
    const target = this.getTargetWaypoint();
    return {
      mode: this.mode,
      paused: this.paused,
      position: {
        x: Number(this.x.toFixed(2)),
        y: Number(this.y.toFixed(2)),
      },
      depthM: this.depth,
      headingDeg: this.headingDeg,
      speedKnots: this.speedKnots,
      batteryPct: this.batteryPct,
      distanceTraveledM: this.distanceTraveledM,
      obstacleAvoidedCount: this.obstacleAvoidedCount,
      avoidanceActive: this.avoidanceActive,
      lastAvoidedObstacle: this.lastAvoidedObstacle,
      currentZone: this.getCurrentZone(),
      targetZone: {
        id: target.id,
        name: target.name,
        x: target.x,
        y: target.y,
        depth: target.depth,
      },
      waypoints: this.waypoints,
      obstacles: this.obstacles,
      trail: this.trail,
    };
  }
}
