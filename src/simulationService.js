import { SCENARIOS } from './config.js';
import { RobotNavigator } from './robotNavigator.js';
import { SensorMonitor } from './sensorMonitor.js';
import { VisionAnalyzer } from './visionAnalyzer.js';
import { AIEngine } from './aiEngine.js';
import { AlertEngine } from './alertEngine.js';
import { ConservationReporter } from './conservationReporter.js';
import { DatabaseRepository, sqliteTimestamp } from './database.js';

/**
 * Central orchestrator for the Autonomous Underwater Marine Doctor system.
 */
export class SimulationService {
  constructor({ tickIntervalMs = 1500, dbPath } = {}) {
    this.tickIntervalMs = tickIntervalMs;
    this.db = new DatabaseRepository(dbPath);
    this.robot = new RobotNavigator();
    this.sensors = new SensorMonitor();
    this.vision = new VisionAnalyzer();
    this.ai = new AIEngine();
    this.alerts = new AlertEngine();
    this.reporter = new ConservationReporter();

    this.scenario = SCENARIOS.healthy;
    this.subscribers = new Set();
    this.timer = null;
    this.persistedAlertIds = new Set();

    // Seed initial state immediately so first API request is complete
    this.latestState = this.tick();
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      this.tick();
    }, this.tickIntervalMs);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.db.close();
  }

  tick(overrideSensorReading = null) {
    const robotSnapshot = this.robot.step(this.tickIntervalMs / 1000);
    const sensorSnapshot = this.sensors.sample(
      this.scenario,
      robotSnapshot.depthM,
      overrideSensorReading
    );
    const visionSnapshot = this.vision.analyzePatrolFrame(
      this.scenario,
      robotSnapshot.currentZone,
      sensorSnapshot
    );
    const aiAnalysis = this.ai.analyze(sensorSnapshot, visionSnapshot, robotSnapshot);
    const alertSnapshot = this.alerts.evaluate(
      sensorSnapshot,
      visionSnapshot,
      aiAnalysis,
      robotSnapshot
    );

    const newAlerts = this.alerts.alerts.filter((a) => !this.persistedAlertIds.has(a.id));
    for (const a of newAlerts) {
      this.persistedAlertIds.add(a.id);
    }

    this.db.recordTick(this.scenario, robotSnapshot, sensorSnapshot, visionSnapshot, newAlerts);
    const dbSummary = this.db.getSummary();

    this.latestState = {
      timestamp: new Date().toISOString(),
      scenario: {
        id: this.scenario.id,
        name: this.scenario.name,
        description: this.scenario.description,
      },
      scenariosAvailable: Object.values(SCENARIOS).map((s) => ({
        id: s.id,
        name: s.name,
        description: s.description,
      })),
      robot: robotSnapshot,
      sensors: sensorSnapshot,
      vision: visionSnapshot,
      aiAnalysis,
      alerts: alertSnapshot,
      database: dbSummary,
    };

    for (const listener of this.subscribers) {
      try {
        listener(this.latestState);
      } catch {
        this.subscribers.delete(listener);
      }
    }

    return this.latestState;
  }

  getState() {
    return this.latestState;
  }

  subscribe(listener) {
    this.subscribers.add(listener);
    return () => this.subscribers.delete(listener);
  }

  setScenario(scenarioId) {
    const next = SCENARIOS[scenarioId];
    if (!next) {
      throw new Error(`Unknown scenario: ${scenarioId}`);
    }
    this.scenario = next;
    return this.tick();
  }

  applyControl(action, payload = {}) {
    switch (action) {
      case 'set_mode':
        this.robot.setMode(payload.mode);
        break;
      case 'pause':
        this.robot.setPaused(true);
        break;
      case 'resume':
        this.robot.setPaused(false);
        break;
      case 'jump_zone':
        this.robot.jumpToZone(payload.zoneId);
        break;
      case 'reset_mission':
        this.robot.reset();
        this.sensors.reset();
        this.vision.reset();
        this.alerts.reset();
        this.persistedAlertIds.clear();
        this.scenario = SCENARIOS.healthy;
        break;
      default:
        throw new Error(`Unsupported control action: ${action}`);
    }
    return this.tick();
  }

  acknowledgeAlert(alertId) {
    if (alertId === 'ALL') {
      const count = this.alerts.acknowledgeAll();
      this.db.acknowledgeAllAlerts(sqliteTimestamp());
      this.latestState = {
        ...this.latestState,
        alerts: this.alerts.getSnapshot(),
        database: this.db.getSummary(),
      };
      this.broadcastCurrent();
      return { acknowledgedCount: count };
    }
    const updated = this.alerts.acknowledge(alertId);
    if (!updated) {
      return null;
    }
    this.db.acknowledgeAlert(alertId, sqliteTimestamp());
    this.latestState = {
      ...this.latestState,
      alerts: this.alerts.getSnapshot(),
      database: this.db.getSummary(),
    };
    this.broadcastCurrent();
    return updated;
  }

  analyzeUploadedImage(payload) {
    const analysis = this.vision.analyzeUploadedImage(payload);
    const persisted = this.db.recordUploadedImage(payload, analysis, this.latestState?.robot);
    analysis.databaseImageId = persisted.imageId;
    this.latestState = {
      ...this.latestState,
      database: this.db.getSummary(),
    };
    return analysis;
  }

  getDatabaseSummary() {
    return this.db.getSummary();
  }

  getDatabaseRecords(tableName, limit = 25) {
    return this.db.getRecords(tableName, limit);
  }

  generateReport(format = 'json') {
    if (format === 'markdown' || format === 'md') {
      return {
        contentType: 'text/markdown; charset=utf-8',
        filename: `marine-conservation-report-${Date.now()}.md`,
        body: this.reporter.buildMarkdownReport(this.latestState),
      };
    }
    return {
      contentType: 'application/json; charset=utf-8',
      filename: `marine-conservation-report-${Date.now()}.json`,
      body: JSON.stringify(this.reporter.buildJsonReport(this.latestState), null, 2),
    };
  }

  broadcastCurrent() {
    for (const listener of this.subscribers) {
      try {
        listener(this.latestState);
      } catch {
        this.subscribers.delete(listener);
      }
    }
  }
}
