import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

export const DEFAULT_DB_PATH = path.join(
  ROOT_DIR,
  'database',
  'Autonomous_Underwater_Marine_Doctor.db'
);
export const SCHEMA_PATH = path.join(
  ROOT_DIR,
  'database',
  'Autonomous_Underwater_Marine_Doctor_schema.sql'
);

export const DB_TABLES = {
  robot_status: 'status_id',
  water_quality: 'reading_id',
  image_records: 'image_id',
  marine_detections: 'detection_id',
  environmental_observations: 'observation_id',
  alerts: 'alert_id',
  sensor_registry: 'sensor_id',
};

const FALLBACK_SCHEMA_SQL = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS robot_status (
    status_id INTEGER PRIMARY KEY AUTOINCREMENT,
    recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    robot_name TEXT DEFAULT 'Marine Doctor',
    operating_mode TEXT CHECK (operating_mode IN ('MANUAL','AUTONOMOUS','STANDBY','ERROR')),
    latitude REAL,
    longitude REAL,
    depth_m REAL CHECK (depth_m IS NULL OR depth_m >= 0),
    battery_percent REAL CHECK (battery_percent IS NULL OR (battery_percent >= 0 AND battery_percent <= 100)),
    movement_status TEXT,
    notes TEXT
);
CREATE TABLE IF NOT EXISTS water_quality (
    reading_id INTEGER PRIMARY KEY AUTOINCREMENT,
    recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    temperature_c REAL,
    ph REAL CHECK (ph IS NULL OR (ph >= 0 AND ph <= 14)),
    dissolved_oxygen_mg_l REAL,
    turbidity_ntu REAL,
    salinity_ppt REAL,
    sensor_id TEXT,
    location_label TEXT
);
CREATE TABLE IF NOT EXISTS image_records (
    image_id INTEGER PRIMARY KEY AUTOINCREMENT,
    captured_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    file_path TEXT NOT NULL,
    latitude REAL,
    longitude REAL,
    depth_m REAL,
    camera_id TEXT,
    image_notes TEXT
);
CREATE TABLE IF NOT EXISTS marine_detections (
    detection_id INTEGER PRIMARY KEY AUTOINCREMENT,
    image_id INTEGER,
    detected_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    object_class TEXT NOT NULL,
    confidence REAL CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
    health_status TEXT CHECK (health_status IS NULL OR health_status IN ('NORMAL','ABNORMAL','UNKNOWN')),
    observation TEXT,
    model_name TEXT,
    FOREIGN KEY (image_id) REFERENCES image_records(image_id) ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS environmental_observations (
    observation_id INTEGER PRIMARY KEY AUTOINCREMENT,
    image_id INTEGER,
    observed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    observation_type TEXT NOT NULL CHECK (observation_type IN ('CORAL_DAMAGE','PLASTIC_POLLUTION','OTHER_ABNORMALITY')),
    severity TEXT CHECK (severity IS NULL OR severity IN ('LOW','MEDIUM','HIGH','CRITICAL')),
    confidence REAL CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
    description TEXT,
    latitude REAL,
    longitude REAL,
    FOREIGN KEY (image_id) REFERENCES image_records(image_id) ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS alerts (
    alert_id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    alert_type TEXT NOT NULL,
    severity TEXT NOT NULL CHECK (severity IN ('INFO','WARNING','HIGH','CRITICAL')),
    message TEXT NOT NULL,
    related_table TEXT,
    related_record_id INTEGER,
    delivery_status TEXT DEFAULT 'PENDING' CHECK (delivery_status IN ('PENDING','SENT','FAILED','ACKNOWLEDGED')),
    acknowledged_at TEXT
);
CREATE TABLE IF NOT EXISTS sensor_registry (
    sensor_id TEXT PRIMARY KEY,
    sensor_name TEXT NOT NULL,
    measurement_type TEXT NOT NULL,
    unit TEXT,
    installation_location TEXT,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1))
);
CREATE INDEX IF NOT EXISTS idx_water_quality_recorded_at ON water_quality(recorded_at);
CREATE INDEX IF NOT EXISTS idx_detections_detected_at ON marine_detections(detected_at);
CREATE INDEX IF NOT EXISTS idx_observations_observed_at ON environmental_observations(observed_at);
CREATE INDEX IF NOT EXISTS idx_alerts_created_at ON alerts(created_at);
`;

export function sqliteTimestamp(date = new Date()) {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

function clamp01(val) {
  const n = Number(val);
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

function mapPositionToCoords(pos) {
  const x = Number(pos?.x ?? 50);
  const y = Number(pos?.y ?? 50);
  return {
    lat: Number((13.0827 + (y - 50) * 0.0005).toFixed(6)),
    lon: Number((80.2707 + (x - 50) * 0.0005).toFixed(6)),
  };
}

function mapSeverityObs(sev) {
  const s = String(sev || '').toLowerCase();
  if (s === 'critical') return 'CRITICAL';
  if (s === 'high') return 'HIGH';
  if (s === 'warning') return 'MEDIUM';
  return 'LOW';
}

function mapSeverityAlert(sev) {
  const s = String(sev || '').toUpperCase();
  if (s === 'INFO' || s === 'WARNING' || s === 'HIGH' || s === 'CRITICAL') {
    return s;
  }
  return 'WARNING';
}

/**
 * SQLite persistence repository backed by Autonomous_Underwater_Marine_Doctor.db.
 */
export class DatabaseRepository {
  constructor(dbPath = process.env.MARINE_DB_PATH || DEFAULT_DB_PATH) {
    this.dbPath = String(dbPath);
    this.isMemory = this.dbPath === ':memory:';
    this.closed = false;
    this.alertRowMap = new Map();

    if (!this.isMemory) {
      fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    }

    this.db = new DatabaseSync(this.dbPath);
    this.initialize();
  }

  initialize() {
    this.db.exec('PRAGMA foreign_keys = ON;');
    if (!this.isMemory) {
      this.db.exec('PRAGMA journal_mode = WAL;');
    }
    const schemaSql = fs.existsSync(SCHEMA_PATH)
      ? fs.readFileSync(SCHEMA_PATH, 'utf8')
      : FALLBACK_SCHEMA_SQL;
    this.db.exec(schemaSql);

    this.db
      .prepare(
        `INSERT OR IGNORE INTO sensor_registry
          (sensor_id, sensor_name, measurement_type, unit, installation_location, is_active)
         VALUES
          ('WQ-001', 'Water Quality Sensor (sample)', 'MULTI_PARAMETER', 'various', 'Underwater housing', 1)`
      )
      .run();
  }

  close() {
    if (!this.closed) {
      this.db.close();
      this.closed = true;
    }
  }

  recordTick(scenario, robotSnap, sensorSnap, visionSnap, newAlerts = []) {
    if (this.closed) return;
    const ts = sqliteTimestamp();
    const { lat, lon } = mapPositionToCoords(robotSnap?.position);
    const zoneName = String(robotSnap?.currentZone?.name || 'Unknown Zone');
    const rawMode = String(robotSnap?.mode || 'AUTONOMOUS');
    const opMode =
      rawMode === 'HOLD' || robotSnap?.paused
        ? 'STANDBY'
        : rawMode === 'MANUAL' || rawMode === 'AUTONOMOUS' || rawMode === 'STANDBY' || rawMode === 'ERROR'
          ? rawMode
          : 'AUTONOMOUS';
    const moveStatus =
      robotSnap?.paused || Number(robotSnap?.speedKnots || 0) === 0
        ? 'STATIONARY'
        : robotSnap?.avoidanceActive
          ? 'AVOIDING_OBSTACLE'
          : 'MOVING';
    const depthM = Math.max(0, Number(robotSnap?.depthM ?? 0));
    const batteryPct = Math.max(0, Math.min(100, Number(robotSnap?.batteryPct ?? 0)));
    const water = sensorSnap?.current || {};
    const phVal = Math.max(0, Math.min(14, Number(water.ph ?? 8.1)));
    const frameId = visionSnap?.frameId ?? 0;

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(
          `INSERT INTO robot_status
            (recorded_at, robot_name, operating_mode, latitude, longitude, depth_m, battery_percent, movement_status, notes)
           VALUES (?, 'Marine Doctor', ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          ts,
          opMode,
          lat,
          lon,
          depthM,
          batteryPct,
          moveStatus,
          `Scenario=${scenario?.id || 'healthy'}; Zone=${zoneName}; Mode=${rawMode}`
        );

      const wqRes = this.db
        .prepare(
          `INSERT INTO water_quality
            (recorded_at, temperature_c, ph, dissolved_oxygen_mg_l, turbidity_ntu, salinity_ppt, sensor_id, location_label)
           VALUES (?, ?, ?, ?, ?, ?, 'WQ-001', ?)`
        )
        .run(
          ts,
          water.temperature ?? null,
          phVal,
          water.dissolvedOxygen ?? null,
          water.turbidity ?? null,
          34.5,
          zoneName
        );
      const wqId = Number(wqRes.lastInsertRowid);

      const imgRes = this.db
        .prepare(
          `INSERT INTO image_records
            (captured_at, file_path, latitude, longitude, depth_m, camera_id, image_notes)
           VALUES (?, ?, ?, ?, ?, 'CAM-01', ?)`
        )
        .run(
          ts,
          `frames/patrol-frame-${frameId}.jpg`,
          lat,
          lon,
          depthM,
          `Autonomous patrol frame #${frameId} in ${zoneName} (${scenario?.id || 'healthy'})`
        );
      const imageId = Number(imgRes.lastInsertRowid);

      const insertDetection = this.db.prepare(
        `INSERT INTO marine_detections
          (image_id, detected_at, object_class, confidence, health_status, observation, model_name)
         VALUES (?, ?, ?, ?, ?, ?, 'MarineDoctor-CV-v1')`
      );
      const insertObservation = this.db.prepare(
        `INSERT INTO environmental_observations
          (image_id, observed_at, observation_type, severity, confidence, description, latitude, longitude)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );

      let lastObsId = null;
      for (const det of visionSnap?.detections || []) {
        const cat = det.category;
        const sev = String(det.severity || 'healthy');
        const conf = clamp01(det.confidence);
        if (cat === 'organism') {
          const health = sev === 'healthy' ? 'NORMAL' : 'ABNORMAL';
          insertDetection.run(
            imageId,
            ts,
            String(det.label || 'fish'),
            conf,
            health,
            String(det.conditionLabel || '')
          );
        } else if ((cat === 'coral' || cat === 'pollution') && sev !== 'healthy') {
          const obsType = cat === 'coral' ? 'CORAL_DAMAGE' : 'PLASTIC_POLLUTION';
          const obsRes = insertObservation.run(
            imageId,
            ts,
            obsType,
            mapSeverityObs(sev),
            conf,
            `${det.label || ''}: ${det.conditionLabel || ''} (${zoneName})`,
            lat,
            lon
          );
          lastObsId = Number(obsRes.lastInsertRowid);
        }
      }

      const insertAlert = this.db.prepare(
        `INSERT INTO alerts
          (created_at, alert_type, severity, message, related_table, related_record_id, delivery_status, acknowledged_at)
         VALUES (?, ?, ?, ?, ?, ?, 'SENT', NULL)`
      );
      for (const alert of newAlerts) {
        const cat = String(alert.category || 'system');
        const useObs = (cat === 'coral_reef' || cat === 'pollution') && lastObsId !== null;
        const relTable = useObs ? 'environmental_observations' : 'water_quality';
        const relId = useObs ? lastObsId : wqId;
        const res = insertAlert.run(
          ts,
          String(alert.ruleKey || cat).toUpperCase(),
          mapSeverityAlert(alert.severity),
          `${alert.title || ''}: ${alert.message || ''}`,
          relTable,
          relId
        );
        if (alert.id) {
          this.alertRowMap.set(String(alert.id), Number(res.lastInsertRowid));
        }
      }

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  recordUploadedImage(payload, analysis, robotSnap = null) {
    if (this.closed) return { imageId: null };
    const ts = sqliteTimestamp();
    const { lat, lon } = mapPositionToCoords(robotSnap?.position);
    const depthM = Math.max(0, Number(robotSnap?.depthM ?? 0));
    const safeName = path.basename(String(payload?.fileName || analysis?.fileName || 'uploaded-image.png')) || 'uploaded-image.png';

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const imgRes = this.db
        .prepare(
          `INSERT INTO image_records
            (captured_at, file_path, latitude, longitude, depth_m, camera_id, image_notes)
           VALUES (?, ?, ?, ?, ?, 'LAB-UPLOAD', ?)`
        )
        .run(
          ts,
          `uploads/${safeName}`,
          lat,
          lon,
          depthM,
          `CV Lab scan (${analysis?.resolution || 'unknown'}); visualHealthScore=${analysis?.visualHealthScore}`
        );
      const imageId = Number(imgRes.lastInsertRowid);

      const insertDetection = this.db.prepare(
        `INSERT INTO marine_detections
          (image_id, detected_at, object_class, confidence, health_status, observation, model_name)
         VALUES (?, ?, ?, ?, ?, ?, 'VisionLab-PixelCV-v1')`
      );
      const insertObservation = this.db.prepare(
        `INSERT INTO environmental_observations
          (image_id, observed_at, observation_type, severity, confidence, description, latitude, longitude)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );

      for (const finding of analysis?.findings || []) {
        const cat = String(finding.category || 'ecosystem');
        const sev = String(finding.severity || 'healthy');
        const conf = clamp01(finding.confidence);
        const cond = String(finding.condition || '');
        const evidence = String(finding.evidence || '');
        if (cat === 'organism' || cat === 'ecosystem') {
          insertDetection.run(
            imageId,
            ts,
            cat === 'organism' ? 'marine_organism' : 'reef_ecosystem',
            conf,
            sev === 'healthy' ? 'NORMAL' : 'ABNORMAL',
            `${cond} — ${evidence}`
          );
        } else {
          const obsType =
            cat === 'coral'
              ? 'CORAL_DAMAGE'
              : cat === 'pollution'
                ? 'PLASTIC_POLLUTION'
                : 'OTHER_ABNORMALITY';
          insertObservation.run(
            imageId,
            ts,
            obsType,
            mapSeverityObs(sev),
            conf,
            `${cond} — ${evidence}`,
            lat,
            lon
          );
        }
      }

      this.db.exec('COMMIT;');
      return { imageId };
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  acknowledgeAlert(alertId, acknowledgedAt = sqliteTimestamp()) {
    if (this.closed) return;
    const rowId = this.alertRowMap.get(String(alertId));
    if (rowId !== undefined) {
      this.db
        .prepare("UPDATE alerts SET delivery_status = 'ACKNOWLEDGED', acknowledged_at = ? WHERE alert_id = ?")
        .run(acknowledgedAt, rowId);
    }
  }

  acknowledgeAllAlerts(acknowledgedAt = sqliteTimestamp()) {
    if (this.closed) return;
    this.db
      .prepare(
        "UPDATE alerts SET delivery_status = 'ACKNOWLEDGED', acknowledged_at = ? WHERE delivery_status != 'ACKNOWLEDGED'"
      )
      .run(acknowledgedAt);
  }

  getSummary() {
    if (this.closed) {
      return { connected: false, engine: 'node:sqlite', path: this.dbPath, tables: {}, totalRows: 0, sensors: [] };
    }
    const tables = {};
    let totalRows = 0;
    for (const tbl of Object.keys(DB_TABLES)) {
      const row = this.db.prepare(`SELECT COUNT(*) AS cnt FROM "${tbl}"`).get();
      const cnt = Number(row?.cnt ?? 0);
      tables[tbl] = cnt;
      totalRows += cnt;
    }
    const sensors = this.db
      .prepare(
        'SELECT sensor_id, sensor_name, measurement_type, unit, installation_location, is_active FROM sensor_registry ORDER BY sensor_id'
      )
      .all();

    return {
      connected: true,
      engine: 'node:sqlite',
      path: this.dbPath,
      tables,
      totalRows,
      sensors,
    };
  }

  getRecords(tableName, limit = 25) {
    if (!Object.hasOwn(DB_TABLES, tableName)) {
      throw new Error(`Unsupported database table: ${tableName}`);
    }
    const safeLimit = Math.max(1, Math.min(200, Number(limit) || 25));
    const orderCol = DB_TABLES[tableName];
    const totalRow = this.db.prepare(`SELECT COUNT(*) AS cnt FROM "${tableName}"`).get();
    const rows = this.db
      .prepare(`SELECT * FROM "${tableName}" ORDER BY "${orderCol}" DESC LIMIT ?`)
      .all(safeLimit);

    return {
      table: tableName,
      orderBy: orderCol,
      limit: safeLimit,
      totalRows: Number(totalRow?.cnt ?? 0),
      rows,
    };
  }
}
