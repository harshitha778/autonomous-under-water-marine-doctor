const VIEW_META = {
  dashboard: {
    title: 'Autonomous Underwater Marine Doctor',
    subtitle: 'AI-Powered Underwater Robotics, Water Quality, Coral & Marine Health Monitor',
  },
  species: {
    title: 'Marine Species Biodiversity',
    subtitle: 'Live species observations, habitat distribution & population health ratios',
  },
  'fish-health': {
    title: 'Fish Health Detection',
    subtitle: 'AI diagnosis of fin rot, marine ich, fungal lesions, parasites & hypoxic stress',
  },
  plastic: {
    title: 'Plastic & Pollution Detection',
    subtitle: 'Underwater plastic waste, drifting film & ghost fishing net localization',
  },
  coral: {
    title: 'Coral Health Monitoring',
    subtitle: 'Coral reef bleaching, discoloration, structural damage & algal overgrowth tracking',
  },
  'water-quality': {
    title: 'Water Quality Telemetry',
    subtitle: 'Temperature, pH, Turbidity & Dissolved Oxygen sensors with WQI scoring',
  },
  alerts: {
    title: 'Alerts & Notifications',
    subtitle: 'Automated early-warning alerts and conservation remediation recommendations',
  },
  reports: {
    title: 'Conservation Reports',
    subtitle: 'Structured ecological health assessments ready for export (.md / .json)',
  },
  database: {
    title: 'SQLite Database Storage',
    subtitle: 'Live telemetry, image metadata, CV detections, observations & alerts persisted to SQLite',
  },
};

const stateRef = {
  current: null,
  activeView: 'dashboard',
  alertFilter: 'all',
  animTick: 0,
  lastFrameProcessed: -1,
  speciesStats: new Map(), // species -> { total, healthy, abnormal, lastStatus, zones: Set }
  zoneBiodiversity: new Map(), // zoneName -> Set(species)
  fishLogs: [],
  plasticLogs: [],
  coralLogs: [],
};

const els = {
  sidebar: document.getElementById('sidebar'),
  sidebarNav: document.getElementById('sidebarNav'),
  sidebarAlertBadge: document.getElementById('sidebarAlertBadge'),
  sidebarAuvStatus: document.getElementById('sidebarAuvStatus'),
  sidebarZone: document.getElementById('sidebarZone'),
  sidebarDbRows: document.getElementById('sidebarDbRows'),
  btnToggleSidebar: document.getElementById('btnToggleSidebar'),
  pageTitle: document.getElementById('pageTitle'),
  pageSubtitle: document.getElementById('pageSubtitle'),

  connectionPulse: document.getElementById('connectionPulse'),
  scenarioSelect: document.getElementById('scenarioSelect'),
  btnPauseResume: document.getElementById('btnPauseResume'),
  btnReturnHome: document.getElementById('btnReturnHome'),
  btnReset: document.getElementById('btnReset'),
  btnExportMd: document.getElementById('btnExportMd'),
  btnExportJson: document.getElementById('btnExportJson'),
  btnCaptureToLab: document.getElementById('btnCaptureToLab'),
  btnAckAll: document.getElementById('btnAckAll'),
  alertFilterPills: document.getElementById('alertFilterPills'),
  imageUploadInput: document.getElementById('imageUploadInput'),

  kpiEcoHealth: document.getElementById('kpiEcoHealth'),
  kpiRiskBadge: document.getElementById('kpiRiskBadge'),
  kpiWqi: document.getElementById('kpiWqi'),
  kpiWaterStatus: document.getElementById('kpiWaterStatus'),
  kpiVisualScore: document.getElementById('kpiVisualScore'),
  kpiVisionTotals: document.getElementById('kpiVisionTotals'),
  kpiActiveAlerts: document.getElementById('kpiActiveAlerts'),
  kpiCriticalAlerts: document.getElementById('kpiCriticalAlerts'),
  kpiBattery: document.getElementById('kpiBattery'),
  kpiAuvMode: document.getElementById('kpiAuvMode'),
  kpiAuvMeta: document.getElementById('kpiAuvMeta'),

  camZoneLabel: document.getElementById('camZoneLabel'),
  navStatusLabel: document.getElementById('navStatusLabel'),
  avoidanceBadge: document.getElementById('avoidanceBadge'),
  navHeading: document.getElementById('navHeading'),
  navSpeed: document.getElementById('navSpeed'),
  navDepth: document.getElementById('navDepth'),
  navAvoided: document.getElementById('navAvoided'),

  sensorGrid: document.getElementById('sensorGrid'),
  statDiseasePct: document.getElementById('statDiseasePct'),
  statCoralPct: document.getElementById('statCoralPct'),
  statPollutionPct: document.getElementById('statPollutionPct'),
  correlationList: document.getElementById('correlationList'),
  incidentTableBody: document.getElementById('incidentTableBody'),
  alertsList: document.getElementById('alertsList'),

  underwaterCanvas: document.getElementById('underwaterCanvas'),
  radarCanvas: document.getElementById('radarCanvas'),
  labCanvas: document.getElementById('labCanvas'),
  labResults: document.getElementById('labResults'),
  visionLabHolder: document.getElementById('visionLabHolder'),
  visionLabPanel: document.getElementById('visionLabPanel'),
  fishLabSlot: document.getElementById('fishLabSlot'),
  plasticLabSlot: document.getElementById('plasticLabSlot'),
  coralLabSlot: document.getElementById('coralLabSlot'),

  speciesKpiStrip: document.getElementById('speciesKpiStrip'),
  speciesCatalogBody: document.getElementById('speciesCatalogBody'),
  speciesZoneCards: document.getElementById('speciesZoneCards'),

  fishHealthKpiStrip: document.getElementById('fishHealthKpiStrip'),
  fishConditionSummary: document.getElementById('fishConditionSummary'),
  fishHealthBody: document.getElementById('fishHealthBody'),

  plasticKpiStrip: document.getElementById('plasticKpiStrip'),
  plasticTypeSummary: document.getElementById('plasticTypeSummary'),
  plasticBody: document.getElementById('plasticBody'),

  coralKpiStrip: document.getElementById('coralKpiStrip'),
  coralConditionSummary: document.getElementById('coralConditionSummary'),
  coralBody: document.getElementById('coralBody'),

  waterQualityKpiStrip: document.getElementById('waterQualityKpiStrip'),
  waterQualityDetailGrid: document.getElementById('waterQualityDetailGrid'),
  waterHistoryBody: document.getElementById('waterHistoryBody'),

  btnReportRefresh: document.getElementById('btnReportRefresh'),
  btnReportMd: document.getElementById('btnReportMd'),
  btnReportJson: document.getElementById('btnReportJson'),
  reportPreview: document.getElementById('reportPreview'),

  databaseKpiStrip: document.getElementById('databaseKpiStrip'),
  dbPathLabel: document.getElementById('dbPathLabel'),
  dbTableSelect: document.getElementById('dbTableSelect'),
  btnDbRefresh: document.getElementById('btnDbRefresh'),
  dbRecordsHead: document.getElementById('dbRecordsHead'),
  dbRecordsBody: document.getElementById('dbRecordsBody'),
};

