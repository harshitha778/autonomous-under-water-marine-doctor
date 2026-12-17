import { WATER_THRESHOLDS } from './config.js';

/**
 * Water Quality Sensor Telemetry & Anomaly Analyzer
 * Tracks Temperature (°C), pH, Turbidity (NTU), and Dissolved Oxygen (mg/L).
 */
export class SensorMonitor {
  constructor() {
    this.reset();
  }

  reset() {
    this.current = {
      temperature: 25.1,
      ph: 8.12,
      turbidity: 1.4,
      dissolvedOxygen: 7.35,
      timestamp: new Date().toISOString(),
    };
    this.history = [];
    this.ticks = 0;
  }

  /**
   * Generates or ingests a new water quality reading smoothed toward scenario bias.
   */
  sample(scenario, depthM = 12, overrideReading = null) {
    this.ticks += 1;
    if (overrideReading) {
      this.current = {
        ...this.current,
        ...overrideReading,
        timestamp: new Date().toISOString(),
      };
    } else {
      const bias = scenario.sensorBias;
      // Depth gently cools temperature & slightly reduces DO in deeper channels
      const depthTempAdjust = -(depthM - 12) * 0.06;
      const depthDoAdjust = -(depthM - 12) * 0.015;

      const targetTemp = bias.temperature + depthTempAdjust;
      const targetPh = bias.ph;
      const targetTurbidity = bias.turbidity;
      const targetDo = bias.dissolvedOxygen + depthDoAdjust;

      const drift = (cur, target, alpha, jitter) =>
        cur + (target - cur) * alpha + (Math.random() - 0.5) * jitter;

      this.current = {
        temperature: Number(
          Math.max(10, Math.min(36, drift(this.current.temperature, targetTemp, 0.22, 0.35))).toFixed(2)
        ),
        ph: Number(
          Math.max(6.5, Math.min(9.2, drift(this.current.ph, targetPh, 0.2, 0.05))).toFixed(2)
        ),
        turbidity: Number(
          Math.max(0.1, Math.min(25, drift(this.current.turbidity, targetTurbidity, 0.24, 0.45))).toFixed(2)
        ),
        dissolvedOxygen: Number(
          Math.max(1.5, Math.min(11.5, drift(this.current.dissolvedOxygen, targetDo, 0.22, 0.2))).toFixed(2)
        ),
        timestamp: new Date().toISOString(),
      };
    }

    const evaluation = this.evaluateReading(this.current);
    const entry = {
      ...this.current,
      wqi: evaluation.wqi,
      overallStatus: evaluation.overallStatus,
    };
    this.history.push(entry);
    if (this.history.length > 60) {
      this.history.shift();
    }

    return this.getSnapshot();
  }

  evaluateParameter(key, value) {
    const t = WATER_THRESHOLDS[key];
    if (!t) {
      throw new Error(`Unknown water quality parameter: ${key}`);
    }

    let status = 'OPTIMAL';
    let score = 100;

    if (value < t.criticalMin || value > t.criticalMax) {
      status = 'CRITICAL';
      score = 22;
    } else if (value < t.warningMin || value > t.warningMax) {
      status = 'CRITICAL';
      score = 35;
    } else if (value < t.optimalMin || value > t.optimalMax) {
      status = 'WARNING';
      // Linearly scale score between 55 and 82 inside warning zone
      const dist =
        value < t.optimalMin
          ? (t.optimalMin - value) / Math.max(0.01, t.optimalMin - t.warningMin)
          : (value - t.optimalMax) / Math.max(0.01, t.warningMax - t.optimalMax);
      score = Math.round(82 - Math.min(1, dist) * 27);
    }

    return {
      key,
      label: t.label,
      unit: t.unit,
      value,
      status,
      score,
      optimalRange: [t.optimalMin, t.optimalMax],
      warningRange: [t.warningMin, t.warningMax],
    };
  }

  evaluateReading(reading) {
    const params = {
      temperature: this.evaluateParameter('temperature', reading.temperature),
      ph: this.evaluateParameter('ph', reading.ph),
      turbidity: this.evaluateParameter('turbidity', reading.turbidity),
      dissolvedOxygen: this.evaluateParameter('dissolvedOxygen', reading.dissolvedOxygen),
    };

    // Weighted Water Quality Index (DO and pH carry highest biological sensitivity)
    const wqi = Math.round(
      params.dissolvedOxygen.score * 0.34 +
        params.ph.score * 0.24 +
        params.temperature.score * 0.24 +
        params.turbidity.score * 0.18
    );

    const statuses = Object.values(params).map((p) => p.status);
    let overallStatus = 'OPTIMAL';
    if (statuses.includes('CRITICAL')) {
      overallStatus = 'CRITICAL';
    } else if (statuses.includes('WARNING')) {
      overallStatus = 'WARNING';
    }

    return { params, wqi, overallStatus };
  }

  getSnapshot() {
    const evaluation = this.evaluateReading(this.current);
    return {
      current: this.current,
      parameters: evaluation.params,
      wqi: evaluation.wqi,
      overallStatus: evaluation.overallStatus,
      history: this.history,
    };
  }
}
