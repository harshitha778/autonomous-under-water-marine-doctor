/**
 * Multimodal AI-Based Analysis Engine (Goal 6)
 * Fuses Water Quality Telemetry with Computer Vision Detections to compute:
 * - Marine Ecosystem Health Index (0-100)
 * - Ecological Risk Level (LOW | MODERATE | HIGH | CRITICAL)
 * - Cross-domain Root Cause Correlations & Early Warnings
 */
export class AIEngine {
  analyze(sensorSnapshot, visionSnapshot, robotSnapshot) {
    const wqi = sensorSnapshot.wqi;
    const detections = visionSnapshot.detections || [];
    const totals = visionSnapshot.totals;

    const diseasedInFrame = detections.filter(
      (d) => d.category === 'organism' && d.severity !== 'healthy'
    ).length;
    const coralIssuesInFrame = detections.filter(
      (d) => d.category === 'coral' && d.severity !== 'healthy'
    ).length;
    const pollutionInFrame = detections.filter((d) => d.category === 'pollution').length;

    // Rolling cumulative health penalties smoothed with current frame evidence
    const diseaseRate =
      totals.organismsObserved > 0
        ? totals.diseasedOrganisms / totals.organismsObserved
        : 0;
    const coralIssueRate =
      totals.coralPatchesObserved > 0
        ? totals.damagedOrBleachedCoral / totals.coralPatchesObserved
        : 0;
    const pollutionRate =
      totals.framesAnalyzed > 0
        ? Math.min(1, totals.pollutionItemsDetected / Math.max(1, totals.framesAnalyzed))
        : 0;

    const visionScore = Math.max(
      10,
      Math.round(
        100 -
          (diseaseRate * 38 +
            coralIssueRate * 34 +
            pollutionRate * 28 +
            diseasedInFrame * 5 +
            coralIssuesInFrame * 5 +
            pollutionInFrame * 4)
      )
    );

    const ecosystemHealthIndex = Math.max(
      5,
      Math.min(100, Math.round(wqi * 0.52 + visionScore * 0.48))
    );

    let riskLevel = 'LOW';
    if (ecosystemHealthIndex < 45) {
      riskLevel = 'CRITICAL';
    } else if (ecosystemHealthIndex < 65) {
      riskLevel = 'HIGH';
    } else if (ecosystemHealthIndex < 82) {
      riskLevel = 'MODERATE';
    }

    const correlations = this.deriveCorrelations(
      sensorSnapshot.current,
      detections,
      robotSnapshot.currentZone
    );

    return {
      ecosystemHealthIndex,
      waterQualityIndex: wqi,
      visualEcologyScore: visionScore,
      riskLevel,
      correlations,
      metrics: {
        diseasePrevalencePct: Number((diseaseRate * 100).toFixed(1)),
        coralStressPct: Number((coralIssueRate * 100).toFixed(1)),
        pollutionDensityPct: Number((pollutionRate * 100).toFixed(1)),
      },
      evaluatedAt: new Date().toISOString(),
    };
  }

  deriveCorrelations(water, detections, zone) {
    const insights = [];
    const hasBleaching = detections.some(
      (d) => d.category === 'coral' && d.conditionCode.includes('BLEACHING')
    );
    const hasDisease = detections.some(
      (d) => d.category === 'organism' && d.severity !== 'healthy'
    );
    const hasPollution = detections.some((d) => d.category === 'pollution');

    if (water.temperature >= 29.0 && hasBleaching) {
      insights.push({
        type: 'thermal_bleaching',
        severity: 'critical',
        summary: `Thermal stress (${water.temperature}°C) strongly correlates with active coral bleaching in ${zone.name}.`,
      });
    }

    if (water.dissolvedOxygen <= 5.0 && hasDisease) {
      insights.push({
        type: 'hypoxic_disease',
        severity: 'critical',
        summary: `Low dissolved oxygen (${water.dissolvedOxygen} mg/L) is amplifying respiratory & pathogen vulnerability in aquatic fauna.`,
      });
    }

    if (water.turbidity >= 6.5 && hasPollution) {
      insights.push({
        type: 'runoff_pollution',
        severity: 'warning',
        summary: `Elevated turbidity (${water.turbidity} NTU) co-occurs with plastic debris influx, indicating coastal runoff or dumping.`,
      });
    }

    if (water.ph <= 7.75) {
      insights.push({
        type: 'acidification',
        severity: 'warning',
        summary: `Decreased pH (${water.ph}) threatens reef calcification and larval shell development.`,
      });
    }

    if (insights.length === 0) {
      insights.push({
        type: 'nominal',
        severity: 'healthy',
        summary: `Multimodal telemetry in ${zone.name} confirms balanced physicochemical water quality and stable biodiversity.`,
      });
    }

    return insights;
  }
}