function severityBadgeClass(sev) {
  const s = String(sev || '').toLowerCase();
  if (s === 'critical' || s === 'high') return 'badge-critical';
  if (s === 'warning' || s === 'moderate') return 'badge-warning';
  return 'badge-optimal';
}

function escapeHtml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json();
}

function setActiveView(viewId, updateHash = true) {
  if (!VIEW_META[viewId]) viewId = 'dashboard';
  stateRef.activeView = viewId;

  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === viewId);
  });

  document.querySelectorAll('.view-section').forEach((sec) => {
    sec.classList.toggle('active', sec.id === `view-${viewId}`);
  });

  els.pageTitle.textContent = VIEW_META[viewId].title;
  els.pageSubtitle.textContent = VIEW_META[viewId].subtitle;

  // Mount shared Vision Lab into the active diagnostic view
  if (viewId === 'fish-health') {
    els.fishLabSlot.appendChild(els.visionLabPanel);
  } else if (viewId === 'plastic') {
    els.plasticLabSlot.appendChild(els.visionLabPanel);
  } else if (viewId === 'coral') {
    els.coralLabSlot.appendChild(els.visionLabPanel);
  } else {
    els.visionLabHolder.appendChild(els.visionLabPanel);
  }

  if (updateHash && window.location.hash !== `#${viewId}`) {
    history.replaceState(null, '', `#${viewId}`);
  }

  els.sidebar.classList.remove('open');

  if (stateRef.current) {
    renderActiveSubView(stateRef.current);
  }
}

function accumulateFrameDetections(data) {
  const frameId = data.vision?.frameId ?? 0;
  if (frameId === stateRef.lastFrameProcessed) return;
  if (frameId < stateRef.lastFrameProcessed) {
    // Mission was reset
    stateRef.speciesStats.clear();
    stateRef.zoneBiodiversity.clear();
    stateRef.fishLogs = [];
    stateRef.plasticLogs = [];
    stateRef.coralLogs = [];
  }
  stateRef.lastFrameProcessed = frameId;

  const zoneName = data.robot.currentZone.name;
  const timeStr = new Date(data.timestamp).toLocaleTimeString();

  for (const det of data.vision.detections || []) {
    if (det.category === 'organism') {
      const entry = stateRef.speciesStats.get(det.label) || {
        species: det.label,
        total: 0,
        healthy: 0,
        abnormal: 0,
        lastStatus: det.conditionLabel,
        lastSeverity: det.severity,
      };
      entry.total += 1;
      if (det.severity === 'healthy') entry.healthy += 1;
      else entry.abnormal += 1;
      entry.lastStatus = det.conditionLabel;
      entry.lastSeverity = det.severity;
      stateRef.speciesStats.set(det.label, entry);

      const zoneSet = stateRef.zoneBiodiversity.get(zoneName) || new Set();
      zoneSet.add(det.label);
      stateRef.zoneBiodiversity.set(zoneName, zoneSet);

      stateRef.fishLogs.unshift({
        time: timeStr,
        zone: zoneName,
        species: det.label,
        condition: det.conditionLabel,
        severity: det.severity,
        confidence: det.confidence,
      });
      if (stateRef.fishLogs.length > 40) stateRef.fishLogs.pop();
    } else if (det.category === 'pollution') {
      stateRef.plasticLogs.unshift({
        time: timeStr,
        zone: zoneName,
        label: det.label,
        severity: det.severity,
        confidence: det.confidence,
      });
      if (stateRef.plasticLogs.length > 40) stateRef.plasticLogs.pop();
    } else if (det.category === 'coral') {
      stateRef.coralLogs.unshift({
        time: timeStr,
        zone: zoneName,
        label: det.label,
        condition: det.conditionLabel,
        severity: det.severity,
        confidence: det.confidence,
      });
      if (stateRef.coralLogs.length > 40) stateRef.coralLogs.pop();
    }
  }
}

function connectStream() {
  const source = new EventSource('/api/stream');
  source.onopen = () => {
    els.connectionPulse.classList.remove('disconnected');
  };
  source.onmessage = (evt) => {
    const data = JSON.parse(evt.data);
    stateRef.current = data;
    accumulateFrameDetections(data);
    renderSharedChrome(data);
    renderActiveSubView(data);
  };
  source.onerror = () => {
    els.connectionPulse.classList.add('disconnected');
  };
}

function renderSharedChrome(data) {
  if (els.scenarioSelect.options.length === 0 && data.scenariosAvailable) {
    for (const sc of data.scenariosAvailable) {
      const opt = document.createElement('option');
      opt.value = sc.id;
      opt.textContent = sc.name;
      els.scenarioSelect.appendChild(opt);
    }
  }
  els.scenarioSelect.value = data.scenario.id;
  els.btnPauseResume.textContent = data.robot.paused ? 'Resume Patrol' : 'Pause Patrol';

  els.sidebarAlertBadge.textContent = `${data.alerts.activeCount}`;
  els.sidebarAuvStatus.textContent = data.robot.paused ? 'PAUSED' : data.robot.mode;
  els.sidebarZone.textContent = data.robot.currentZone.name;
  if (els.sidebarDbRows && data.database) {
    els.sidebarDbRows.textContent = `${data.database.totalRows} rows`;
  }
}

function renderActiveSubView(data) {
  switch (stateRef.activeView) {
    case 'dashboard':
      renderDashboardView(data);
      break;
    case 'species':
      renderSpeciesView(data);
      break;
    case 'fish-health':
      renderFishHealthView(data);
      break;
    case 'plastic':
      renderPlasticView(data);
      break;
    case 'coral':
      renderCoralView(data);
      break;
    case 'water-quality':
      renderWaterQualityView(data);
      break;
    case 'alerts':
      renderAlertsView(data);
      break;
    case 'reports':
      renderReportsView(data);
      break;
    case 'database':
      renderDatabaseView(data);
      break;
  }
}

