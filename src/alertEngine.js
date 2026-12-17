/**
 * Alert & Recommendation Generation Engine (Goal 8)
 * Monitors water quality thresholds, organism diseases, coral degradation,
 * and pollution detections to emit actionable alerts with cooldown deduplication.
 */
export class AlertEngine {
  constructor() {
    this.reset();
  }

  reset() {
    this.alerts = [];
    this.nextId = 1;
    this.cooldowns = new Map(); // ruleKey -> lastTimestampMs
  }

  evaluate(sensorSnapshot, visionSnapshot, aiAnalysis, robotSnapshot) {
    const now = Date.now();
    const zoneName = robotSnapshot.currentZone?.name || 'Unknown Zone';
    const params = sensorSnapshot.parameters;
    const detections = visionSnapshot.detections || [];

    // 1. Water quality parameter alerts
    if (params.temperature.status !== 'OPTIMAL') {
      this.tryEmit(
        `wq-temp-${params.temperature.status}`,
        {
          severity: params.temperature.status,
          category: 'water_quality',
          title: `Abnormal Water Temperature (${params.temperature.value}°C)`,
          zoneName,
          message: `Temperature in ${zoneName} measured at ${params.temperature.value}°C (optimal 22.0–27.5°C).`,
          recommendation:
            params.temperature.value > 27.5
              ? 'Activate continuous coral bleaching watch, restrict diving/boating thermal stress, and alert reef conservation team.'
              : 'Monitor cold-water upwelling impact on tropical reef species.',
        },
        now,
        15000
      );
    }

    if (params.dissolvedOxygen.status !== 'OPTIMAL') {
      this.tryEmit(
        `wq-do-${params.dissolvedOxygen.status}`,
        {
          severity: params.dissolvedOxygen.status,
          category: 'water_quality',
          title: `Low Dissolved Oxygen (${params.dissolvedOxygen.value} mg/L)`,
          zoneName,
          message: `Dissolved oxygen dropped to ${params.dissolvedOxygen.value} mg/L in ${zoneName}, risking marine hypoxia.`,
          recommendation:
            'Inspect nearby coastal discharge/nutrient runoff sources, increase sampling cadence, and prepare emergency aeration or sanctuary protection.',
        },
        now,
        15000
      );
    }

    if (params.ph.status !== 'OPTIMAL') {
      this.tryEmit(
        `wq-ph-${params.ph.status}`,
        {
          severity: params.ph.status,
          category: 'water_quality',
          title: `Marine pH Imbalance (${params.ph.value})`,
          zoneName,
          message: `pH shifted to ${params.ph.value} in ${zoneName} (optimal 7.9–8.3).`,
          recommendation:
            'Test for acid runoff or carbon imbalance and monitor calcifying coral/shellfish zones closely.',
        },
        now,
        18000
      );
    }

    if (params.turbidity.status !== 'OPTIMAL') {
      this.tryEmit(
        `wq-turb-${params.turbidity.status}`,
        {
          severity: params.turbidity.status,
          category: 'water_quality',
          title: `High Water Turbidity (${params.turbidity.value} NTU)`,
          zoneName,
          message: `Suspended sediment/plume reached ${params.turbidity.value} NTU in ${zoneName}, reducing light penetration.`,
          recommendation:
            'Trace upstream dredging, stormwater runoff, or algal bloom activity and switch AUV camera to enhanced contrast mode.',
        },
        now,
        18000
      );
    }

    // 2. Marine organism disease detection alerts
    const diseased = detections.filter(
      (d) => d.category === 'organism' && d.severity !== 'healthy'
    );
    if (diseased.length > 0) {
      const sample = diseased[0];
      const sev = diseased.some((d) => d.severity === 'critical') ? 'CRITICAL' : 'WARNING';
      this.tryEmit(
        `cv-disease-${sample.conditionCode}`,
        {
          severity: sev,
          category: 'marine_health',
          title: `Aquatic Disease Detected: ${sample.conditionLabel}`,
          zoneName,
          message: `${sample.label} exhibited ${sample.conditionLabel} (${Math.round(
            sample.confidence * 100
          )}% AI confidence) in ${zoneName}.`,
          recommendation:
            'Dispatch marine veterinary sampling team, isolate affected aquaculture/reef sector if applicable, and track pathogen spread.',
        },
        now,
        14000
      );
    }

    // 3. Coral reef damage & bleaching alerts
    const coralIssues = detections.filter(
      (d) => d.category === 'coral' && d.severity !== 'healthy'
    );
    if (coralIssues.length > 0) {
      const sample = coralIssues[0];
      const sev = sample.severity === 'critical' ? 'CRITICAL' : 'WARNING';
      this.tryEmit(
        `cv-coral-${sample.conditionCode}`,
        {
          severity: sev,
          category: 'coral_reef',
          title: `Coral Reef Threat: ${sample.conditionLabel}`,
          zoneName,
          message: `Visual scan in ${zoneName} identified ${sample.conditionLabel} (${Math.round(
            sample.confidence * 100
          )}% confidence).`,
          recommendation:
            'Mark GPS/zone coordinates for reef restoration, enforce temporary no-anchor/no-touch zone, and prioritize coral nursery intervention.',
        },
        now,
        14000
      );
    }

    // 4. Plastic & pollution alerts
    const pollution = detections.filter((d) => d.category === 'pollution');
    if (pollution.length > 0) {
      const sample = pollution[0];
      const sev = pollution.some((p) => p.severity === 'critical') ? 'CRITICAL' : 'WARNING';
      this.tryEmit(
        `cv-pollution-${sample.conditionCode}`,
        {
          severity: sev,
          category: 'pollution',
          title: `Underwater Pollution: ${sample.label}`,
          zoneName,
          message: `Detected ${pollution.length} pollution item(s) including ${sample.label} in ${zoneName}.`,
          recommendation:
            'Schedule diver or cleanup ROV retrieval mission immediately to prevent entanglement and microplastic breakdown.',
        },
        now,
        12000
      );
    }

    // 5. Multimodal critical ecosystem alert
    if (aiAnalysis.riskLevel === 'CRITICAL') {
      this.tryEmit(
        'ai-critical-ecosystem',
        {
          severity: 'CRITICAL',
          category: 'ecosystem_ai',
          title: `Critical Ecosystem Health Index (${aiAnalysis.ecosystemHealthIndex}/100)`,
          zoneName,
          message: `Combined sensor and vision AI evaluation indicates critical ecosystem stress in ${zoneName}.`,
          recommendation:
            'Escalate immediate marine conservation response bulletin and lock patrol focus onto affected reef sector.',
        },
        now,
        20000
      );
    }

    return this.getSnapshot();
  }

