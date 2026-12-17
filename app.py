"""
Autonomous Underwater Marine Doctor — Standalone Python Server
Serves the real-time dashboard (public/) and runs the AUV navigation,
water quality telemetry, computer vision, AI analysis, alert engine,
and conservation reporting APIs using only the Python 3 standard library.

Run:
    python app.py
"""

from __future__ import annotations

import json
import math
import os
import queue
import random
import threading
import time
from datetime import datetime, timezone
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

BASE_DIR = Path(__file__).resolve().parent
PUBLIC_DIR = BASE_DIR / "public"

MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
}

WATER_THRESHOLDS = {
    "temperature": {
        "label": "Temperature",
        "unit": "°C",
        "optimalMin": 22.0,
        "optimalMax": 27.5,
        "warningMin": 19.0,
        "warningMax": 29.5,
        "criticalMin": 16.0,
        "criticalMax": 31.0,
    },
    "ph": {
        "label": "pH Level",
        "unit": "pH",
        "optimalMin": 7.9,
        "optimalMax": 8.3,
        "warningMin": 7.6,
        "warningMax": 8.5,
        "criticalMin": 7.3,
        "criticalMax": 8.8,
    },
    "turbidity": {
        "label": "Turbidity",
        "unit": "NTU",
        "optimalMin": 0.2,
        "optimalMax": 3.5,
        "warningMin": 0.0,
        "warningMax": 8.0,
        "criticalMin": 0.0,
        "criticalMax": 15.0,
    },
    "dissolvedOxygen": {
        "label": "Dissolved Oxygen",
        "unit": "mg/L",
        "optimalMin": 6.2,
        "optimalMax": 9.0,
        "warningMin": 4.8,
        "warningMax": 10.5,
        "criticalMin": 3.5,
        "criticalMax": 12.0,
    },
}

PATROL_ZONES = [
    {
        "id": "zone-coral-garden",
        "name": "Coral Garden",
        "x": 24,
        "y": 28,
        "depth": 12.5,
        "radius": 14,
        "habitat": "Shallow Hard Coral Reef",
    },
    {
        "id": "zone-seagrass-meadow",
        "name": "Seagrass Meadow",
        "x": 72,
        "y": 24,
        "depth": 8.0,
        "radius": 13,
        "habitat": "Coastal Seagrass Nursery",
    },
    {
        "id": "zone-reef-crest",
        "name": "Eastern Reef Crest",
        "x": 78,
        "y": 72,
        "depth": 18.0,
        "radius": 15,
        "habitat": "Outer Barrier Coral Shelf",
    },
    {
        "id": "zone-kelp-channel",
        "name": "Kelp & Sponge Channel",
        "x": 30,
        "y": 74,
        "depth": 22.5,
        "radius": 14,
        "habitat": "Deep Current Bio-Corridor",
    },
    {
        "id": "zone-sanctuary-core",
        "name": "Sanctuary Core Hub",
        "x": 50,
        "y": 50,
        "depth": 15.0,
        "radius": 10,
        "habitat": "Central Monitoring Buoy & Dock",
    },
]

STATIC_OBSTACLES = [
    {"id": "obs-1", "name": "Basalt Pinnacles", "x": 42, "y": 34, "radius": 4.5},
    {"id": "obs-2", "name": "Sunken Reef Arch", "x": 60, "y": 60, "radius": 5.0},
    {"id": "obs-3", "name": "Boulder Outcrop", "x": 22, "y": 54, "radius": 4.0},
]

SCENARIOS = {
    "healthy": {
        "id": "healthy",
        "name": "Balanced Reef Ecosystem",
        "description": "Nominal marine conditions with healthy biodiversity and clear water.",
        "sensorBias": {"temperature": 25.2, "ph": 8.12, "turbidity": 1.4, "dissolvedOxygen": 7.4},
        "rates": {"disease": 0.06, "coralStress": 0.08, "pollution": 0.05},
    },
    "bleaching": {
        "id": "bleaching",
        "name": "Thermal Coral Bleaching",
        "description": "Marine heatwave driving elevated water temperatures and coral bleaching.",
        "sensorBias": {"temperature": 30.8, "ph": 7.88, "turbidity": 2.6, "dissolvedOxygen": 5.6},
        "rates": {"disease": 0.22, "coralStress": 0.78, "pollution": 0.12},
    },
    "disease_outbreak": {
        "id": "disease_outbreak",
        "name": "Aquatic Disease & Hypoxia",
        "description": "Low dissolved oxygen and pathogen stress causing fish lesions and lethargy.",
        "sensorBias": {"temperature": 28.4, "ph": 7.62, "turbidity": 6.4, "dissolvedOxygen": 3.4},
        "rates": {"disease": 0.75, "coralStress": 0.35, "pollution": 0.22},
    },
    "pollution_surge": {
        "id": "pollution_surge",
        "name": "Plastic & Runoff Surge",
        "description": "High turbidity plume with heavy plastic waste and ghost-net accumulation.",
        "sensorBias": {"temperature": 26.5, "ph": 7.52, "turbidity": 13.8, "dissolvedOxygen": 4.5},
        "rates": {"disease": 0.34, "coralStress": 0.42, "pollution": 0.85},
    },
}

ORGANISM_CATALOG = [
    {"species": "Clownfish (Amphiprion)", "healthyStatus": "Healthy Specimen"},
    {"species": "Blue Tang (Paracanthurus)", "healthyStatus": "Healthy Specimen"},
    {"species": "Parrotfish (Scaridae)", "healthyStatus": "Healthy Specimen"},
    {"species": "Hawksbill Turtle", "healthyStatus": "Healthy Specimen"},
    {"species": "Butterflyfish (Chaetodon)", "healthyStatus": "Healthy Specimen"},
]

DISEASE_CONDITIONS = [
    {"code": "FIN_ROT", "label": "Bacterial Fin Rot", "severity": "warning"},
    {"code": "WHITE_SPOT", "label": "Marine Ich (White Spot)", "severity": "critical"},
    {"code": "FUNGAL_LESION", "label": "Dermal Fungal Lesion", "severity": "warning"},
    {"code": "PARASITIC_COPEPODA", "label": "External Parasite Load", "severity": "warning"},
    {"code": "RESPIRATORY_DISTRESS", "label": "Hypoxic Gill Stress", "severity": "critical"},
]

CORAL_CONDITIONS = [
    {"code": "HEALTHY_CORAL", "label": "Healthy Pigmented Coral", "severity": "healthy"},
    {"code": "PARTIAL_BLEACHING", "label": "Partial Thermal Bleaching", "severity": "warning"},
    {"code": "SEVERE_BLEACHING", "label": "Severe Coral Bleaching", "severity": "critical"},
    {"code": "STRUCTURAL_DAMAGE", "label": "Broken / Damaged Reef Structure", "severity": "critical"},
    {"code": "ALGAL_OVERGROWTH", "label": "Turf Algae Smothering", "severity": "warning"},
]