function renderDashboardView(data) {
  const ai = data.aiAnalysis;
  els.kpiEcoHealth.textContent = `${ai.ecosystemHealthIndex}`;
  els.kpiRiskBadge.textContent = ai.riskLevel;
  els.kpiRiskBadge.className = `badge ${severityBadgeClass(ai.riskLevel)}`;

  els.kpiWqi.textContent = `${data.sensors.wqi}`;
  els.kpiWaterStatus.textContent = data.sensors.overallStatus;
  els.kpiWaterStatus.className = `badge ${severityBadgeClass(data.sensors.overallStatus)}`;

  els.kpiVisualScore.textContent = `${ai.visualEcologyScore}`;
  const t = data.vision.totals;
  els.kpiVisionTotals.textContent = `${t.framesAnalyzed} frames · ${t.diseasedOrganisms} diseased · ${t.pollutionItemsDetected} debris`;

  els.kpiActiveAlerts.textContent = `${data.alerts.activeCount}`;
  els.kpiCriticalAlerts.textContent = `${data.alerts.criticalActiveCount} critical`;
  els.kpiCriticalAlerts.className = `badge ${
    data.alerts.criticalActiveCount > 0 ? 'badge-critical' : 'badge-optimal'
  }`;

  els.kpiBattery.textContent = `${data.robot.batteryPct.toFixed(1)}%`;
  els.kpiAuvMode.textContent = data.robot.paused ? 'PAUSED' : data.robot.mode;
  els.kpiAuvMeta.textContent = `${data.robot.distanceTraveledM} m patrolled · ${data.robot.depthM} m depth`;

  els.camZoneLabel.textContent = `Zone: ${data.robot.currentZone.name} (${data.robot.currentZone.habitat}) · Frame #${data.vision.frameId}`;
  els.navStatusLabel.textContent = `En route to ${data.robot.targetZone.name} · Click any zone node to dispatch`;
  els.avoidanceBadge.textContent = data.robot.avoidanceActive
    ? `Avoiding ${data.robot.lastAvoidedObstacle}`
    : 'Sonar Clear';
  els.avoidanceBadge.className = `badge ${
    data.robot.avoidanceActive ? 'badge-warning' : 'badge-info'
  }`;

  els.navHeading.textContent = `${data.robot.headingDeg}°`;
  els.navSpeed.textContent = `${data.robot.speedKnots} kn`;
  els.navDepth.textContent = `${data.robot.depthM} m`;
  els.navAvoided.textContent = `${data.robot.obstacleAvoidedCount}`;

  renderSensorsInto(els.sensorGrid, data.sensors);
  renderAiInsights(data.aiAnalysis, data.vision);
  renderRadar(data.robot);
}

function renderSensorsInto(container, sensors) {
  const keys = ['temperature', 'ph', 'turbidity', 'dissolvedOxygen'];
  const history = sensors.history || [];

  container.innerHTML = keys
    .map((key) => {
      const p = sensors.parameters[key];
      const series = history.map((h) => h[key]);
      const spark = buildSparklineSvg(series, p.status);
      return `
        <div class="sensor-card">
          <div class="sensor-head">
            <span>${p.label}</span>
            <span class="badge ${severityBadgeClass(p.status)}">${p.status}</span>
          </div>
          <div class="sensor-val">${p.value} <small>${p.unit}</small></div>
          <div class="sensor-range">Optimal: ${p.optimalRange[0]}–${p.optimalRange[1]} ${p.unit}</div>
          ${spark}
        </div>
      `;
    })
    .join('');
}

