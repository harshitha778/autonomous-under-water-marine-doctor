/**
 * Marine Conservation Assessment Report Generator (Goal 9)
 * Compiles telemetry, AI diagnostics, incidents, and conservation actions
 * into structured JSON and exportable Markdown reports.
 */
export class ConservationReporter {
  buildJsonReport(state) {
    const { scenario, robot, sensors, vision, aiAnalysis, alerts } = state;
    const activeAlerts = alerts.alerts.filter((a) => !a.acknowledged);

    const priorityActions = [];
    if (aiAnalysis.metrics.coralStressPct > 20) {
      priorityActions.push(
        'Deploy shading/nursery stabilization and establish temporary thermal-stress protection around impacted coral zones.'
      );
    }
    if (aiAnalysis.metrics.diseasePrevalencePct > 15) {
      priorityActions.push(
        'Collect biological swabs and isolate pathogen hotspots detected in reef fish populations.'
      );
    }
    if (vision.totals.pollutionItemsDetected > 0) {
      priorityActions.push(
        `Dispatch marine debris recovery divers to retrieve ${vision.totals.pollutionItemsDetected} logged plastic/ghost-net items.`
      );
    }
    if (sensors.parameters.dissolvedOxygen.status !== 'OPTIMAL') {
      priorityActions.push(
        'Audit coastal nutrient runoff and monitor dissolved oxygen recovery across deep channels.'
      );
    }
    if (priorityActions.length === 0) {
      priorityActions.push(
        'Maintain autonomous baseline patrol cadence and archive healthy ecological reference metrics.'
      );
    }

    return {
      reportTitle: 'Autonomous Underwater Marine Doctor — Conservation Assessment Report',
      generatedAt: new Date().toISOString(),
      missionScenario: scenario.name,
      patrolSummary: {
        auvMode: robot.mode,
        currentZone: robot.currentZone.name,
        depthM: robot.depthM,
        distanceTraveledM: robot.distanceTraveledM,
        obstaclesAvoided: robot.obstacleAvoidedCount,
        batteryPct: robot.batteryPct,
      },
      ecosystemAssessment: {
        ecosystemHealthIndex: aiAnalysis.ecosystemHealthIndex,
        waterQualityIndex: aiAnalysis.waterQualityIndex,
        visualEcologyScore: aiAnalysis.visualEcologyScore,
        riskLevel: aiAnalysis.riskLevel,
        correlations: aiAnalysis.correlations,
      },
      waterQuality: {
        temperatureC: sensors.current.temperature,
        ph: sensors.current.ph,
        turbidityNTU: sensors.current.turbidity,
        dissolvedOxygenMgL: sensors.current.dissolvedOxygen,
        overallStatus: sensors.overallStatus,
      },
      visionSummary: vision.totals,
      activeAlertCount: activeAlerts.length,
      recentAlerts: alerts.alerts.slice(0, 10),
      conservationRecommendations: priorityActions,
    };
  }

  buildMarkdownReport(state) {
    const r = this.buildJsonReport(state);
    const lines = [
      `# ${r.reportTitle}`,
      ``,
      `- **Generated:** ${r.generatedAt}`,
      `- **Active Scenario:** ${r.missionScenario}`,
      `- **Current Zone:** ${r.patrolSummary.currentZone} (${r.patrolSummary.depthM} m depth)`,
      `- **AUV Mode:** ${r.patrolSummary.auvMode} | **Distance Patrolled:** ${r.patrolSummary.distanceTraveledM} m | **Obstacles Avoided:** ${r.patrolSummary.obstaclesAvoided}`,
      ``,
      `## 1. Ecosystem Health & AI Assessment`,
      `- **Marine Ecosystem Health Index:** ${r.ecosystemAssessment.ecosystemHealthIndex} / 100`,
      `- **Water Quality Index (WQI):** ${r.ecosystemAssessment.waterQualityIndex} / 100`,
      `- **Visual Ecology Score:** ${r.ecosystemAssessment.visualEcologyScore} / 100`,
      `- **Ecological Risk Level:** **${r.ecosystemAssessment.riskLevel}**`,
      ``,
      `### AI Root-Cause Correlations`,
      ...r.ecosystemAssessment.correlations.map(
        (c) => `- **[${c.severity.toUpperCase()}]** ${c.summary}`
      ),
      ``,
      `## 2. Water Quality Telemetry (${r.waterQuality.overallStatus})`,
      `| Parameter | Reading |`,
      `| --- | --- |`,
      `| Temperature | ${r.waterQuality.temperatureC} °C |`,
      `| pH Level | ${r.waterQuality.ph} |`,
      `| Turbidity | ${r.waterQuality.turbidityNTU} NTU |`,
      `| Dissolved Oxygen | ${r.waterQuality.dissolvedOxygenMgL} mg/L |`,
      ``,
      `## 3. Computer Vision Ecological Totals`,
      `- **Frames Analyzed:** ${r.visionSummary.framesAnalyzed}`,
      `- **Organisms Observed:** ${r.visionSummary.organismsObserved} (**Diseased/Abnormal:** ${r.visionSummary.diseasedOrganisms})`,
      `- **Coral Patches Observed:** ${r.visionSummary.coralPatchesObserved} (**Damaged/Bleached:** ${r.visionSummary.damagedOrBleachedCoral})`,
      `- **Pollution Items Detected:** ${r.visionSummary.pollutionItemsDetected}`,
      ``,
      `## 4. Conservation Recommendations`,
      ...r.conservationRecommendations.map((rec, i) => `${i + 1}. ${rec}`),
      ``,
      `## 5. Recent Alerts (${r.activeAlertCount} Active)`,
      ...(r.recentAlerts.length
        ? r.recentAlerts.map(
            (a) =>
              `- **${a.id} [${a.severity}]** (${a.zoneName}) — ${a.title}: ${a.recommendation}`
          )
        : ['- No alerts recorded yet.']),
      ``,
    ];
    return lines.join('\n');
  }
}