POLLUTION_TYPES = [
    {"code": "PLASTIC_BOTTLE", "label": "Single-Use Plastic Bottle", "severity": "warning"},
    {"code": "PLASTIC_BAG", "label": "Drifting Plastic Film/Bag", "severity": "warning"},
    {"code": "GHOST_NET", "label": "Abandoned Ghost Fishing Net", "severity": "critical"},
    {"code": "MICRO_DEBRIS", "label": "Accumulated Polymer Debris", "severity": "warning"},
]


def utc_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def clamp01(val: Any) -> float:
    try:
        f = float(val)
    except (TypeError, ValueError):
        return 0.0
    if not math.isfinite(f):
        return 0.0
    return max(0.0, min(1.0, f))


class RobotNavigator:
    def __init__(self) -> None:
        self.waypoints = PATROL_ZONES
        self.obstacles = STATIC_OBSTACLES
        self.reset()

    def reset(self) -> None:
        self.mode = "AUTONOMOUS"
        self.paused = False
        self.waypoint_index = 0
        self.x = float(self.waypoints[0]["x"])
        self.y = float(self.waypoints[0]["y"])
        self.depth = float(self.waypoints[0]["depth"])
        self.heading_deg = 45
        self.speed_knots = 1.8
        self.battery_pct = 98.5
        self.distance_traveled_m = 0.0
        self.obstacle_avoided_count = 0
        self.avoidance_active = False
        self.last_avoided_obstacle: str | None = None
        self.trail = [{"x": self.x, "y": self.y}]
        self.ticks = 0

    def set_mode(self, mode: str) -> None:
        if mode not in ("AUTONOMOUS", "HOLD", "RETURN_HOME"):
            raise ValueError(f"Unsupported AUV mode: {mode}")
        self.mode = mode
        if mode == "AUTONOMOUS" and self.paused:
            self.paused = False
        if mode == "HOLD":
            self.speed_knots = 0.0

    def set_paused(self, paused: bool) -> None:
        self.paused = bool(paused)
        if self.paused:
            self.speed_knots = 0.0

    def jump_to_zone(self, zone_id: str) -> None:
        for idx, z in enumerate(self.waypoints):
            if z["id"] == zone_id:
                self.waypoint_index = idx
                self.mode = "AUTONOMOUS"
                self.paused = False
                return
        raise ValueError(f"Unknown patrol zone: {zone_id}")

    def get_target_waypoint(self) -> dict[str, Any]:
        if self.mode == "RETURN_HOME":
            for z in self.waypoints:
                if z["id"] == "zone-sanctuary-core":
                    return z
            return self.waypoints[0]
        return self.waypoints[self.waypoint_index]

    def get_current_zone(self) -> dict[str, Any]:
        closest = self.waypoints[0]
        best_dist = float("inf")
        for z in self.waypoints:
            d = math.hypot(z["x"] - self.x, z["y"] - self.y)
            if d < best_dist:
                best_dist = d
                closest = z
        return {**closest, "distanceUnits": round(best_dist, 2)}

    def step(self, dt_seconds: float = 1.5) -> dict[str, Any]:
        self.ticks += 1

        if self.paused or self.mode == "HOLD":
            self.speed_knots = 0.0
            self.avoidance_active = False
            current = self.get_current_zone()
            if current["id"] == "zone-sanctuary-core" and current["distanceUnits"] < 3:
                self.battery_pct = min(100.0, self.battery_pct + 0.4)
            return self.get_snapshot()

        if self.battery_pct < 18.0 and self.mode == "AUTONOMOUS":
            self.mode = "RETURN_HOME"

        target = self.get_target_waypoint()
        dist = math.hypot(target["x"] - self.x, target["y"] - self.y)

        if dist < 2.2:
            if self.mode == "RETURN_HOME":
                self.mode = "HOLD"
                self.speed_knots = 0.0
                self.battery_pct = min(100.0, self.battery_pct + 2.5)
                return self.get_snapshot()
            self.waypoint_index = (self.waypoint_index + 1) % len(self.waypoints)

        next_target = self.get_target_waypoint()
        vx = next_target["x"] - self.x
        vy = next_target["y"] - self.y
        norm = math.hypot(vx, vy) or 1.0
        vx /= norm
        vy /= norm

        self.avoidance_active = False
        self.last_avoided_obstacle = None
        for obs in self.obstacles:
            odx = self.x - obs["x"]
            ody = self.y - obs["y"]
            o_dist = math.hypot(odx, ody)
            safe_radius = obs["radius"] + 4.5
            if 0.001 < o_dist < safe_radius:
                strength = (safe_radius - o_dist) / safe_radius
                rx = odx / o_dist
                ry = ody / o_dist
                tx = -ry
                ty = rx
                vx += (rx * 1.4 + tx * 0.9) * strength * 1.8
                vy += (ry * 1.4 + ty * 0.9) * strength * 1.8
                if not self.avoidance_active:
                    self.obstacle_avoided_count += 1
                self.avoidance_active = True
                self.last_avoided_obstacle = obs["name"]

        final_norm = math.hypot(vx, vy) or 1.0
        vx /= final_norm
        vy /= final_norm

        step_dist = 1.35 * (dt_seconds / 1.5)
        self.x = max(4.0, min(96.0, self.x + vx * step_dist))
        self.y = max(4.0, min(96.0, self.y + vy * step_dist))

        depth_diff = next_target["depth"] - self.depth
        self.depth = round(
            max(2.0, self.depth + depth_diff * 0.14 + math.sin(self.ticks * 0.35) * 0.08),
            2,
        )

        rad = math.atan2(vy, vx)
        self.heading_deg = round(((rad * 180.0) / math.pi + 360.0) % 360.0)
        self.speed_knots = round(
            1.3 if self.avoidance_active else 2.1 + math.sin(self.ticks * 0.4) * 0.15,
            2,
        )
        self.distance_traveled_m = round(self.distance_traveled_m + step_dist * 12.0, 1)
        self.battery_pct = round(max(5.0, self.battery_pct - 0.04), 2)

        self.trail.append({"x": round(self.x, 2), "y": round(self.y, 2)})
        if len(self.trail) > 45:
            self.trail.pop(0)

        return self.get_snapshot()

    def get_snapshot(self) -> dict[str, Any]:
        target = self.get_target_waypoint()
        return {
            "mode": self.mode,
            "paused": self.paused,
            "position": {"x": round(self.x, 2), "y": round(self.y, 2)},
            "depthM": self.depth,
            "headingDeg": self.heading_deg,
            "speedKnots": self.speed_knots,
            "batteryPct": self.battery_pct,
            "distanceTraveledM": self.distance_traveled_m,
            "obstacleAvoidedCount": self.obstacle_avoided_count,
            "avoidanceActive": self.avoidance_active,
            "lastAvoidedObstacle": self.last_avoided_obstacle,
            "currentZone": self.get_current_zone(),
            "targetZone": {
                "id": target["id"],
                "name": target["name"],
                "x": target["x"],
                "y": target["y"],
                "depth": target["depth"],
            },
            "waypoints": self.waypoints,
            "obstacles": self.obstacles,
            "trail": self.trail,
        }


