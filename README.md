# Autonomous Underwater Marine Doctor

An AI-powered underwater robotic monitoring, water quality telemetry, computer vision diagnostics, and marine conservation dashboard. Both the **Python** (`app.py`) and **Node.js** (`server.js`) backends run with **zero third-party dependencies** and persist live mission telemetry to a shared **SQLite** database.

## System Architecture

The application follows a layered, event-driven architecture with two interchangeable server implementations (Python 3 stdlib and Node.js ES modules) exposing an identical REST + Server-Sent Events (SSE) API to a single-page dashboard.

```mermaid
flowchart TB
    subgraph Client["Frontend Layer (public/)"]
        UI["Command Dashboard UI (index.html, styles.css)"]
        Controller["SPA State, SSE Client, Canvas & SVG Renderer (app.js)"]
        UI <--> Controller
    end

    subgraph Server["Backend Runtime Layer (Interchangeable, Zero-Dependency)"]
        PySrv["Python 3 Server (app.py - ThreadingHTTPServer)"]
        NodeSrv["Node.js Server (server.js - node:http)"]
        API["REST & SSE API (/api/state, /api/stream, /api/control, /api/database/*)"]
        PySrv --- API
        NodeSrv --- API
    end

    subgraph Core["Simulation & AI Orchestration Layer (src/ & app.py)"]
        Sim["SimulationService (Tick Loop & Event Broadcast)"]
        Nav["RobotNavigator (Waypoints & Sonar Avoidance)"]
        Sens["SensorMonitor (WQI & Threshold Evaluation)"]
        Vis["VisionAnalyzer (Detection & Pixel Diagnostics)"]
        AI["AIEngine (Multimodal Health Fusion)"]
        Alert["AlertEngine (Deduplicated Severity Alerts)"]
        Report["ConservationReporter (Markdown & JSON Export)"]
        Sim --> Nav
        Sim --> Sens
        Sim --> Vis
        Nav --> AI
        Sens --> AI
        Vis --> AI
        AI --> Alert
        Sim --> Report
    end

    subgraph Data["Persistence Layer (database/)"]
        Repo["DatabaseRepository (src/database.js / sqlite3)"]
        DB[("SQLite Database (WAL Mode) - Autonomous_Underwater_Marine_Doctor.db")]
        Schema["Schema SQL & Guide"]
        Repo --> DB
        Schema -.-> DB
    end

    Controller -- "HTTP REST / POST Controls" --> API
    API -- "SSE Live Stream (/api/stream)" --> Controller
    API <--> Sim
    Sim --> Repo
    API -- "Table Queries & Summaries" --> Repo
```

### Data Flow

1. **Telemetry Tick:** `SimulationService` steps the AUV navigator, samples water quality sensors, and generates underwater vision detections on a continuous tick cycle.
2. **Multimodal Analysis:** `AIEngine` fuses sensor metrics and vision outputs into a **Marine Ecosystem Health Index (0–100)**, ecological risk level, and root-cause correlations.
3. **Alerting & Persistence:** `AlertEngine` evaluates new anomalies, deduplicates active alerts, and `DatabaseRepository` persists robot status, water readings, detections, observations, and alerts to SQLite (WAL mode).
4. **Live Streaming:** Updated state snapshots are broadcast to connected browsers in real time over Server-Sent Events (`GET /api/stream`).
5. **Interactive Control & Diagnostics:** Users can switch scenarios, dispatch or pause the AUV, acknowledge alerts, analyze uploaded images/frames (`POST /api/analyze-image`), explore live SQLite tables, and export conservation reports.

### Dashboard Views (`public/index.html`)

- **Dashboard:** Live telemetry overview, camera feed with bounding-box overlays, and sonar radar.
- **Marine Species:** Detected organism inventory and classifications.
- **Fish Health Detection:** Disease and physiological abnormality diagnostics.
- **Plastic Detection:** Underwater debris and polymer pollution tracking.
- **Coral Health Monitoring:** Reef pigmentation, thermal bleaching, and structural damage views.
- **Water Quality:** Temperature, pH, turbidity, and dissolved oxygen sparklines and WQI status.
- **Alerts & Notifications:** Deduplicated severity-ranked alerts with acknowledgment controls.
- **Reports:** One-click Markdown and JSON conservation report export.
- **Database:** Built-in SQLite Database Explorer for inspecting persisted table rows.

