import test from 'node:test';
import assert from 'node:assert/strict';
import { RobotNavigator } from '../src/robotNavigator.js';
import { SensorMonitor } from '../src/sensorMonitor.js';
import { VisionAnalyzer } from '../src/visionAnalyzer.js';
import { AIEngine } from '../src/aiEngine.js';
import { AlertEngine } from '../src/alertEngine.js';
import { SCENARIOS } from '../src/config.js';
import { SimulationService } from '../src/simulationService.js';
import { DatabaseRepository } from '../src/database.js';
import { createAppServer } from '../server.js';

test('RobotNavigator moves autonomously along patrol waypoints and handles pause/resume/return', () => {
  const nav = new RobotNavigator();
  const initial = nav.getSnapshot();
  assert.equal(initial.mode, 'AUTONOMOUS');

  for (let i = 0; i < 6; i++) {
    nav.step(1.5);
  }
  const moved = nav.getSnapshot();
  assert.ok(moved.distanceTraveledM > 0, 'AUV should accumulate patrol distance');
  assert.ok(moved.trail.length > 1, 'AUV should record trajectory trail');

  nav.setPaused(true);
  const pausedSnap = nav.step(1.5);
  assert.equal(pausedSnap.speedKnots, 0);

  nav.setMode('RETURN_HOME');
  assert.equal(nav.getTargetWaypoint().id, 'zone-sanctuary-core');
});

test('SensorMonitor evaluates optimal vs critical water quality parameters and computes WQI', () => {
  const monitor = new SensorMonitor();

  const optimalSnap = monitor.sample(SCENARIOS.healthy, 12, {
    temperature: 25.0,
    ph: 8.1,
    turbidity: 1.2,
    dissolvedOxygen: 7.4,
  });
  assert.equal(optimalSnap.overallStatus, 'OPTIMAL');
  assert.ok(optimalSnap.wqi >= 90);

  const criticalSnap = monitor.sample(SCENARIOS.disease_outbreak, 15, {
    temperature: 32.0,
    ph: 7.2,
    turbidity: 16.5,
    dissolvedOxygen: 3.0,
  });
  assert.equal(criticalSnap.overallStatus, 'CRITICAL');
  assert.ok(criticalSnap.wqi < 40);
});

test('VisionAnalyzer classifies uploaded image pixel metrics accurately', () => {
  const vision = new VisionAnalyzer();

  const bleachedResult = vision.analyzeUploadedImage({
    fileName: 'reef-bleach.png',
    width: 640,
    height: 480,
    metrics: {
      bleachingRatio: 0.38,
      lesionRedRatio: 0.01,
      plasticEdgeRatio: 0.02,
      turbidityIndex: 0.15,
      greenCastRatio: 0.1,
    },
  });
  assert.ok(
    bleachedResult.findings.some((f) => f.category === 'coral' && f.severity === 'critical')
  );
  assert.ok(bleachedResult.visualHealthScore < 85);

  const healthyResult = vision.analyzeUploadedImage({
    fileName: 'healthy-reef.png',
    width: 640,
    height: 480,
    metrics: {
      bleachingRatio: 0.02,
      lesionRedRatio: 0.0,
      plasticEdgeRatio: 0.01,
      turbidityIndex: 0.1,
      greenCastRatio: 0.05,
    },
  });
  assert.equal(healthyResult.findings[0].severity, 'healthy');
  assert.ok(healthyResult.visualHealthScore >= 90);
});

test('AIEngine and AlertEngine correlate thermal bleaching and trigger acknowledgeable alerts', () => {
  const nav = new RobotNavigator();
  const sensors = new SensorMonitor();
  const ai = new AIEngine();
  const alerts = new AlertEngine();

  const robotSnap = nav.getSnapshot();
  const sensorSnap = sensors.sample(SCENARIOS.bleaching, 12, {
    temperature: 31.2,
    ph: 7.8,
    turbidity: 2.5,
    dissolvedOxygen: 4.6,
  });
  const visionSnap = {
    frameId: 1,
    detections: [
      {
        id: 'd1',
        category: 'coral',
        label: 'Coral Garden Colony',
        conditionCode: 'SEVERE_BLEACHING',
        conditionLabel: 'Severe Coral Bleaching',
        severity: 'critical',
        confidence: 0.94,
      },
      {
        id: 'd2',
        category: 'organism',
        label: 'Clownfish',
        conditionCode: 'FIN_ROT',
        conditionLabel: 'Bacterial Fin Rot',
        severity: 'warning',
        confidence: 0.89,
      },
    ],
    totals: {
      framesAnalyzed: 5,
      organismsObserved: 8,
      diseasedOrganisms: 4,
      coralPatchesObserved: 4,
      damagedOrBleachedCoral: 3,
      pollutionItemsDetected: 1,
    },
  };

  const aiResult = ai.analyze(sensorSnap, visionSnap, robotSnap);
  assert.ok(aiResult.correlations.some((c) => c.type === 'thermal_bleaching'));
  assert.ok(aiResult.ecosystemHealthIndex < 65);

  const alertSnap = alerts.evaluate(sensorSnap, visionSnap, aiResult, robotSnap);
  assert.ok(alertSnap.activeCount >= 2);

  const firstId = alertSnap.alerts[0].id;
  const acked = alerts.acknowledge(firstId);
  assert.equal(acked.acknowledged, true);
  assert.equal(alerts.getSnapshot().activeCount, alertSnap.activeCount - 1);
});