function buildSparklineSvg(values, status) {
  if (!values.length) return '<svg class="sparkline"></svg>';
  const w = 220;
  const h = 40;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values
    .map((v, i) => {
      const x = values.length === 1 ? w : (i / (values.length - 1)) * w;
      const y = h - 4 - ((v - min) / span) * (h - 8);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const stroke =
    status === 'CRITICAL' ? '#f43f5e' : status === 'WARNING' ? '#f59e0b' : '#22d3ee';
  return `<svg class="sparkline" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
    <polyline fill="none" stroke="${stroke}" stroke-width="2" points="${pts}" />
  </svg>`;
}

function renderAiInsights(ai, vision) {
  els.statDiseasePct.textContent = `${ai.metrics.diseasePrevalencePct}%`;
  els.statCoralPct.textContent = `${ai.metrics.coralStressPct}%`;
  els.statPollutionPct.textContent = `${ai.metrics.pollutionDensityPct}%`;

  els.correlationList.innerHTML = ai.correlations
    .map((c) => `<li class="correlation-item ${c.severity}">${escapeHtml(c.summary)}</li>`)
    .join('');

  const incidents = vision.recentIncidents || [];
  els.incidentTableBody.innerHTML = incidents.length
    ? incidents
        .map(
          (inc) => `
        <tr>
          <td>${escapeHtml(inc.zoneName)}</td>
          <td>${escapeHtml(inc.category)}</td>
          <td><span class="badge ${severityBadgeClass(inc.severity)}">${escapeHtml(
            inc.conditionLabel
          )}</span></td>
          <td>${Math.round(inc.confidence * 100)}%</td>
        </tr>
      `
        )
        .join('')
    : '<tr><td colspan="4" class="muted">No abnormal detections logged yet.</td></tr>';
}

function renderSpeciesView(data) {
  const rows = Array.from(stateRef.speciesStats.values());
  const totalObs = data.vision.totals.organismsObserved;
  const healthyObs = totalObs - data.vision.totals.diseasedOrganisms;
  const speciesCount = rows.length;

  els.speciesKpiStrip.innerHTML = `
    <article class="kpi-card"><span class="kpi-label">Distinct Species Observed</span><div class="kpi-value-row"><strong>${speciesCount}</strong><span class="badge badge-info">Cataloged</span></div></article>
    <article class="kpi-card"><span class="kpi-label">Total Organism Sightings</span><div class="kpi-value-row"><strong>${totalObs}</strong></div></article>
    <article class="kpi-card"><span class="kpi-label">Healthy Specimens</span><div class="kpi-value-row"><strong>${healthyObs}</strong><span class="badge badge-optimal">Healthy</span></div></article>
    <article class="kpi-card"><span class="kpi-label">Current Habitat</span><div class="kpi-value-row"><strong>${escapeHtml(data.robot.currentZone.name)}</strong></div></article>
  `;

  els.speciesCatalogBody.innerHTML = rows.length
    ? rows
        .map(
          (r) => `
      <tr>
        <td><strong>${escapeHtml(r.species)}</strong></td>
        <td>${r.total}</td>
        <td>${r.healthy}</td>
        <td>${r.abnormal}</td>
        <td><span class="badge ${severityBadgeClass(r.lastSeverity)}">${escapeHtml(
            r.lastStatus
          )}</span></td>
      </tr>
    `
        )
        .join('')
    : '<tr><td colspan="5" class="muted">Collecting species sightings...</td></tr>';

  els.speciesZoneCards.innerHTML = data.robot.waypoints
    .map((wp) => {
      const seen = Array.from(stateRef.zoneBiodiversity.get(wp.name) || []);
      return `
        <div class="zone-card">
          <strong>${escapeHtml(wp.name)}</strong>
          <span class="muted">${escapeHtml(wp.habitat)} · ${wp.depth} m</span>
          <div>${
            seen.length
              ? seen.map((s) => `<span class="badge badge-info">${escapeHtml(s)}</span>`).join(' ')
              : '<span class="muted">Awaiting patrol sweep</span>'
          }</div>
        </div>
      `;
    })
    .join('');
}

function renderFishHealthView(data) {
  const t = data.vision.totals;
  const prev = data.aiAnalysis.metrics.diseasePrevalencePct;
  els.fishHealthKpiStrip.innerHTML = `
    <article class="kpi-card"><span class="kpi-label">Organisms Inspected</span><div class="kpi-value-row"><strong>${t.organismsObserved}</strong></div></article>
    <article class="kpi-card"><span class="kpi-label">Abnormal / Diseased</span><div class="kpi-value-row"><strong>${t.diseasedOrganisms}</strong><span class="badge ${t.diseasedOrganisms > 0 ? 'badge-warning' : 'badge-optimal'}">Flagged</span></div></article>
    <article class="kpi-card"><span class="kpi-label">Disease Prevalence</span><div class="kpi-value-row"><strong>${prev}%</strong><span class="badge ${prev > 25 ? 'badge-critical' : 'badge-optimal'}">${prev > 25 ? 'Elevated' : 'Nominal'}</span></div></article>
  `;

  const counts = countByKey(
    stateRef.fishLogs.filter((l) => l.severity !== 'healthy'),
    (l) => l.condition
  );
  els.fishConditionSummary.innerHTML = counts.length
    ? counts
        .map(
          ([cond, count]) =>
            `<div class="condition-pill"><span>${escapeHtml(cond)}</span><span class="badge badge-warning">${count}</span></div>`
        )
        .join('')
    : '<span class="muted">No fish pathology detections in recent frames.</span>';

  els.fishHealthBody.innerHTML = stateRef.fishLogs.length
    ? stateRef.fishLogs
        .map(
          (l) => `
      <tr>
        <td>${l.time}</td>
        <td>${escapeHtml(l.zone)}</td>
        <td>${escapeHtml(l.species)}</td>
        <td>${escapeHtml(l.condition)}</td>
        <td><span class="badge ${severityBadgeClass(l.severity)}">${l.severity}</span></td>
        <td>${Math.round(l.confidence * 100)}%</td>
      </tr>
    `
        )
        .join('')
    : '<tr><td colspan="6" class="muted">No fish health frames recorded yet.</td></tr>';
}

function renderPlasticView(data) {
  const t = data.vision.totals;
  const density = data.aiAnalysis.metrics.pollutionDensityPct;
  els.plasticKpiStrip.innerHTML = `
    <article class="kpi-card"><span class="kpi-label">Pollution Items Logged</span><div class="kpi-value-row"><strong>${t.pollutionItemsDetected}</strong><span class="badge ${t.pollutionItemsDetected > 0 ? 'badge-warning' : 'badge-optimal'}">Debris</span></div></article>
    <article class="kpi-card"><span class="kpi-label">Pollution Density</span><div class="kpi-value-row"><strong>${density}%</strong></div></article>
    <article class="kpi-card"><span class="kpi-label">Water Turbidity</span><div class="kpi-value-row"><strong>${data.sensors.current.turbidity} NTU</strong><span class="badge ${severityBadgeClass(data.sensors.parameters.turbidity.status)}">${data.sensors.parameters.turbidity.status}</span></div></article>
  `;

  const counts = countByKey(stateRef.plasticLogs, (l) => l.label);
  els.plasticTypeSummary.innerHTML = counts.length
    ? counts
        .map(
          ([type, count]) =>
            `<div class="condition-pill"><span>${escapeHtml(type)}</span><span class="badge badge-warning">${count}</span></div>`
        )
        .join('')
    : '<span class="muted">No underwater plastic debris detected yet.</span>';

  els.plasticBody.innerHTML = stateRef.plasticLogs.length
    ? stateRef.plasticLogs
        .map(
          (l) => `
      <tr>
        <td>${l.time}</td>
        <td>${escapeHtml(l.zone)}</td>
        <td>${escapeHtml(l.label)}</td>
        <td><span class="badge ${severityBadgeClass(l.severity)}">${l.severity}</span></td>
        <td>${Math.round(l.confidence * 100)}%</td>
      </tr>
    `
        )
        .join('')
    : '<tr><td colspan="5" class="muted">No plastic debris logs yet. Switch to "Plastic & Runoff Surge" scenario to simulate heavy debris.</td></tr>';
}

function renderCoralView(data) {
  const t = data.vision.totals;
  const stressPct = data.aiAnalysis.metrics.coralStressPct;
  els.coralKpiStrip.innerHTML = `
    <article class="kpi-card"><span class="kpi-label">Coral Patches Scanned</span><div class="kpi-value-row"><strong>${t.coralPatchesObserved}</strong></div></article>
    <article class="kpi-card"><span class="kpi-label">Bleached / Damaged</span><div class="kpi-value-row"><strong>${t.damagedOrBleachedCoral}</strong><span class="badge ${t.damagedOrBleachedCoral > 0 ? 'badge-warning' : 'badge-optimal'}">At Risk</span></div></article>
    <article class="kpi-card"><span class="kpi-label">Coral Stress Rate</span><div class="kpi-value-row"><strong>${stressPct}%</strong></div></article>
    <article class="kpi-card"><span class="kpi-label">Sea Temperature</span><div class="kpi-value-row"><strong>${data.sensors.current.temperature}°C</strong><span class="badge ${severityBadgeClass(data.sensors.parameters.temperature.status)}">${data.sensors.parameters.temperature.status}</span></div></article>
  `;

  const counts = countByKey(
    stateRef.coralLogs.filter((l) => l.severity !== 'healthy'),
    (l) => l.condition
  );
  els.coralConditionSummary.innerHTML = counts.length
    ? counts
        .map(
          ([cond, count]) =>
            `<div class="condition-pill"><span>${escapeHtml(cond)}</span><span class="badge badge-warning">${count}</span></div>`
        )
        .join('')
    : '<span class="muted">All scanned coral colonies appear healthy and pigmented.</span>';

  els.coralBody.innerHTML = stateRef.coralLogs.length
    ? stateRef.coralLogs
        .map(
          (l) => `
      <tr>
        <td>${l.time}</td>
        <td>${escapeHtml(l.zone)}</td>
        <td>${escapeHtml(l.label)}</td>
        <td>${escapeHtml(l.condition)}</td>
        <td><span class="badge ${severityBadgeClass(l.severity)}">${l.severity}</span></td>
        <td>${Math.round(l.confidence * 100)}%</td>
      </tr>
    `
        )
        .join('')
    : '<tr><td colspan="6" class="muted">Scanning coral reef zones...</td></tr>';
}

function renderWaterQualityView(data) {
  const s = data.sensors;
  els.waterQualityKpiStrip.innerHTML = `
    <article class="kpi-card"><span class="kpi-label">Water Quality Index</span><div class="kpi-value-row"><strong>${s.wqi} / 100</strong><span class="badge ${severityBadgeClass(s.overallStatus)}">${s.overallStatus}</span></div></article>
    <article class="kpi-card"><span class="kpi-label">Temperature</span><div class="kpi-value-row"><strong>${s.current.temperature} °C</strong><span class="badge ${severityBadgeClass(s.parameters.temperature.status)}">${s.parameters.temperature.status}</span></div></article>
    <article class="kpi-card"><span class="kpi-label">pH Level</span><div class="kpi-value-row"><strong>${s.current.ph}</strong><span class="badge ${severityBadgeClass(s.parameters.ph.status)}">${s.parameters.ph.status}</span></div></article>
    <article class="kpi-card"><span class="kpi-label">Dissolved Oxygen</span><div class="kpi-value-row"><strong>${s.current.dissolvedOxygen} mg/L</strong><span class="badge ${severityBadgeClass(s.parameters.dissolvedOxygen.status)}">${s.parameters.dissolvedOxygen.status}</span></div></article>
  `;

  renderSensorsInto(els.waterQualityDetailGrid, s);

  const hist = [...(s.history || [])].reverse().slice(0, 20);
  els.waterHistoryBody.innerHTML = hist
    .map(
      (h) => `
    <tr>
      <td>${new Date(h.timestamp).toLocaleTimeString()}</td>
      <td>${h.temperature}</td>
      <td>${h.ph}</td>
      <td>${h.turbidity}</td>
      <td>${h.dissolvedOxygen}</td>
      <td><span class="badge ${severityBadgeClass(h.overallStatus)}">${h.wqi}</span></td>
    </tr>
  `
    )
    .join('');
}

function renderAlertsView(data) {
  let alerts = data.alerts.alerts || [];
  if (stateRef.alertFilter === 'active') {
    alerts = alerts.filter((a) => !a.acknowledged);
  } else if (stateRef.alertFilter === 'critical') {
    alerts = alerts.filter((a) => a.severity === 'CRITICAL');
  }

  if (!alerts.length) {
    els.alertsList.innerHTML =
      '<p class="muted">No alerts match the selected filter.</p>';
    return;
  }

  els.alertsList.innerHTML = alerts
    .map(
      (a) => `
      <div class="alert-card ${a.severity} ${a.acknowledged ? 'acknowledged' : ''}">
        <div class="alert-head">
          <span class="alert-title">${escapeHtml(a.title)}</span>
          <span class="badge ${severityBadgeClass(a.severity)}">${a.severity}</span>
        </div>
        <div class="alert-meta">${a.id} · ${escapeHtml(a.zoneName)} · ${new Date(
        a.timestamp
      ).toLocaleTimeString()}</div>
        <div>${escapeHtml(a.message)}</div>
        <div class="alert-rec"><strong>Action:</strong> ${escapeHtml(a.recommendation)}</div>
        ${
          a.acknowledged
            ? '<span class="muted">Acknowledged</span>'
            : `<button class="btn btn-small btn-secondary ack-btn" data-id="${a.id}">Acknowledge</button>`
        }
      </div>
    `
    )
    .join('');
}

function renderReportsView(data) {
  const ai = data.aiAnalysis;
  const s = data.sensors;
  const v = data.vision.totals;
  const r = data.robot;

  els.reportPreview.innerHTML = `
    <div class="report-block">
      <h3>Mission &amp; Ecological Summary</h3>
      <ul>
        <li><strong>Active Scenario:</strong> ${escapeHtml(data.scenario.name)}</li>
        <li><strong>Patrol Zone &amp; Depth:</strong> ${escapeHtml(r.currentZone.name)} (${r.depthM} m) — ${r.distanceTraveledM} m patrolled, ${r.obstacleAvoidedCount} obstacles avoided</li>
        <li><strong>Marine Ecosystem Health Index:</strong> ${ai.ecosystemHealthIndex} / 100 (Risk: <strong>${ai.riskLevel}</strong>)</li>
        <li><strong>Water Quality Index:</strong> ${s.wqi} / 100 (${s.overallStatus}) — Temp ${s.current.temperature}°C, pH ${s.current.ph}, Turbidity ${s.current.turbidity} NTU, DO ${s.current.dissolvedOxygen} mg/L</li>
      </ul>
    </div>
    <div class="report-block">
      <h3>Computer Vision Assessment Totals</h3>
      <ul>
        <li><strong>Frames Analyzed:</strong> ${v.framesAnalyzed}</li>
        <li><strong>Organisms Observed:</strong> ${v.organismsObserved} (Diseased/Abnormal: ${v.diseasedOrganisms})</li>
        <li><strong>Coral Patches Scanned:</strong> ${v.coralPatchesObserved} (Bleached/Damaged: ${v.damagedOrBleachedCoral})</li>
        <li><strong>Underwater Pollution Items Detected:</strong> ${v.pollutionItemsDetected}</li>
      </ul>
    </div>
    <div class="report-block">
      <h3>AI Root-Cause Correlations &amp; Active Alerts (${data.alerts.activeCount} Active)</h3>
      <ul>
        ${ai.correlations.map((c) => `<li><strong>[${c.severity.toUpperCase()}]</strong> ${escapeHtml(c.summary)}</li>`).join('')}
        ${data.alerts.alerts.slice(0, 5).map((a) => `<li><strong>${a.id} (${a.severity}):</strong> ${escapeHtml(a.title)} — ${escapeHtml(a.recommendation)}</li>`).join('')}
      </ul>
    </div>
  `;
}

function renderDatabaseView(data) {
  const db = data.database;
  if (!db) {
    els.databaseKpiStrip.innerHTML = '<div class="muted">Database telemetry unavailable.</div>';
    return;
  }
  const tables = db.tables || {};
  els.dbPathLabel.textContent = `Engine: ${db.engine} · File: ${db.path}`;
  els.databaseKpiStrip.innerHTML = `
    <article class="kpi-card"><span class="kpi-label">Total Persisted Rows</span><div class="kpi-value-row"><strong>${db.totalRows}</strong><span class="badge badge-optimal">CONNECTED</span></div><span class="kpi-sub">Across 7 SQLite tables</span></article>
    <article class="kpi-card"><span class="kpi-label">water_quality</span><div class="kpi-value-row"><strong>${tables.water_quality ?? 0}</strong></div><span class="kpi-sub">Sensor telemetry logs</span></article>
    <article class="kpi-card"><span class="kpi-label">robot_status</span><div class="kpi-value-row"><strong>${tables.robot_status ?? 0}</strong></div><span class="kpi-sub">AUV navigation states</span></article>
    <article class="kpi-card"><span class="kpi-label">marine_detections</span><div class="kpi-value-row"><strong>${tables.marine_detections ?? 0}</strong></div><span class="kpi-sub">Organism CV detections</span></article>
    <article class="kpi-card"><span class="kpi-label">env_observations &amp; alerts</span><div class="kpi-value-row"><strong>${(tables.environmental_observations ?? 0) + (tables.alerts ?? 0)}</strong></div><span class="kpi-sub">${tables.environmental_observations ?? 0} obs · ${tables.alerts ?? 0} alerts</span></article>
  `;
  if (!stateRef.dbLoading) {
    loadDatabaseTable(els.dbTableSelect.value);
  }
}

async function loadDatabaseTable(tableName) {
  stateRef.dbLoading = true;
  try {
    const res = await fetch(`/api/database/records?table=${encodeURIComponent(tableName)}&limit=20`);
    if (!res.ok) return;
    const payload = await res.json();
    const rows = payload.rows || [];
    if (!rows.length) {
      els.dbRecordsHead.innerHTML = '';
      els.dbRecordsBody.innerHTML = '<tr><td class="muted">No records in this table yet.</td></tr>';
      return;
    }
    const cols = Object.keys(rows[0]);
    els.dbRecordsHead.innerHTML = `<tr>${cols.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr>`;
    els.dbRecordsBody.innerHTML = rows
      .map(
        (r) =>
          `<tr>${cols
            .map((c) => `<td>${escapeHtml(r[c] === null || r[c] === undefined ? 'NULL' : String(r[c]))}</td>`)
            .join('')}</tr>`
      )
      .join('');
  } finally {
    stateRef.dbLoading = false;
  }
}

function countByKey(items, keyFn) {
  const map = new Map();
  for (const item of items) {
    const k = keyFn(item);
    map.set(k, (map.get(k) || 0) + 1);
  }
  return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
}

function renderRadar(robot) {
  const canvas = els.radarCanvas;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = '#04101d';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
  ctx.lineWidth = 1;
  for (let gx = 40; gx < w; gx += 40) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  for (let gy = 40; gy < h; gy += 40) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }

  const toPx = (pt) => ({ x: (pt.x / 100) * w, y: (pt.y / 100) * h });

  ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  robot.waypoints.forEach((wp, idx) => {
    const p = toPx(wp);
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);

  for (const obs of robot.obstacles) {
    const p = toPx(obs);
    const r = (obs.radius / 100) * w;
    ctx.fillStyle = 'rgba(244, 63, 94, 0.2)';
    ctx.strokeStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  for (const wp of robot.waypoints) {
    const p = toPx(wp);
    const isTarget = wp.id === robot.targetZone.id;
    ctx.fillStyle = isTarget ? 'rgba(34, 211, 238, 0.22)' : 'rgba(16, 185, 129, 0.12)';
    ctx.strokeStyle = isTarget ? '#22d3ee' : '#10b981';
    ctx.lineWidth = isTarget ? 2 : 1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#cde6ff';
    ctx.font = '11px Segoe UI, sans-serif';
    ctx.fillText(wp.name, p.x - 28, p.y - 18);
  }

  if (robot.trail.length > 1) {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    robot.trail.forEach((pt, idx) => {
      const p = toPx(pt);
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
  }

  const auv = toPx(robot.position);
  const rad = (robot.headingDeg * Math.PI) / 180;
  ctx.fillStyle = robot.avoidanceActive
    ? 'rgba(245, 158, 11, 0.22)'
    : 'rgba(34, 211, 238, 0.16)';
  ctx.beginPath();
  ctx.moveTo(auv.x, auv.y);
  ctx.arc(auv.x, auv.y, 44, rad - 0.42, rad + 0.42);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.translate(auv.x, auv.y);
  ctx.rotate(rad);
  ctx.fillStyle = '#22d3ee';
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(-7, -6);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-7, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function animateUnderwaterCamera() {
  stateRef.animTick += 1;
  const canvas = els.underwaterCanvas;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const data = stateRef.current;

  const turbidity = data ? data.sensors.current.turbidity : 1.5;
  const hazeAlpha = Math.min(0.45, turbidity / 28);
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, turbidity > 8 ? '#0e3c45' : '#083b5c');
  grad.addColorStop(1, '#031526');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const t = stateRef.animTick * 0.03;
  ctx.fillStyle = 'rgba(103, 232, 249, 0.05)';
  for (let i = 0; i < 6; i++) {
    const xBase = ((i * 150 + Math.sin(t + i) * 35) % (w + 100)) - 50;
    ctx.beginPath();
    ctx.moveTo(xBase, 0);
    ctx.lineTo(xBase + 55, 0);
    ctx.lineTo(xBase + 130, h);
    ctx.lineTo(xBase + 35, h);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#072235';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.84);
  for (let x = 0; x <= w; x += 40) {
    ctx.lineTo(x, h * 0.84 + Math.sin(x * 0.02 + 1) * 9);
  }
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(207, 250, 254, 0.28)';
  for (let p = 0; p < 28; p++) {
    const px = (p * 73 + stateRef.animTick * (0.4 + (p % 3) * 0.2)) % w;
    const py = (p * 47 + Math.sin(t + p) * 14) % (h * 0.85);
    ctx.fillRect(px, py, 2, 2);
  }

  if (data && data.vision && data.vision.detections) {
    for (const det of data.vision.detections) {
      const bx = det.bbox.x * w;
      const by = det.bbox.y * h;
      const bw = det.bbox.w * w;
      const bh = det.bbox.h * h;

      if (det.category === 'organism') {
        drawFish(ctx, bx + bw / 2, by + bh / 2, det.severity !== 'healthy', stateRef.animTick);
      } else if (det.category === 'coral') {
        drawCoral(ctx, bx, by, bw, bh, det.conditionCode);
      } else if (det.category === 'pollution') {
        drawPollution(ctx, bx + bw / 2, by + bh / 2, det.conditionCode);
      }

      const color =
        det.severity === 'critical'
          ? '#f43f5e'
          : det.severity === 'warning'
          ? '#f59e0b'
          : '#10b981';

      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, bw, bh);

      const tag = `${det.conditionLabel} (${Math.round(det.confidence * 100)}%)`;
      ctx.font = 'bold 11px Segoe UI, sans-serif';
      const textW = ctx.measureText(tag).width + 10;
      ctx.fillStyle = 'rgba(4, 12, 23, 0.82)';
      ctx.fillRect(bx, Math.max(4, by - 20), textW, 18);
      ctx.fillStyle = color;
      ctx.fillText(tag, bx + 5, Math.max(17, by - 7));
    }
  }

  if (hazeAlpha > 0.02) {
    ctx.fillStyle = `rgba(38, 76, 74, ${hazeAlpha.toFixed(2)})`;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 26, 0, Math.PI * 2);
  ctx.moveTo(w / 2 - 38, h / 2);
  ctx.lineTo(w / 2 - 14, h / 2);
  ctx.moveTo(w / 2 + 14, h / 2);
  ctx.lineTo(w / 2 + 38, h / 2);
  ctx.stroke();

  requestAnimationFrame(animateUnderwaterCamera);
}

function drawFish(ctx, cx, cy, isAbnormal, tick) {
  const bob = Math.sin(tick * 0.1 + cx) * 4;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.fillStyle = isAbnormal ? '#fb923c' : '#38bdf8';
  ctx.beginPath();
  ctx.ellipse(0, 0, 26, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-24, 0);
  ctx.lineTo(-38, -10);
  ctx.lineTo(-38, 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#04101d';
  ctx.beginPath();
  ctx.arc(14, -3, 2.5, 0, Math.PI * 2);
  ctx.fill();
  if (isAbnormal) {
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(-4, 2, 4, 0, Math.PI * 2);
    ctx.arc(5, -4, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCoral(ctx, x, y, w, h, code) {
  const bleached = code.includes('BLEACHING');
  const damaged = code === 'STRUCTURAL_DAMAGE';
  ctx.fillStyle = bleached ? '#e2e8f0' : damaged ? '#94a3b8' : '#fb7185';
  for (let i = 0; i < 5; i++) {
    const bx = x + 15 + i * (w / 5.5);
    const branchH = damaged && i % 2 === 0 ? h * 0.45 : h * 0.85;
    ctx.beginPath();
    ctx.roundRect(bx, y + h - branchH, 16, branchH, 8);
    ctx.fill();
  }
}

function drawPollution(ctx, cx, cy, code) {
  ctx.save();
  ctx.translate(cx, cy);
  if (code === 'GHOST_NET') {
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    for (let i = -20; i <= 20; i += 8) {
      ctx.beginPath();
      ctx.moveTo(i, -18);
      ctx.lineTo(i + 6, 18);
      ctx.moveTo(-22, i * 0.7);
      ctx.lineTo(22, i * 0.7);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.fillRect(-10, -16, 20, 30);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-5, -21, 10, 5);
  }
  ctx.restore();
}

function extractPixelMetrics(canvas) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  const img = ctx.getImageData(0, 0, width, height).data;

  let bleachingCount = 0;
  let lesionRedCount = 0;
  let plasticEdgeCount = 0;
  let greenCastCount = 0;
  let brightnessSum = 0;
  const totalPixels = width * height;

  const cols = 4;
  const rows = 3;
  const gridScores = Array.from({ length: rows }, () => Array(cols).fill(0));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const r = img[idx];
      const g = img[idx + 1];
      const b = img[idx + 2];

      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
      const lum = (r + g + b) / (3 * 255);
      brightnessSum += lum;

      const gx = Math.min(cols - 1, Math.floor((x / width) * cols));
      const gy = Math.min(rows - 1, Math.floor((y / height) * rows));

      if (lum > 0.72 && sat < 0.22) {
        bleachingCount += 1;
        gridScores[gy][gx] += 1;
      }
      if (r > 155 && r > g * 1.45 && r > b * 1.45) {
        lesionRedCount += 1;
        gridScores[gy][gx] += 2;
      }
      if (g > b * 1.15 && g > r * 1.1) {
        greenCastCount += 1;
      }
      if (x > 0) {
        const prevIdx = idx - 4;
        const diff =
          Math.abs(r - img[prevIdx]) +
          Math.abs(g - img[prevIdx + 1]) +
          Math.abs(b - img[prevIdx + 2]);
        if (diff > 135 && sat < 0.35) {
          plasticEdgeCount += 1;
          gridScores[gy][gx] += 1.5;
        }
      }
    }
  }

  const cellPixels = totalPixels / (cols * rows);
  const hotspots = [];
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const intensity = gridScores[gy][gx] / cellPixels;
      if (intensity > 0.08) {
        hotspots.push({
          x: Number((gx / cols).toFixed(2)),
          y: Number((gy / rows).toFixed(2)),
          w: Number((1 / cols).toFixed(2)),
          h: Number((1 / rows).toFixed(2)),
          intensity: Number(intensity.toFixed(2)),
        });
      }
    }
  }

  const avgLum = brightnessSum / totalPixels;
  return {
    bleachingRatio: bleachingCount / totalPixels,
    lesionRedRatio: lesionRedCount / totalPixels,
    plasticEdgeRatio: plasticEdgeCount / totalPixels,
    greenCastRatio: greenCastCount / totalPixels,
    turbidityIndex: Math.min(1, (greenCastCount / totalPixels) * 0.7 + (1 - Math.abs(avgLum - 0.5)) * 0.25),
    hotspots,
  };
}

async function runLabAnalysis(fileName) {
  const metrics = extractPixelMetrics(els.labCanvas);
  const result = await postJson('/api/analyze-image', {
    fileName,
    width: els.labCanvas.width,
    height: els.labCanvas.height,
    metrics,
  });

  const ctx = els.labCanvas.getContext('2d');
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2;
  for (const box of result.hotspots || []) {
    ctx.strokeRect(
      box.x * els.labCanvas.width,
      box.y * els.labCanvas.height,
      box.w * els.labCanvas.width,
      box.h * els.labCanvas.height
    );
  }

  els.labResults.innerHTML = `
    <div class="lab-finding">
      <strong>Visual Health Score: ${result.visualHealthScore} / 100</strong>
      <div class="muted">${escapeHtml(result.fileName)} · ${result.resolution}</div>
      <div class="muted">Bleaching: ${result.metrics.bleachingPct}% · Lesions: ${result.metrics.lesionPct}% · Polymer Edges: ${result.metrics.plasticPct}%</div>
    </div>
    ${result.findings
      .map(
        (f) => `
      <div class="lab-finding">
        <div class="alert-head">
          <strong>${escapeHtml(f.condition)}</strong>
          <span class="badge ${severityBadgeClass(f.severity)}">${Math.round(
          f.confidence * 100
        )}%</span>
        </div>
        <div class="muted">${escapeHtml(f.evidence)}</div>
      </div>
    `
      )
      .join('')}
  `;
}

function renderLabSample(sampleType) {
  const canvas = els.labCanvas;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = '#093954';
  ctx.fillRect(0, 0, w, h);

  if (sampleType === 'bleaching') {
    ctx.fillStyle = '#f1f5f9';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.roundRect(35 + i * 44, 90 + (i % 2) * 20, 26, 110, 12);
      ctx.fill();
    }
    runLabAnalysis('sample-coral-bleaching.png');
  } else if (sampleType === 'disease') {
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.ellipse(w / 2, h / 2, 95, 42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(w / 2 - 20, h / 2 - 5, 18, 0, Math.PI * 2);
    ctx.arc(w / 2 + 28, h / 2 + 12, 14, 0, Math.PI * 2);
    ctx.fill();
    runLabAnalysis('sample-fish-lesion.png');
  } else if (sampleType === 'plastic') {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(60, 50, 50, 110);
    ctx.fillRect(180, 75, 75, 80);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.strokeRect(60, 50, 50, 110);
    ctx.strokeRect(180, 75, 75, 80);
    runLabAnalysis('sample-plastic-debris.png');
  }
}

// --- Event Listeners ---
els.sidebarNav.addEventListener('click', (e) => {
  const btn = e.target.closest('.nav-item');
  if (!btn) return;
  setActiveView(btn.dataset.view);
});

els.btnToggleSidebar.addEventListener('click', () => {
  els.sidebar.classList.toggle('open');
});

els.scenarioSelect.addEventListener('change', (e) => {
  postJson('/api/scenario', { scenarioId: e.target.value });
});

els.btnPauseResume.addEventListener('click', () => {
  const paused = stateRef.current?.robot?.paused;
  postJson('/api/control', { action: paused ? 'resume' : 'pause' });
});

els.btnReturnHome.addEventListener('click', () => {
  postJson('/api/control', { action: 'set_mode', mode: 'RETURN_HOME' });
});

els.btnReset.addEventListener('click', () => {
  postJson('/api/control', { action: 'reset_mission' });
});

els.btnExportMd.addEventListener('click', () => {
  window.location.href = '/api/report?format=markdown';
});

els.btnExportJson.addEventListener('click', () => {
  window.location.href = '/api/report?format=json';
});

els.btnReportMd.addEventListener('click', () => {
  window.location.href = '/api/report?format=markdown';
});

els.btnReportJson.addEventListener('click', () => {
  window.location.href = '/api/report?format=json';
});

els.btnReportRefresh.addEventListener('click', () => {
  if (stateRef.current) renderReportsView(stateRef.current);
});

els.dbTableSelect.addEventListener('change', () => {
  loadDatabaseTable(els.dbTableSelect.value);
});

els.btnDbRefresh.addEventListener('click', () => {
  loadDatabaseTable(els.dbTableSelect.value);
});

els.btnAckAll.addEventListener('click', () => {
  postJson('/api/alerts/ALL/ack', {});
});

els.alertFilterPills.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-filter]');
  if (!btn) return;
  stateRef.alertFilter = btn.dataset.filter;
  els.alertFilterPills.querySelectorAll('button').forEach((b) => {
    b.className =
      b.dataset.filter === stateRef.alertFilter
        ? 'btn btn-small btn-primary'
        : 'btn btn-small btn-secondary';
  });
  if (stateRef.current) renderAlertsView(stateRef.current);
});

els.alertsList.addEventListener('click', (e) => {
  const btn = e.target.closest('.ack-btn');
  if (!btn) return;
  postJson(`/api/alerts/${btn.dataset.id}/ack`, {});
});

els.radarCanvas.addEventListener('click', (e) => {
  if (!stateRef.current) return;
  const rect = els.radarCanvas.getBoundingClientRect();
  const clickX = ((e.clientX - rect.left) / rect.width) * 100;
  const clickY = ((e.clientY - rect.top) / rect.height) * 100;

  let nearest = null;
  let best = Infinity;
  for (const wp of stateRef.current.robot.waypoints) {
    const d = Math.hypot(wp.x - clickX, wp.y - clickY);
    if (d < best) {
      best = d;
      nearest = wp;
    }
  }
  if (nearest && best < 15) {
    postJson('/api/control', { action: 'jump_zone', zoneId: nearest.id });
  }
});

els.btnCaptureToLab.addEventListener('click', () => {
  const ctx = els.labCanvas.getContext('2d');
  ctx.drawImage(
    els.underwaterCanvas,
    0,
    0,
    els.labCanvas.width,
    els.labCanvas.height
  );
  setActiveView('fish-health');
  runLabAnalysis(`live-auv-frame-${stateRef.current?.vision?.frameId || 0}.png`);
});

els.imageUploadInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const ctx = els.labCanvas.getContext('2d');
      ctx.clearRect(0, 0, els.labCanvas.width, els.labCanvas.height);
      ctx.drawImage(img, 0, 0, els.labCanvas.width, els.labCanvas.height);
      runLabAnalysis(file.name);
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
});

document.querySelectorAll('[data-sample]').forEach((btn) => {
  btn.addEventListener('click', () => {
    renderLabSample(btn.dataset.sample);
  });
});

// Initialize route from URL hash if present
const initialHash = window.location.hash.replace('#', '');
if (initialHash && VIEW_META[initialHash]) {
  setActiveView(initialHash, false);
}

connectStream();
requestAnimationFrame(animateUnderwaterCamera);