## Tech Stack

| Layer | Technology | Details |
| --- | --- | --- |
| **Backend (Option 1 — Recommended)** | Python 3 (Standard Library) | `http.server.ThreadingHTTPServer`, `sqlite3`, `threading`, `queue`, `json`, `urllib.parse` — zero `pip` dependencies |
| **Backend (Option 2)** | Node.js (ES Modules) | `node:http`, `node:fs`, `node:path`, `node:url`, built-in `node:sqlite` (`DatabaseSync`) — zero `npm` dependencies |
| **Frontend** | Vanilla HTML5, CSS3, ES6 JavaScript | SPA navigation across 9 views, HTML5 Canvas & SVG visualizations, no build step or UI framework |
| **Real-Time Communication** | Server-Sent Events (SSE) + REST JSON | Persistent `GET /api/stream` push channel paired with JSON REST endpoints |
| **Database** | SQLite (WAL journal mode) | Foreign keys enabled, indexed time-series tables (`Autonomous_Underwater_Marine_Doctor.db`) |
| **Analytics & Vision** | Custom JS / Python Heuristic & Pixel Engines | Multimodal health scoring, weighted WQI, pixel-level bleaching/lesion/polymer/turbidity analysis |
| **Testing** | Node.js Built-in Test Runner | `node:test` and `node:assert/strict` (`tests/marineDoctor.test.js`) |

## Database Schema

Stored in `database/Autonomous_Underwater_Marine_Doctor.db` (schema defined in `database/Autonomous_Underwater_Marine_Doctor_schema.sql`):

| Table | Purpose |
| --- | --- |
| `robot_status` | AUV operating mode, coordinates, depth, battery level, and movement status |
| `water_quality` | Time-series temperature (°C), pH, dissolved oxygen (mg/L), turbidity (NTU), and salinity (ppt) |
| `image_records` | Captured underwater image paths, coordinates, depth, and camera metadata |
| `marine_detections` | Detected marine objects, confidence scores, health status, and model notes |
| `environmental_observations` | Coral damage, plastic pollution, and other abnormalities with severity |
| `alerts` | Alert history, related table/record references, delivery status, and acknowledgment timestamps |
| `sensor_registry` | Registered onboard sensors, units, locations, and active state |

## API Endpoints

Implemented with parity in both `app.py` and `server.js`:

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service health check and database summary |
| `GET` | `/api/state` | Latest simulation, telemetry, AI analysis, alert, and database snapshot |
| `GET` | `/api/stream` | Real-time SSE stream of state snapshots |
| `GET` | `/api/database/summary` | Row counts and metadata across SQLite tables |
| `GET` | `/api/database/records` | Query recent rows (`?table=<name>&limit=<n>`) |
| `GET` | `/api/report` | Download conservation report (`?format=json` or `markdown`) |
| `POST` | `/api/scenario` | Switch active simulation scenario |
| `POST` | `/api/control` | Control AUV navigation (pause, resume, dispatch zone, return home, reset) |
| `POST` | `/api/alerts/:id/ack` | Acknowledge a specific alert or `ALL` |
| `POST` | `/api/analyze-image` | Run pixel-level CV diagnostics on an uploaded image or captured frame and persist metadata |

## Project Structure

```text
autonomous-under-water-marine-doctor/
├── app.py                                           # Standalone Python 3 server + full simulation & SQLite stack
├── server.js                                        # Node.js HTTP/SSE server & static file host
├── package.json                                     # Node.js ES module config & scripts
├── src/                                             # Modular Node.js core engine
│   ├── aiEngine.js                                  # Multimodal health index & risk fusion
│   ├── alertEngine.js                               # Deduplicated alert generation & acknowledgment
│   ├── config.js                                    # Scenarios, zones, and water thresholds
│   ├── conservationReporter.js                      # Markdown/JSON conservation report generator
│   ├── database.js                                  # SQLite WAL repository (node:sqlite)
│   ├── robotNavigator.js                            # Autonomous patrol & obstacle avoidance
│   ├── sensorMonitor.js                             # Water quality sampling & WQI computation
│   ├── simulationService.js                         # Central tick orchestrator & SSE broadcaster
│   └── visionAnalyzer.js                            # Marine/coral/plastic detection & CV lab
├── public/                                          # Static frontend SPA
│   ├── index.html                                   # 9-view dashboard shell
│   ├── styles.css                                   # Dashboard styling
│   └── app.js                                       # SSE client, Canvas/SVG rendering, UI logic
├── database/                                        # SQLite persistence artifacts
│   ├── Autonomous_Underwater_Marine_Doctor.db       # SQLite database (WAL mode)
│   ├── Autonomous_Underwater_Marine_Doctor_schema.sql
│   └── Autonomous_Underwater_Marine_Doctor_Database_Guide.txt
└── tests/
    └── marineDoctor.test.js                         # Automated unit & integration tests
```