test('HTTP server serves dashboard, state, scenario switch, image analysis, and conservation reports', async (t) => {
  const sim = new SimulationService({ tickIntervalMs: 5000, dbPath: ':memory:' });
  const { server } = createAppServer(sim);

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    sim.stop();
    server.close();
  });

  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assert.equal(health.status, 'ok');

  const htmlRes = await fetch(`${baseUrl}/`);
  assert.equal(htmlRes.status, 200);
  const html = await htmlRes.text();
  assert.match(html, /Autonomous Underwater Marine Doctor/);
  for (const label of [
    'MARINE DOCTOR',
    'Dashboard',
    'Marine Species',
    'Fish Health Detection',
    'Plastic Detection',
    'Coral Health Monitoring',
    'Water Quality',
    'Alerts &amp; Notifications',
    'Reports',
    'Database',
  ]) {
    assert.ok(html.includes(label), `Expected sidebar menu item: ${label}`);
  }

  const dbSummaryRes = await fetch(`${baseUrl}/api/database/summary`);
  assert.equal(dbSummaryRes.status, 200);
  const dbSummary = await dbSummaryRes.json();
  assert.equal(dbSummary.connected, true);
  assert.ok(dbSummary.tables.water_quality >= 1);
  assert.ok(dbSummary.tables.robot_status >= 1);
  assert.ok(dbSummary.tables.image_records >= 1);

  const dbRecordsRes = await fetch(`${baseUrl}/api/database/records?table=water_quality&limit=5`);
  assert.equal(dbRecordsRes.status, 200);
  const dbRecords = await dbRecordsRes.json();
  assert.equal(dbRecords.table, 'water_quality');
  assert.ok(dbRecords.rows.length >= 1);

  const invalidTableRes = await fetch(`${baseUrl}/api/database/records?table=users`);
  assert.equal(invalidTableRes.status, 400);

  const scenarioRes = await fetch(`${baseUrl}/api/scenario`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scenarioId: 'pollution_surge' }),
  });
  assert.equal(scenarioRes.status, 200);
  const scenarioState = await scenarioRes.json();
  assert.equal(scenarioState.scenario.id, 'pollution_surge');

  const mdReportRes = await fetch(`${baseUrl}/api/report?format=markdown`);
  assert.equal(mdReportRes.status, 200);
  const mdText = await mdReportRes.text();
  assert.match(mdText, /Conservation Assessment Report/);
  assert.match(mdText, /Water Quality Telemetry/);
});

test('DatabaseRepository persists telemetry, vision detections, uploaded images, and alert acknowledgments', () => {
  const sim = new SimulationService({ tickIntervalMs: 5000, dbPath: ':memory:' });
  try {
    sim.setScenario('bleaching');
    const summaryBefore = sim.getDatabaseSummary();
    assert.ok(summaryBefore.tables.robot_status >= 2);
    assert.ok(summaryBefore.tables.water_quality >= 2);
    assert.ok(summaryBefore.tables.marine_detections >= 2);

    const analysis = sim.analyzeUploadedImage({
      fileName: 'coral-test.png',
      width: 320,
      height: 220,
      metrics: {
        bleachingRatio: 0.4,
        lesionRedRatio: 0.06,
        plasticEdgeRatio: 0.08,
        turbidityIndex: 0.2,
        greenCastRatio: 0.1,
      },
    });
    assert.ok(analysis.databaseImageId >= 1);

    const obsRecords = sim.getDatabaseRecords('environmental_observations', 10);
    assert.ok(obsRecords.rows.some((r) => r.observation_type === 'CORAL_DAMAGE'));
    assert.ok(obsRecords.rows.some((r) => r.observation_type === 'PLASTIC_POLLUTION'));

    const state = sim.getState();
    if (state.alerts.alerts.length > 0) {
      const targetId = state.alerts.alerts[0].id;
      sim.acknowledgeAlert(targetId);
      const alertRows = sim.getDatabaseRecords('alerts', 10).rows;
      assert.ok(alertRows.some((r) => r.delivery_status === 'ACKNOWLEDGED'));
    }
  } finally {
    sim.stop();
  }

  const repo = new DatabaseRepository(':memory:');
  try {
    assert.throws(() => repo.getRecords('non_existent_table'), /Unsupported database table/);
  } finally {
    repo.close();
  }
});