class SensorMonitor:
    def __init__(self) -> None:
        self.reset()

    def reset(self) -> None:
        self.current = {
            "temperature": 25.1,
            "ph": 8.12,
            "turbidity": 1.4,
            "dissolvedOxygen": 7.35,
            "timestamp": utc_iso(),
        }
        self.history: list[dict[str, Any]] = []
        self.ticks = 0

    def sample(
        self,
        scenario: dict[str, Any],
        depth_m: float = 12.0,
        override_reading: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        self.ticks += 1
        if override_reading:
            self.current = {**self.current, **override_reading, "timestamp": utc_iso()}
        else:
            bias = scenario["sensorBias"]
            depth_temp_adj = -(depth_m - 12.0) * 0.06
            depth_do_adj = -(depth_m - 12.0) * 0.015

            def drift(cur: float, target: float, alpha: float, jitter: float) -> float:
                return cur + (target - cur) * alpha + (random.random() - 0.5) * jitter

            self.current = {
                "temperature": round(
                    max(10.0, min(36.0, drift(self.current["temperature"], bias["temperature"] + depth_temp_adj, 0.22, 0.35))),
                    2,
                ),
                "ph": round(
                    max(6.5, min(9.2, drift(self.current["ph"], bias["ph"], 0.20, 0.05))),
                    2,
                ),
                "turbidity": round(
                    max(0.1, min(25.0, drift(self.current["turbidity"], bias["turbidity"], 0.24, 0.45))),
                    2,
                ),
                "dissolvedOxygen": round(
                    max(1.5, min(11.5, drift(self.current["dissolvedOxygen"], bias["dissolvedOxygen"] + depth_do_adj, 0.22, 0.20))),
                    2,
                ),
                "timestamp": utc_iso(),
            }

        evaluation = self.evaluate_reading(self.current)
        entry = {
            **self.current,
            "wqi": evaluation["wqi"],
            "overallStatus": evaluation["overallStatus"],
        }
        self.history.append(entry)
        if len(self.history) > 60:
            self.history.pop(0)

        return self.get_snapshot()

    def evaluate_parameter(self, key: str, value: float) -> dict[str, Any]:
        t = WATER_THRESHOLDS[key]
        status = "OPTIMAL"
        score = 100

        if value < t["criticalMin"] or value > t["criticalMax"]:
            status = "CRITICAL"
            score = 22
        elif value < t["warningMin"] or value > t["warningMax"]:
            status = "CRITICAL"
            score = 35
        elif value < t["optimalMin"] or value > t["optimalMax"]:
            status = "WARNING"
            if value < t["optimalMin"]:
                dist = (t["optimalMin"] - value) / max(0.01, t["optimalMin"] - t["warningMin"])
            else:
                dist = (value - t["optimalMax"]) / max(0.01, t["warningMax"] - t["optimalMax"])
            score = round(82 - min(1.0, dist) * 27)

        return {
            "key": key,
            "label": t["label"],
            "unit": t["unit"],
            "value": value,
            "status": status,
            "score": score,
            "optimalRange": [t["optimalMin"], t["optimalMax"]],
            "warningRange": [t["warningMin"], t["warningMax"]],
        }

    def evaluate_reading(self, reading: dict[str, Any]) -> dict[str, Any]:
        params = {
            "temperature": self.evaluate_parameter("temperature", reading["temperature"]),
            "ph": self.evaluate_parameter("ph", reading["ph"]),
            "turbidity": self.evaluate_parameter("turbidity", reading["turbidity"]),
            "dissolvedOxygen": self.evaluate_parameter("dissolvedOxygen", reading["dissolvedOxygen"]),
        }

        wqi = round(
            params["dissolvedOxygen"]["score"] * 0.34
            + params["ph"]["score"] * 0.24
            + params["temperature"]["score"] * 0.24
            + params["turbidity"]["score"] * 0.18
        )

        statuses = [p["status"] for p in params.values()]
        overall = "OPTIMAL"
        if "CRITICAL" in statuses:
            overall = "CRITICAL"
        elif "WARNING" in statuses:
            overall = "WARNING"

        return {"params": params, "wqi": wqi, "overallStatus": overall}

    def get_snapshot(self) -> dict[str, Any]:
        evaluation = self.evaluate_reading(self.current)
        return {
            "current": self.current,
            "parameters": evaluation["params"],
            "wqi": evaluation["wqi"],
            "overallStatus": evaluation["overallStatus"],
            "history": self.history,
        }


class VisionAnalyzer:
    def __init__(self) -> None:
        self.reset()

    def reset(self) -> None:
        self.frame_id = 0
        self.latest_detections: list[dict[str, Any]] = []
        self.totals = {
            "framesAnalyzed": 0,
            "organismsObserved": 0,
            "diseasedOrganisms": 0,
            "coralPatchesObserved": 0,
            "damagedOrBleachedCoral": 0,
            "pollutionItemsDetected": 0,
        }
        self.recent_incidents: list[dict[str, Any]] = []

    def analyze_patrol_frame(
        self,
        scenario: dict[str, Any],
        zone: dict[str, Any],
        sensor_snapshot: dict[str, Any],
    ) -> dict[str, Any]:
        self.frame_id += 1
        self.totals["framesAnalyzed"] += 1

        detections: list[dict[str, Any]] = []
        rates = scenario["rates"]

        org_count = 1 + (2 if self.frame_id % 3 == 0 else 1)
        for i in range(org_count):
            species_entry = ORGANISM_CATALOG[(self.frame_id + i) % len(ORGANISM_CATALOG)]
            stress_boost = 0.25 if sensor_snapshot["current"]["dissolvedOxygen"] < 5.0 else 0.0
            is_abnormal = random.random() < min(0.95, rates["disease"] + stress_boost)

            self.totals["organismsObserved"] += 1
            condition = {
                "code": "HEALTHY",
                "label": species_entry["healthyStatus"],
                "severity": "healthy",
            }
            if is_abnormal:
                condition = random.choice(DISEASE_CONDITIONS)
                self.totals["diseasedOrganisms"] += 1

            detections.append(
                {
                    "id": f"det-org-{self.frame_id}-{i}",
                    "category": "organism",
                    "label": species_entry["species"],
                    "conditionCode": condition["code"],
                    "conditionLabel": condition["label"],
                    "severity": condition["severity"],
                    "confidence": round(0.83 + random.random() * 0.15, 2),
                    "bbox": {
                        "x": round(0.12 + ((i * 0.28 + (self.frame_id % 5) * 0.05) % 0.62), 2),
                        "y": round(0.22 + ((i * 0.19 + (self.frame_id % 4) * 0.07) % 0.42), 2),
                        "w": 0.16,
                        "h": 0.13,
                    },
                }
            )

        is_coral_zone = ("coral" in zone["id"]) or ("reef" in zone["id"]) or (self.frame_id % 2 == 0)
        if is_coral_zone:
            self.totals["coralPatchesObserved"] += 1
            thermal_boost = 0.35 if sensor_snapshot["current"]["temperature"] > 29.0 else 0.0
            is_stressed = random.random() < min(0.96, rates["coralStress"] + thermal_boost)
            coral_cond = (
                random.choice(CORAL_CONDITIONS[1:]) if is_stressed else CORAL_CONDITIONS[0]
            )
            if coral_cond["severity"] != "healthy":
                self.totals["damagedOrBleachedCoral"] += 1

            detections.append(
                {
                    "id": f"det-coral-{self.frame_id}",
                    "category": "coral",
                    "label": f"{zone['name']} Coral Colony",
                    "conditionCode": coral_cond["code"],
                    "conditionLabel": coral_cond["label"],
                    "severity": coral_cond["severity"],
                    "confidence": round(0.85 + random.random() * 0.13, 2),
                    "bbox": {
                        "x": round(0.15 + ((self.frame_id * 0.17) % 0.55), 2),
                        "y": 0.64,
                        "w": 0.26,
                        "h": 0.22,
                    },
                }
            )

        if random.random() < rates["pollution"]:
            pol_count = 2 if rates["pollution"] > 0.6 else 1
            for p in range(pol_count):
                self.totals["pollutionItemsDetected"] += 1
                pol = random.choice(POLLUTION_TYPES)
                detections.append(
                    {
                        "id": f"det-pol-{self.frame_id}-{p}",
                        "category": "pollution",
                        "label": pol["label"],
                        "conditionCode": pol["code"],
                        "conditionLabel": "Marine Pollution Detected",
                        "severity": pol["severity"],
                        "confidence": round(0.81 + random.random() * 0.17, 2),
                        "bbox": {
                            "x": round(0.18 + ((p * 0.36 + (self.frame_id % 7) * 0.06) % 0.6), 2),
                            "y": round(0.35 + ((p * 0.24) % 0.4), 2),
                            "w": 0.14,
                            "h": 0.14,
                        },
                    }
                )

        self.latest_detections = detections
        for item in detections:
            if item["severity"] != "healthy":
                self.recent_incidents.insert(
                    0,
                    {
                        "id": item["id"],
                        "timestamp": utc_iso(),
                        "zoneName": zone["name"],
                        "category": item["category"],
                        "label": item["label"],
                        "conditionLabel": item["conditionLabel"],
                        "severity": item["severity"],
                        "confidence": item["confidence"],
                    },
                )
        if len(self.recent_incidents) > 30:
            self.recent_incidents = self.recent_incidents[:30]

        return self.get_snapshot()

    def analyze_uploaded_image(self, payload: dict[str, Any]) -> dict[str, Any]:
        payload = payload or {}
        file_name = payload.get("fileName") or "underwater-sample.png"
        width = payload.get("width") or 640
        height = payload.get("height") or 480
        metrics = payload.get("metrics") or {}

        bleaching = clamp01(metrics.get("bleachingRatio", 0))
        lesion = clamp01(metrics.get("lesionRedRatio", 0))
        plastic = clamp01(metrics.get("plasticEdgeRatio", 0))
        turbidity = clamp01(metrics.get("turbidityIndex", 0))
        green_cast = clamp01(metrics.get("greenCastRatio", 0))
        hotspots = metrics.get("hotspots") if isinstance(metrics.get("hotspots"), list) else []

        findings: list[dict[str, Any]] = []

        if bleaching >= 0.14:
            findings.append(
                {
                    "category": "coral",
                    "condition": (
                        "Severe Coral Bleaching Indicators"
                        if bleaching >= 0.3
                        else "Partial Coral Discoloration / Bleaching"
                    ),
                    "severity": "critical" if bleaching >= 0.3 else "warning",
                    "confidence": round(min(0.97, 0.72 + bleaching * 0.65), 2),
                    "evidence": f"{bleaching * 100:.1f}% high-luminance low-saturation reef surface detected.",
                }
            )

        if lesion >= 0.045:
            findings.append(
                {
                    "category": "organism",
                    "condition": (
                        "Severe Hemorrhagic / Dermal Lesion Clusters"
                        if lesion >= 0.12
                        else "Localized Organism Abnormality / Fin Stress"
                    ),
                    "severity": "critical" if lesion >= 0.12 else "warning",
                    "confidence": round(min(0.95, 0.7 + lesion * 1.4), 2),
                    "evidence": f"{lesion * 100:.1f}% anomalous crimson/ulcerated tissue signature detected.",
                }
            )

        if plastic >= 0.06:
            findings.append(
                {
                    "category": "pollution",
                    "condition": (
                        "Heavy Synthetic Plastic / Debris Accumulation"
                        if plastic >= 0.16
                        else "Possible Underwater Plastic Waste"
                    ),
                    "severity": "critical" if plastic >= 0.16 else "warning",
                    "confidence": round(min(0.94, 0.68 + plastic * 1.1), 2),
                    "evidence": f"{plastic * 100:.1f}% high-contrast artificial polymer/edge signature detected.",
                }
            )

        if turbidity >= 0.42 or green_cast >= 0.45:
            findings.append(
                {
                    "category": "water_clarity",
                    "condition": "Elevated Optical Turbidity / Algal Plume",
                    "severity": "critical" if turbidity >= 0.65 else "warning",
                    "confidence": round(min(0.93, 0.65 + turbidity * 0.4), 2),
                    "evidence": f"Optical backscatter index {turbidity * 100:.0f}%, green-cast {green_cast * 100:.0f}%.",
                }
            )

        if not findings:
            findings.append(
                {
                    "category": "ecosystem",
                    "condition": "Healthy Marine Visual Signature",
                    "severity": "healthy",
                    "confidence": 0.91,
                    "evidence": "Balanced blue-cyan underwater illumination with minimal bleaching, lesion, or polymer anomalies.",
                }
            )

        penalty = bleaching * 48 + lesion * 65 + plastic * 55 + turbidity * 24
        visual_score = max(8, min(100, round(100 - penalty)))

        return {
            "fileName": file_name,
            "resolution": f"{width}x{height}",
            "analyzedAt": utc_iso(),
            "visualHealthScore": visual_score,
            "metrics": {
                "bleachingPct": round(bleaching * 100, 1),
                "lesionPct": round(lesion * 100, 1),
                "plasticPct": round(plastic * 100, 1),
                "turbidityPct": round(turbidity * 100, 1),
            },
            "findings": findings,
            "hotspots": hotspots[:8],
        }

    def get_snapshot(self) -> dict[str, Any]:
        abnormal = sum(1 for d in self.latest_detections if d["severity"] != "healthy")
        return {
            "frameId": self.frame_id,
            "detections": self.latest_detections,
            "frameSummary": {
                "totalObjects": len(self.latest_detections),
                "abnormalObjects": abnormal,
                "organismsInFrame": sum(1 for d in self.latest_detections if d["category"] == "organism"),
                "coralInFrame": sum(1 for d in self.latest_detections if d["category"] == "coral"),
                "pollutionInFrame": sum(1 for d in self.latest_detections if d["category"] == "pollution"),
            },
            "totals": dict(self.totals),
            "recentIncidents": self.recent_incidents[:12],
        }


class AIEngine:
    def analyze(
        self,
        sensor_snapshot: dict[str, Any],
        vision_snapshot: dict[str, Any],
        robot_snapshot: dict[str, Any],
    ) -> dict[str, Any]:
        wqi = sensor_snapshot["wqi"]
        detections = vision_snapshot.get("detections", [])
        totals = vision_snapshot["totals"]

        diseased_in_frame = sum(
            1 for d in detections if d["category"] == "organism" and d["severity"] != "healthy"
        )
        coral_issues_in_frame = sum(
            1 for d in detections if d["category"] == "coral" and d["severity"] != "healthy"
        )
        pollution_in_frame = sum(1 for d in detections if d["category"] == "pollution")

        disease_rate = (
            totals["diseasedOrganisms"] / totals["organismsObserved"]
            if totals["organismsObserved"] > 0
            else 0.0
        )
        coral_issue_rate = (
            totals["damagedOrBleachedCoral"] / totals["coralPatchesObserved"]
            if totals["coralPatchesObserved"] > 0
            else 0.0
        )
        pollution_rate = (
            min(1.0, totals["pollutionItemsDetected"] / max(1, totals["framesAnalyzed"]))
            if totals["framesAnalyzed"] > 0
            else 0.0
        )

        vision_score = max(
            10,
            round(
                100
                - (
                    disease_rate * 38
                    + coral_issue_rate * 34
                    + pollution_rate * 28
                    + diseased_in_frame * 5
                    + coral_issues_in_frame * 5
                    + pollution_in_frame * 4
                )
            ),
        )

        ecosystem_health_index = max(5, min(100, round(wqi * 0.52 + vision_score * 0.48)))

        risk_level = "LOW"
        if ecosystem_health_index < 45:
            risk_level = "CRITICAL"
        elif ecosystem_health_index < 65:
            risk_level = "HIGH"
        elif ecosystem_health_index < 82:
            risk_level = "MODERATE"

        correlations = self.derive_correlations(
            sensor_snapshot["current"], detections, robot_snapshot["currentZone"]
        )

        return {
            "ecosystemHealthIndex": ecosystem_health_index,
            "waterQualityIndex": wqi,
            "visualEcologyScore": vision_score,
            "riskLevel": risk_level,
            "correlations": correlations,
            "metrics": {
                "diseasePrevalencePct": round(disease_rate * 100, 1),
                "coralStressPct": round(coral_issue_rate * 100, 1),
                "pollutionDensityPct": round(pollution_rate * 100, 1),
            },
            "evaluatedAt": utc_iso(),
        }

    def derive_correlations(
        self,
        water: dict[str, Any],
        detections: list[dict[str, Any]],
        zone: dict[str, Any],
    ) -> list[dict[str, str]]:
        insights: list[dict[str, str]] = []
        has_bleaching = any(
            d["category"] == "coral" and "BLEACHING" in d["conditionCode"] for d in detections
        )
        has_disease = any(
            d["category"] == "organism" and d["severity"] != "healthy" for d in detections
        )
        has_pollution = any(d["category"] == "pollution" for d in detections)

        if water["temperature"] >= 29.0 and has_bleaching:
            insights.append(
                {
                    "type": "thermal_bleaching",
                    "severity": "critical",
                    "summary": f"Thermal stress ({water['temperature']}°C) strongly correlates with active coral bleaching in {zone['name']}.",
                }
            )
        if water["dissolvedOxygen"] <= 5.0 and has_disease:
            insights.append(
                {
                    "type": "hypoxic_disease",
                    "severity": "critical",
                    "summary": f"Low dissolved oxygen ({water['dissolvedOxygen']} mg/L) is amplifying respiratory & pathogen vulnerability in aquatic fauna.",
                }
            )
        if water["turbidity"] >= 6.5 and has_pollution:
            insights.append(
                {
                    "type": "runoff_pollution",
                    "severity": "warning",
                    "summary": f"Elevated turbidity ({water['turbidity']} NTU) co-occurs with plastic debris influx, indicating coastal runoff or dumping.",
                }
            )
        if water["ph"] <= 7.75:
            insights.append(
                {
                    "type": "acidification",
                    "severity": "warning",
                    "summary": f"Decreased pH ({water['ph']}) threatens reef calcification and larval shell development.",
                }
            )
        if not insights:
            insights.append(
                {
                    "type": "nominal",
                    "severity": "healthy",
                    "summary": f"Multimodal telemetry in {zone['name']} confirms balanced physicochemical water quality and stable biodiversity.",
                }
            )
        return insights


class AlertEngine:
    def __init__(self) -> None:
        self.reset()

    def reset(self) -> None:
        self.alerts: list[dict[str, Any]] = []
        self.next_id = 1
        self.cooldowns: dict[str, float] = {}

    def evaluate(
        self,
        sensor_snapshot: dict[str, Any],
        vision_snapshot: dict[str, Any],
        ai_analysis: dict[str, Any],
        robot_snapshot: dict[str, Any],
    ) -> dict[str, Any]:
        now = time.time()
        zone_name = robot_snapshot["currentZone"]["name"]
        params = sensor_snapshot["parameters"]
        detections = vision_snapshot.get("detections", [])

        if params["temperature"]["status"] != "OPTIMAL":
            rec = (
                "Activate continuous coral bleaching watch, restrict diving/boating thermal stress, and alert reef conservation team."
                if params["temperature"]["value"] > 27.5
                else "Monitor cold-water upwelling impact on tropical reef species."
            )
            self.try_emit(
                f"wq-temp-{params['temperature']['status']}",
                {
                    "severity": params["temperature"]["status"],
                    "category": "water_quality",
                    "title": f"Abnormal Water Temperature ({params['temperature']['value']}°C)",
                    "zoneName": zone_name,
                    "message": f"Temperature in {zone_name} measured at {params['temperature']['value']}°C (optimal 22.0–27.5°C).",
                    "recommendation": rec,
                },
                now,
                15.0,
            )

        if params["dissolvedOxygen"]["status"] != "OPTIMAL":
            self.try_emit(
                f"wq-do-{params['dissolvedOxygen']['status']}",
                {
                    "severity": params["dissolvedOxygen"]["status"],
                    "category": "water_quality",
                    "title": f"Low Dissolved Oxygen ({params['dissolvedOxygen']['value']} mg/L)",
                    "zoneName": zone_name,
                    "message": f"Dissolved oxygen dropped to {params['dissolvedOxygen']['value']} mg/L in {zone_name}, risking marine hypoxia.",
                    "recommendation": "Inspect nearby coastal discharge/nutrient runoff sources, increase sampling cadence, and prepare emergency aeration or sanctuary protection.",
                },
                now,
                15.0,
            )

        if params["ph"]["status"] != "OPTIMAL":
            self.try_emit(
                f"wq-ph-{params['ph']['status']}",
                {
                    "severity": params["ph"]["status"],
                    "category": "water_quality",
                    "title": f"Marine pH Imbalance ({params['ph']['value']})",
                    "zoneName": zone_name,
                    "message": f"pH shifted to {params['ph']['value']} in {zone_name} (optimal 7.9–8.3).",
                    "recommendation": "Test for acid runoff or carbon imbalance and monitor calcifying coral/shellfish zones closely.",
                },
                now,
                18.0,
            )

        if params["turbidity"]["status"] != "OPTIMAL":
            self.try_emit(
                f"wq-turb-{params['turbidity']['status']}",
                {
                    "severity": params["turbidity"]["status"],
                    "category": "water_quality",
                    "title": f"High Water Turbidity ({params['turbidity']['value']} NTU)",
                    "zoneName": zone_name,
                    "message": f"Suspended sediment/plume reached {params['turbidity']['value']} NTU in {zone_name}, reducing light penetration.",
                    "recommendation": "Trace upstream dredging, stormwater runoff, or algal bloom activity and switch AUV camera to enhanced contrast mode.",
                },
                now,
                18.0,
            )

        diseased = [d for d in detections if d["category"] == "organism" and d["severity"] != "healthy"]
        if diseased:
            sample = diseased[0]
            sev = "CRITICAL" if any(d["severity"] == "critical" for d in diseased) else "WARNING"
            self.try_emit(
                f"cv-disease-{sample['conditionCode']}",
                {
                    "severity": sev,
                    "category": "marine_health",
                    "title": f"Aquatic Disease Detected: {sample['conditionLabel']}",
                    "zoneName": zone_name,
                    "message": f"{sample['label']} exhibited {sample['conditionLabel']} ({round(sample['confidence'] * 100)}% AI confidence) in {zone_name}.",
                    "recommendation": "Dispatch marine veterinary sampling team, isolate affected aquaculture/reef sector if applicable, and track pathogen spread.",
                },
                now,
                14.0,
            )

        coral_issues = [d for d in detections if d["category"] == "coral" and d["severity"] != "healthy"]
        if coral_issues:
            sample = coral_issues[0]
            sev = "CRITICAL" if sample["severity"] == "critical" else "WARNING"
            self.try_emit(
                f"cv-coral-{sample['conditionCode']}",
                {
                    "severity": sev,
                    "category": "coral_reef",
                    "title": f"Coral Reef Threat: {sample['conditionLabel']}",
                    "zoneName": zone_name,
                    "message": f"Visual scan in {zone_name} identified {sample['conditionLabel']} ({round(sample['confidence'] * 100)}% confidence).",
                    "recommendation": "Mark GPS/zone coordinates for reef restoration, enforce temporary no-anchor/no-touch zone, and prioritize coral nursery intervention.",
                },
                now,
                14.0,
            )

        pollution = [d for d in detections if d["category"] == "pollution"]
        if pollution:
            sample = pollution[0]
            sev = "CRITICAL" if any(p["severity"] == "critical" for p in pollution) else "WARNING"
            self.try_emit(
                f"cv-pollution-{sample['conditionCode']}",
                {
                    "severity": sev,
                    "category": "pollution",
                    "title": f"Underwater Pollution: {sample['label']}",
                    "zoneName": zone_name,
                    "message": f"Detected {len(pollution)} pollution item(s) including {sample['label']} in {zone_name}.",
                    "recommendation": "Schedule diver or cleanup ROV retrieval mission immediately to prevent entanglement and microplastic breakdown.",
                },
                now,
                12.0,
            )

        if ai_analysis["riskLevel"] == "CRITICAL":
            self.try_emit(
                "ai-critical-ecosystem",
                {
                    "severity": "CRITICAL",
                    "category": "ecosystem_ai",
                    "title": f"Critical Ecosystem Health Index ({ai_analysis['ecosystemHealthIndex']}/100)",
                    "zoneName": zone_name,
                    "message": f"Combined sensor and vision AI evaluation indicates critical ecosystem stress in {zone_name}.",
                    "recommendation": "Escalate immediate marine conservation response bulletin and lock patrol focus onto affected reef sector.",
                },
                now,
                20.0,
            )

        return self.get_snapshot()

    def try_emit(self, rule_key: str, data: dict[str, Any], now_s: float, cooldown_s: float) -> None:
        last = self.cooldowns.get(rule_key, 0.0)
        if now_s - last < cooldown_s:
            return
        self.cooldowns[rule_key] = now_s
        alert = {
            "id": f"ALT-{self.next_id:04d}",
            "ruleKey": rule_key,
            "timestamp": utc_iso(),
            "acknowledged": False,
            **data,
        }
        self.next_id += 1
        self.alerts.insert(0, alert)
        if len(self.alerts) > 50:
            self.alerts = self.alerts[:50]

    def acknowledge(self, alert_id: str) -> dict[str, Any] | None:
        for alert in self.alerts:
            if alert["id"] == alert_id:
                alert["acknowledged"] = True
                alert["acknowledgedAt"] = utc_iso()
                return alert
        return None

    def acknowledge_all(self) -> int:
        now = utc_iso()
        count = 0
        for alert in self.alerts:
            if not alert["acknowledged"]:
                alert["acknowledged"] = True
                alert["acknowledgedAt"] = now
                count += 1
        return count

    def get_snapshot(self) -> dict[str, Any]:
        active = [a for a in self.alerts if not a["acknowledged"]]
        return {
            "totalCount": len(self.alerts),
            "activeCount": len(active),
            "criticalActiveCount": sum(1 for a in active if a["severity"] == "CRITICAL"),
            "alerts": self.alerts[:25],
        }


class ConservationReporter:
    def build_json_report(self, state: dict[str, Any]) -> dict[str, Any]:
        scenario = state["scenario"]
        robot = state["robot"]
        sensors = state["sensors"]
        vision = state["vision"]
        ai_analysis = state["aiAnalysis"]
        alerts = state["alerts"]
        active_alerts = [a for a in alerts["alerts"] if not a["acknowledged"]]

        actions: list[str] = []
        if ai_analysis["metrics"]["coralStressPct"] > 20:
            actions.append(
                "Deploy shading/nursery stabilization and establish temporary thermal-stress protection around impacted coral zones."
            )
        if ai_analysis["metrics"]["diseasePrevalencePct"] > 15:
            actions.append(
                "Collect biological swabs and isolate pathogen hotspots detected in reef fish populations."
            )
        if vision["totals"]["pollutionItemsDetected"] > 0:
            actions.append(
                f"Dispatch marine debris recovery divers to retrieve {vision['totals']['pollutionItemsDetected']} logged plastic/ghost-net items."
            )
        if sensors["parameters"]["dissolvedOxygen"]["status"] != "OPTIMAL":
            actions.append(
                "Audit coastal nutrient runoff and monitor dissolved oxygen recovery across deep channels."
            )
        if not actions:
            actions.append(
                "Maintain autonomous baseline patrol cadence and archive healthy ecological reference metrics."
            )

        return {
            "reportTitle": "Autonomous Underwater Marine Doctor — Conservation Assessment Report",
            "generatedAt": utc_iso(),
            "missionScenario": scenario["name"],
            "patrolSummary": {
                "auvMode": robot["mode"],
                "currentZone": robot["currentZone"]["name"],
                "depthM": robot["depthM"],
                "distanceTraveledM": robot["distanceTraveledM"],
                "obstaclesAvoided": robot["obstacleAvoidedCount"],
                "batteryPct": robot["batteryPct"],
            },
            "ecosystemAssessment": {
                "ecosystemHealthIndex": ai_analysis["ecosystemHealthIndex"],
                "waterQualityIndex": ai_analysis["waterQualityIndex"],
                "visualEcologyScore": ai_analysis["visualEcologyScore"],
                "riskLevel": ai_analysis["riskLevel"],
                "correlations": ai_analysis["correlations"],
            },
            "waterQuality": {
                "temperatureC": sensors["current"]["temperature"],
                "ph": sensors["current"]["ph"],
                "turbidityNTU": sensors["current"]["turbidity"],
                "dissolvedOxygenMgL": sensors["current"]["dissolvedOxygen"],
                "overallStatus": sensors["overallStatus"],
            },
            "visionSummary": vision["totals"],
            "activeAlertCount": len(active_alerts),
            "recentAlerts": alerts["alerts"][:10],
            "conservationRecommendations": actions,
        }

    def build_markdown_report(self, state: dict[str, Any]) -> str:
        r = self.build_json_report(state)
        lines = [
            f"# {r['reportTitle']}",
            "",
            f"- **Generated:** {r['generatedAt']}",
            f"- **Active Scenario:** {r['missionScenario']}",
            f"- **Current Zone:** {r['patrolSummary']['currentZone']} ({r['patrolSummary']['depthM']} m depth)",
            f"- **AUV Mode:** {r['patrolSummary']['auvMode']} | **Distance Patrolled:** {r['patrolSummary']['distanceTraveledM']} m | **Obstacles Avoided:** {r['patrolSummary']['obstaclesAvoided']}",
            "",
            "## 1. Ecosystem Health & AI Assessment",
            f"- **Marine Ecosystem Health Index:** {r['ecosystemAssessment']['ecosystemHealthIndex']} / 100",
            f"- **Water Quality Index (WQI):** {r['ecosystemAssessment']['waterQualityIndex']} / 100",
            f"- **Visual Ecology Score:** {r['ecosystemAssessment']['visualEcologyScore']} / 100",
            f"- **Ecological Risk Level:** **{r['ecosystemAssessment']['riskLevel']}**",
            "",
            "### AI Root-Cause Correlations",
            *[f"- **[{c['severity'].upper()}]** {c['summary']}" for c in r["ecosystemAssessment"]["correlations"]],
            "",
            f"## 2. Water Quality Telemetry ({r['waterQuality']['overallStatus']})",
            "| Parameter | Reading |",
            "| --- | --- |",
            f"| Temperature | {r['waterQuality']['temperatureC']} °C |",
            f"| pH Level | {r['waterQuality']['ph']} |",
            f"| Turbidity | {r['waterQuality']['turbidityNTU']} NTU |",
            f"| Dissolved Oxygen | {r['waterQuality']['dissolvedOxygenMgL']} mg/L |",
            "",
            "## 3. Computer Vision Ecological Totals",
            f"- **Frames Analyzed:** {r['visionSummary']['framesAnalyzed']}",
            f"- **Organisms Observed:** {r['visionSummary']['organismsObserved']} (**Diseased/Abnormal:** {r['visionSummary']['diseasedOrganisms']})",
            f"- **Coral Patches Observed:** {r['visionSummary']['coralPatchesObserved']} (**Damaged/Bleached:** {r['visionSummary']['damagedOrBleachedCoral']})",
            f"- **Pollution Items Detected:** {r['visionSummary']['pollutionItemsDetected']}",
            "",
            "## 4. Conservation Recommendations",
            *[f"{i + 1}. {rec}" for i, rec in enumerate(r["conservationRecommendations"])],
            "",
            f"## 5. Recent Alerts ({r['activeAlertCount']} Active)",
            *(
                [
                    f"- **{a['id']} [{a['severity']}]** ({a['zoneName']}) — {a['title']}: {a['recommendation']}"
                    for a in r["recentAlerts"]
                ]
                if r["recentAlerts"]
                else ["- No alerts recorded yet."]
            ),
            "",
        ]
        return "\n".join(lines)


class SimulationService:
    def __init__(self, tick_interval_sec: float = 1.5) -> None:
        self.tick_interval_sec = tick_interval_sec
        self.lock = threading.Lock()
        self.robot = RobotNavigator()
        self.sensors = SensorMonitor()
        self.vision = VisionAnalyzer()
        self.ai = AIEngine()
        self.alerts = AlertEngine()
        self.reporter = ConservationReporter()
        self.scenario = SCENARIOS["healthy"]
        self.subscribers: set[queue.Queue[str]] = set()
        self._stop_event = threading.Event()
        self._thread: threading.Thread | None = None
        self.latest_state = self.tick()

    def start(self) -> None:
        if self._thread is not None:
            return

        def run_loop() -> None:
            while not self._stop_event.wait(self.tick_interval_sec):
                self.tick()

        self._thread = threading.Thread(target=run_loop, daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop_event.set()

    def tick(self) -> dict[str, Any]:
        with self.lock:
            robot_snap = self.robot.step(self.tick_interval_sec)
            sensor_snap = self.sensors.sample(self.scenario, robot_snap["depthM"])
            vision_snap = self.vision.analyze_patrol_frame(
                self.scenario, robot_snap["currentZone"], sensor_snap
            )
            ai_analysis = self.ai.analyze(sensor_snap, vision_snap, robot_snap)
            alert_snap = self.alerts.evaluate(
                sensor_snap, vision_snap, ai_analysis, robot_snap
            )

            self.latest_state = {
                "timestamp": utc_iso(),
                "scenario": {
                    "id": self.scenario["id"],
                    "name": self.scenario["name"],
                    "description": self.scenario["description"],
                },
                "scenariosAvailable": [
                    {"id": s["id"], "name": s["name"], "description": s["description"]}
                    for s in SCENARIOS.values()
                ],
                "robot": robot_snap,
                "sensors": sensor_snap,
                "vision": vision_snap,
                "aiAnalysis": ai_analysis,
                "alerts": alert_snap,
            }
            payload = json.dumps(self.latest_state)
            subs = list(self.subscribers)

        for q in subs:
            try:
                q.put_nowait(payload)
            except queue.Full:
                pass
        return self.latest_state

    def get_state(self) -> dict[str, Any]:
        with self.lock:
            return self.latest_state

    def subscribe(self) -> queue.Queue[str]:
        q: queue.Queue[str] = queue.Queue(maxsize=20)
        with self.lock:
            self.subscribers.add(q)
            q.put_nowait(json.dumps(self.latest_state))
        return q

    def unsubscribe(self, q: queue.Queue[str]) -> None:
        with self.lock:
            self.subscribers.discard(q)

    def set_scenario(self, scenario_id: str) -> dict[str, Any]:
        if scenario_id not in SCENARIOS:
            raise ValueError(f"Unknown scenario: {scenario_id}")
        with self.lock:
            self.scenario = SCENARIOS[scenario_id]
        return self.tick()

    def apply_control(self, action: str, payload: dict[str, Any]) -> dict[str, Any]:
        with self.lock:
            if action == "set_mode":
                self.robot.set_mode(str(payload.get("mode", "")))
            elif action == "pause":
                self.robot.set_paused(True)
            elif action == "resume":
                self.robot.set_paused(False)
            elif action == "jump_zone":
                self.robot.jump_to_zone(str(payload.get("zoneId", "")))
            elif action == "reset_mission":
                self.robot.reset()
                self.sensors.reset()
                self.vision.reset()
                self.alerts.reset()
                self.scenario = SCENARIOS["healthy"]
            else:
                raise ValueError(f"Unsupported control action: {action}")
        return self.tick()

    def acknowledge_alert(self, alert_id: str) -> dict[str, Any] | None:
        with self.lock:
            if alert_id == "ALL":
                count = self.alerts.acknowledge_all()
                result: dict[str, Any] = {"acknowledgedCount": count}
            else:
                found = self.alerts.acknowledge(alert_id)
                if not found:
                    return None
                result = found
            self.latest_state = {**self.latest_state, "alerts": self.alerts.get_snapshot()}
            payload = json.dumps(self.latest_state)
            subs = list(self.subscribers)

        for q in subs:
            try:
                q.put_nowait(payload)
            except queue.Full:
                pass
        return result

    def analyze_uploaded_image(self, payload: dict[str, Any]) -> dict[str, Any]:
        return self.vision.analyze_uploaded_image(payload)

    def generate_report(self, fmt: str = "json") -> tuple[str, str, str]:
        with self.lock:
            state = self.latest_state
            ts = int(time.time() * 1000)
            if fmt in ("markdown", "md"):
                return (
                    "text/markdown; charset=utf-8",
                    f"marine-conservation-report-{ts}.md",
                    self.reporter.build_markdown_report(state),
                )
            return (
                "application/json; charset=utf-8",
                f"marine-conservation-report-{ts}.json",
                json.dumps(self.reporter.build_json_report(state), indent=2),
            )


def make_handler(sim: SimulationService):
    class MarineDoctorHandler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, format: str, *args: Any) -> None:
            pass

        def _send_json(self, code: int, data: Any) -> None:
            body = json.dumps(data).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def _read_json_body(self) -> dict[str, Any]:
            length = int(self.headers.get("Content-Length", "0") or 0)
            if length > 1024 * 1024:
                raise ValueError("Request payload too large")
            if length == 0:
                return {}
            raw = self.rfile.read(length).decode("utf-8")
            return json.loads(raw) if raw.strip() else {}

        def _serve_static(self, req_path: str) -> None:
            rel = "index.html" if req_path == "/" else req_path.lstrip("/")
            resolved = (PUBLIC_DIR / rel).resolve()
            if not str(resolved).startswith(str(PUBLIC_DIR.resolve())):
                self.send_error(HTTPStatus.FORBIDDEN, "Forbidden")
                return
            if not resolved.is_file():
                self.send_error(HTTPStatus.NOT_FOUND, "Not Found")
                return
            content = resolved.read_bytes()
            ctype = MIME_TYPES.get(resolved.suffix, "application/octet-stream")
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(content)))
            self.end_headers()
            self.wfile.write(content)

        def do_GET(self) -> None:
            parsed = urlparse(self.path)
            pathname = parsed.path

            if pathname == "/api/health":
                self._send_json(200, {"status": "ok", "service": "autonomous-underwater-marine-doctor"})
                return

            if pathname == "/api/state":
                self._send_json(200, sim.get_state())
                return

            if pathname == "/api/stream":
                self.send_response(200)
                self.send_header("Content-Type", "text/event-stream; charset=utf-8")
                self.send_header("Cache-Control", "no-cache, no-transform")
                self.send_header("Connection", "keep-alive")
                self.end_headers()

                sub_q = sim.subscribe()
                try:
                    while True:
                        try:
                            msg = sub_q.get(timeout=15)
                            chunk = f"data: {msg}\n\n".encode("utf-8")
                        except queue.Empty:
                            chunk = b": keepalive\n\n"
                        self.wfile.write(chunk)
                        self.wfile.flush()
                except (BrokenPipeError, ConnectionResetError, OSError):
                    pass
                finally:
                    sim.unsubscribe(sub_q)
                return

            if pathname == "/api/report":
                qs = parse_qs(parsed.query)
                fmt = (qs.get("format") or ["json"])[0]
                ctype, filename, body_str = sim.generate_report(fmt)
                body = body_str.encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return

            self._serve_static(pathname)

        def do_POST(self) -> None:
            parsed = urlparse(self.path)
            pathname = parsed.path
            try:
                body = self._read_json_body()
                if pathname == "/api/scenario":
                    self._send_json(200, sim.set_scenario(str(body.get("scenarioId", ""))))
                    return
                if pathname == "/api/control":
                    self._send_json(200, sim.apply_control(str(body.get("action", "")), body))
                    return
                if pathname.startswith("/api/alerts/") and pathname.endswith("/ack"):
                    parts = pathname.split("/")
                    alert_id = parts[3] if len(parts) > 3 else ""
                    res = sim.acknowledge_alert(alert_id)
                    if res is None:
                        self._send_json(404, {"error": f"Alert {alert_id} not found"})
                        return
                    self._send_json(200, {"ok": True, "result": res})
                    return
                if pathname == "/api/analyze-image":
                    self._send_json(200, sim.analyze_uploaded_image(body))
                    return
                self._send_json(404, {"error": "Not Found"})
            except Exception as exc:
                self._send_json(400, {"error": str(exc) or "Bad Request"})

    return MarineDoctorHandler


def main() -> None:
    port = int(os.environ.get("PORT", "3000"))
    sim = SimulationService(tick_interval_sec=1.5)
    sim.start()
    server = ThreadingHTTPServer(("0.0.0.0", port), make_handler(sim))
    print(f"Autonomous Underwater Marine Doctor dashboard running at http://localhost:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down Autonomous Underwater Marine Doctor server...")
    finally:
        sim.stop()
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    main()
