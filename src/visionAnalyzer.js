import {
  CORAL_CONDITIONS,
  DISEASE_CONDITIONS,
  ORGANISM_CATALOG,
  POLLUTION_TYPES,
} from './config.js';

/**
 * Computer Vision & Image Processing Analyzer for:
 * - Aquatic Organism Health & Disease Detection (Goal 3)
 * - Coral Reef Damage & Bleaching Detection (Goal 4)
 * - Underwater Plastic & Pollution Detection (Goal 5)
 */
export class VisionAnalyzer {
  constructor() {
    this.reset();
  }

  reset() {
    this.frameId = 0;
    this.latestDetections = [];
    this.totals = {
      framesAnalyzed: 0,
      organismsObserved: 0,
      diseasedOrganisms: 0,
      coralPatchesObserved: 0,
      damagedOrBleachedCoral: 0,
      pollutionItemsDetected: 0,
    };
    this.recentIncidents = [];
  }

  /**
   * Produces synchronized CV detections for the active underwater patrol frame.
   */
  analyzePatrolFrame(scenario, zone, sensorSnapshot) {
    this.frameId += 1;
    this.totals.framesAnalyzed += 1;

    const detections = [];
    const rates = scenario.rates;

    // 1. Aquatic organism inspection (1 to 3 organisms in frame)
    const orgCount = 1 + (this.frameId % 3 === 0 ? 2 : 1);
    for (let i = 0; i < orgCount; i++) {
      const speciesEntry = ORGANISM_CATALOG[(this.frameId + i) % ORGANISM_CATALOG.length];
      const stressBoost = sensorSnapshot.current.dissolvedOxygen < 5.0 ? 0.25 : 0;
      const isAbnormal = Math.random() < Math.min(0.95, rates.disease + stressBoost);

      this.totals.organismsObserved += 1;
      let condition = { code: 'HEALTHY', label: speciesEntry.healthyStatus, severity: 'healthy' };
      if (isAbnormal) {
        condition =
          DISEASE_CONDITIONS[Math.floor(Math.random() * DISEASE_CONDITIONS.length)];
        this.totals.diseasedOrganisms += 1;
      }

      detections.push({
        id: `det-org-${this.frameId}-${i}`,
        category: 'organism',
        label: speciesEntry.species,
        conditionCode: condition.code,
        conditionLabel: condition.label,
        severity: condition.severity,
        confidence: Number((0.83 + Math.random() * 0.15).toFixed(2)),
        bbox: {
          x: Number((0.12 + ((i * 0.28 + (this.frameId % 5) * 0.05) % 0.62)).toFixed(2)),
          y: Number((0.22 + ((i * 0.19 + (this.frameId % 4) * 0.07) % 0.42)).toFixed(2)),
          w: 0.16,
          h: 0.13,
        },
      });
    }

    // 2. Coral reef inspection (more prominent in coral zones)
    const isCoralZone =
      zone.id.includes('coral') || zone.id.includes('reef') || this.frameId % 2 === 0;
    if (isCoralZone) {
      this.totals.coralPatchesObserved += 1;
      const thermalBoost = sensorSnapshot.current.temperature > 29.0 ? 0.35 : 0;
      const isStressed = Math.random() < Math.min(0.96, rates.coralStress + thermalBoost);
      const coralCond = isStressed
        ? CORAL_CONDITIONS[1 + Math.floor(Math.random() * (CORAL_CONDITIONS.length - 1))]
        : CORAL_CONDITIONS[0];

      if (coralCond.severity !== 'healthy') {
        this.totals.damagedOrBleachedCoral += 1;
      }

      detections.push({
        id: `det-coral-${this.frameId}`,
        category: 'coral',
        label: `${zone.name} Coral Colony`,
        conditionCode: coralCond.code,
        conditionLabel: coralCond.label,
        severity: coralCond.severity,
        confidence: Number((0.85 + Math.random() * 0.13).toFixed(2)),
        bbox: {
          x: Number((0.15 + ((this.frameId * 0.17) % 0.55)).toFixed(2)),
          y: 0.64,
          w: 0.26,
          h: 0.22,
        },
      });
    }

    // 3. Underwater pollution / plastic detection
    const pollutionTrigger = Math.random() < rates.pollution;
    if (pollutionTrigger) {
      const polCount = rates.pollution > 0.6 ? 2 : 1;
      for (let p = 0; p < polCount; p++) {
        this.totals.pollutionItemsDetected += 1;
        const pol = POLLUTION_TYPES[Math.floor(Math.random() * POLLUTION_TYPES.length)];
        detections.push({
          id: `det-pol-${this.frameId}-${p}`,
          category: 'pollution',
          label: pol.label,
          conditionCode: pol.code,
          conditionLabel: 'Marine Pollution Detected',
          severity: pol.severity,
          confidence: Number((0.81 + Math.random() * 0.17).toFixed(2)),
          bbox: {
            x: Number((0.18 + ((p * 0.36 + (this.frameId % 7) * 0.06) % 0.6)).toFixed(2)),
            y: Number((0.35 + ((p * 0.24) % 0.4)).toFixed(2)),
            w: 0.14,
            h: 0.14,
          },
        });
      }
    }

    this.latestDetections = detections;

    // Log notable abnormal incidents
    const abnormal = detections.filter((d) => d.severity !== 'healthy');
    for (const item of abnormal) {
      this.recentIncidents.unshift({
        id: item.id,
        timestamp: new Date().toISOString(),
        zoneName: zone.name,
        category: item.category,
        label: item.label,
        conditionLabel: item.conditionLabel,
        severity: item.severity,
        confidence: item.confidence,
      });
    }
    if (this.recentIncidents.length > 30) {
      this.recentIncidents.length = 30;
    }

    return this.getSnapshot();
  }

