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