  tryEmit(ruleKey, alertData, nowMs, cooldownMs) {
    const last = this.cooldowns.get(ruleKey) || 0;
    if (nowMs - last < cooldownMs) {
      return null;
    }
    this.cooldowns.set(ruleKey, nowMs);

    const alert = {
      id: `ALT-${String(this.nextId++).padStart(4, '0')}`,
      ruleKey,
      timestamp: new Date(nowMs).toISOString(),
      acknowledged: false,
      ...alertData,
    };
    this.alerts.unshift(alert);
    if (this.alerts.length > 50) {
      this.alerts.length = 50;
    }
    return alert;
  }

  acknowledge(alertId) {
    const found = this.alerts.find((a) => a.id === alertId);
    if (!found) {
      return null;
    }
    found.acknowledged = true;
    found.acknowledgedAt = new Date().toISOString();
    return found;
  }

  acknowledgeAll() {
    const now = new Date().toISOString();
    let count = 0;
    for (const a of this.alerts) {
      if (!a.acknowledged) {
        a.acknowledged = true;
        a.acknowledgedAt = now;
        count += 1;
      }
    }
    return count;
  }

  getSnapshot() {
    const active = this.alerts.filter((a) => !a.acknowledged);
    return {
      totalCount: this.alerts.length,
      activeCount: active.length,
      criticalActiveCount: active.filter((a) => a.severity === 'CRITICAL').length,
      alerts: this.alerts.slice(0, 25),
    };
  }
}