  /**
   * Performs real diagnostic classification on pixel-level features extracted from
   * an uploaded or captured underwater image.
   */
  analyzeUploadedImage(payload) {
    const {
      fileName = 'underwater-sample.png',
      width = 640,
      height = 480,
      metrics = {},
    } = payload || {};

    const bleachingRatio = clamp01(Number(metrics.bleachingRatio ?? 0));
    const lesionRedRatio = clamp01(Number(metrics.lesionRedRatio ?? 0));
    const plasticEdgeRatio = clamp01(Number(metrics.plasticEdgeRatio ?? 0));
    const turbidityIndex = clamp01(Number(metrics.turbidityIndex ?? 0));
    const greenCastRatio = clamp01(Number(metrics.greenCastRatio ?? 0));
    const hotspots = Array.isArray(metrics.hotspots) ? metrics.hotspots : [];

    const findings = [];

    if (bleachingRatio >= 0.14) {
      findings.push({
        category: 'coral',
        condition: bleachingRatio >= 0.3 ? 'Severe Coral Bleaching Indicators' : 'Partial Coral Discoloration / Bleaching',
        severity: bleachingRatio >= 0.3 ? 'critical' : 'warning',
        confidence: Number(Math.min(0.97, 0.72 + bleachingRatio * 0.65).toFixed(2)),
        evidence: `${(bleachingRatio * 100).toFixed(1)}% high-luminance low-saturation reef surface detected.`,
      });
    }

    if (lesionRedRatio >= 0.045) {
      findings.push({
        category: 'organism',
        condition: lesionRedRatio >= 0.12 ? 'Severe Hemorrhagic / Dermal Lesion Clusters' : 'Localized Organism Abnormality / Fin Stress',
        severity: lesionRedRatio >= 0.12 ? 'critical' : 'warning',
        confidence: Number(Math.min(0.95, 0.7 + lesionRedRatio * 1.4).toFixed(2)),
        evidence: `${(lesionRedRatio * 100).toFixed(1)}% anomalous crimson/ulcerated tissue signature detected.`,
      });
    }

    if (plasticEdgeRatio >= 0.06) {
      findings.push({
        category: 'pollution',
        condition: plasticEdgeRatio >= 0.16 ? 'Heavy Synthetic Plastic / Debris Accumulation' : 'Possible Underwater Plastic Waste',
        severity: plasticEdgeRatio >= 0.16 ? 'critical' : 'warning',
        confidence: Number(Math.min(0.94, 0.68 + plasticEdgeRatio * 1.1).toFixed(2)),
        evidence: `${(plasticEdgeRatio * 100).toFixed(1)}% high-contrast artificial polymer/edge signature detected.`,
      });
    }

    if (turbidityIndex >= 0.42 || greenCastRatio >= 0.45) {
      findings.push({
        category: 'water_clarity',
        condition: 'Elevated Optical Turbidity / Algal Plume',
        severity: turbidityIndex >= 0.65 ? 'critical' : 'warning',
        confidence: Number(Math.min(0.93, 0.65 + turbidityIndex * 0.4).toFixed(2)),
        evidence: `Optical backscatter index ${(turbidityIndex * 100).toFixed(0)}%, green-cast ${(greenCastRatio * 100).toFixed(0)}%.`,
      });
    }

    if (findings.length === 0) {
      findings.push({
        category: 'ecosystem',
        condition: 'Healthy Marine Visual Signature',
        severity: 'healthy',
        confidence: 0.91,
        evidence: 'Balanced blue-cyan underwater illumination with minimal bleaching, lesion, or polymer anomalies.',
      });
    }

    const penalty =
      bleachingRatio * 48 +
      lesionRedRatio * 65 +
      plasticEdgeRatio * 55 +
      turbidityIndex * 24;
    const visualHealthScore = Math.max(8, Math.min(100, Math.round(100 - penalty)));

    return {
      fileName,
      resolution: `${width}x${height}`,
      analyzedAt: new Date().toISOString(),
      visualHealthScore,
      metrics: {
        bleachingPct: Number((bleachingRatio * 100).toFixed(1)),
        lesionPct: Number((lesionRedRatio * 100).toFixed(1)),
        plasticPct: Number((plasticEdgeRatio * 100).toFixed(1)),
        turbidityPct: Number((turbidityIndex * 100).toFixed(1)),
      },
      findings,
      hotspots: hotspots.slice(0, 8),
    };
  }

  getSnapshot() {
    const abnormalCount = this.latestDetections.filter((d) => d.severity !== 'healthy').length;
    return {
      frameId: this.frameId,
      detections: this.latestDetections,
      frameSummary: {
        totalObjects: this.latestDetections.length,
        abnormalObjects: abnormalCount,
        organismsInFrame: this.latestDetections.filter((d) => d.category === 'organism').length,
        coralInFrame: this.latestDetections.filter((d) => d.category === 'coral').length,
        pollutionInFrame: this.latestDetections.filter((d) => d.category === 'pollution').length,
      },
      totals: { ...this.totals },
      recentIncidents: this.recentIncidents.slice(0, 12),
    };
  }
}

function clamp01(n) {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}