## Project Goals Implementation Map

1. **Autonomous Underwater Monitoring (`src/robotNavigator.js`)**
   - Autonomous waypoint patrol across 5 marine habitats (`Coral Garden`, `Seagrass Meadow`, `Eastern Reef Crest`, `Kelp & Sponge Channel`, `Sanctuary Core Hub`).
   - Sonar obstacle avoidance vector steering, depth/heading/speed/battery management, zone dispatch, pause/resume, and automatic low-battery return-to-hub.
2. **Water Quality Monitoring (`src/sensorMonitor.js`)**
   - Continuous tracking of **Temperature (°C)**, **pH**, **Turbidity (NTU)**, and **Dissolved Oxygen (mg/L)** with rolling history, threshold classification (`OPTIMAL`, `WARNING`, `CRITICAL`), and weighted Water Quality Index (WQI).
3. **Marine Health Detection (`src/visionAnalyzer.js`, `public/app.js`)**
   - Automated detection of aquatic organisms and abnormalities (Fin Rot, Marine Ich / White Spot, Dermal Fungal Lesion, External Parasites, Hypoxic Gill Stress).
4. **Coral Reef Monitoring (`src/visionAnalyzer.js`, `public/app.js`)**
   - Detection and categorization of coral colonies (Healthy Pigmented Coral, Partial/Severe Thermal Bleaching, Structural Damage, Algal Overgrowth).
5. **Pollution Detection (`src/visionAnalyzer.js`, `public/app.js`)**
   - Detection of underwater plastic bottles, drifting plastic bags, ghost fishing nets, and polymer debris.
   - Includes a **Computer Vision Image Diagnostic Lab** (`POST /api/analyze-image`) that performs real pixel-level bleaching, crimson lesion, synthetic polymer edge, and turbidity analysis on uploaded images or captured camera frames.
6. **AI-Based Analysis (`src/aiEngine.js`)**
   - Multimodal fusion of sensor readings and vision detections into a **Marine Ecosystem Health Index (0–100)**, Ecological Risk Level, and root-cause correlation insights.
7. **Real-Time Monitoring (`server.js`, `app.py`, `public/`)**
   - Live Server-Sent Events (`GET /api/stream`) dashboard with animated underwater camera & bounding-box overlays, interactive 2D navigation/sonar radar, sensor sparklines, and scenario simulation controls.
8. **Alert Generation (`src/alertEngine.js`)**
   - Deduplicated severity-ranked alerts with specific conservation/remediation recommendations and acknowledgment tracking (`POST /api/alerts/:id/ack`).
9. **Marine Conservation (`src/conservationReporter.js`)**
   - One-click exportable **Conservation Assessment Reports** in Markdown (`GET /api/report?format=markdown`) and JSON (`GET /api/report?format=json`).
10. **Persistent Telemetry & Explorer (`src/database.js`, `app.py`, `database/`)**
    - Automatic SQLite persistence of mission status, water readings, detections, environmental observations, image metadata, and alert lifecycles, browsable live in the dashboard's **Database** view.

## Running the System

### Option 1: Python (Recommended — `app.py`, zero pip dependencies)

```bash
python app.py
```

### Option 2: Node.js (requires a Node.js release with built-in `node:sqlite`)

```bash
# Run automated tests
npm test

# Start the live server & dashboard (default port 3000)
npm start
```

Then open `http://localhost:3000` in your browser.
