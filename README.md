# Autonomous Underwater Marine Doctor

An AI-powered underwater robotic monitoring, water quality telemetry, computer vision diagnostics, and marine conservation dashboard built with zero-dependency Node.js (ES modules) and HTML5 Canvas/SVG.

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
7. **Real-Time Monitoring (`server.js`, `public/`)**
   - Live Server-Sent Events (`GET /api/stream`) dashboard with animated underwater camera & bounding-box overlays, interactive 2D navigation/sonar radar, sensor sparklines, and scenario simulation controls.
8. **Alert Generation (`src/alertEngine.js`)**
   - Deduplicated severity-ranked alerts with specific conservation/remediation recommendations and acknowledgment tracking (`POST /api/alerts/:id/ack`).
9. **Marine Conservation (`src/conservationReporter.js`)**
   - One-click exportable **Conservation Assessment Reports** in Markdown (`GET /api/report?format=markdown`) and JSON (`GET /api/report?format=json`).

## Running the System

### Option 1: Python (Recommended — `app.py`, zero pip dependencies)

```bash
python app.py
```

### Option 2: Node.js

```bash
# Run automated tests
npm test

# Start the live server & dashboard (default port 3000)
npm start
```

Then open `http://localhost:3000` in your browser.
