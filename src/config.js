/**
 * Domain configuration, marine environmental baselines, patrol zones,
 * and diagnostic catalogs for the Autonomous Underwater Marine Doctor.
 */

export const WATER_THRESHOLDS = {
  temperature: {
    label: 'Temperature',
    unit: '°C',
    optimalMin: 22.0,
    optimalMax: 27.5,
    warningMin: 19.0,
    warningMax: 29.5,
    criticalMin: 16.0,
    criticalMax: 31.0,
  },
  ph: {
    label: 'pH Level',
    unit: 'pH',
    optimalMin: 7.9,
    optimalMax: 8.3,
    warningMin: 7.6,
    warningMax: 8.5,
    criticalMin: 7.3,
    criticalMax: 8.8,
  },
  turbidity: {
    label: 'Turbidity',
    unit: 'NTU',
    optimalMin: 0.2,
    optimalMax: 3.5,
    warningMin: 0.0,
    warningMax: 8.0,
    criticalMin: 0.0,
    criticalMax: 15.0,
  },
  dissolvedOxygen: {
    label: 'Dissolved Oxygen',
    unit: 'mg/L',
    optimalMin: 6.2,
    optimalMax: 9.0,
    warningMin: 4.8,
    warningMax: 10.5,
    criticalMin: 3.5,
    criticalMax: 12.0,
  },
};

export const PATROL_ZONES = [
  {
    id: 'zone-coral-garden',
    name: 'Coral Garden',
    x: 24,
    y: 28,
    depth: 12.5,
    radius: 14,
    habitat: 'Shallow Hard Coral Reef',
  },
  {
    id: 'zone-seagrass-meadow',
    name: 'Seagrass Meadow',
    x: 72,
    y: 24,
    depth: 8.0,
    radius: 13,
    habitat: 'Coastal Seagrass Nursery',
  },
  {
    id: 'zone-reef-crest',
    name: 'Eastern Reef Crest',
    x: 78,
    y: 72,
    depth: 18.0,
    radius: 15,
    habitat: 'Outer Barrier Coral Shelf',
  },
  {
    id: 'zone-kelp-channel',
    name: 'Kelp & Sponge Channel',
    x: 30,
    y: 74,
    depth: 22.5,
    radius: 14,
    habitat: 'Deep Current Bio-Corridor',
  },
  {
    id: 'zone-sanctuary-core',
    name: 'Sanctuary Core Hub',
    x: 50,
    y: 50,
    depth: 15.0,
    radius: 10,
    habitat: 'Central Monitoring Buoy & Dock',
  },
];

export const STATIC_OBSTACLES = [
  { id: 'obs-1', name: 'Basalt Pinnacles', x: 42, y: 34, radius: 4.5 },
  { id: 'obs-2', name: 'Sunken Reef Arch', x: 60, y: 60, radius: 5.0 },
  { id: 'obs-3', name: 'Boulder Outcrop', x: 22, y: 54, radius: 4.0 },
];

export const SCENARIOS = {
  healthy: {
    id: 'healthy',
    name: 'Balanced Reef Ecosystem',
    description: 'Nominal marine conditions with healthy biodiversity and clear water.',
    sensorBias: { temperature: 25.2, ph: 8.12, turbidity: 1.4, dissolvedOxygen: 7.4 },
    rates: { disease: 0.06, coralStress: 0.08, pollution: 0.05 },
  },
  bleaching: {
    id: 'bleaching',
    name: 'Thermal Coral Bleaching',
    description: 'Marine heatwave driving elevated water temperatures and coral bleaching.',
    sensorBias: { temperature: 30.8, ph: 7.88, turbidity: 2.6, dissolvedOxygen: 5.6 },
    rates: { disease: 0.22, coralStress: 0.78, pollution: 0.12 },
  },
  disease_outbreak: {
    id: 'disease_outbreak',
    name: 'Aquatic Disease & Hypoxia',
    description: 'Low dissolved oxygen and pathogen stress causing fish lesions and lethargy.',
    sensorBias: { temperature: 28.4, ph: 7.62, turbidity: 6.4, dissolvedOxygen: 3.4 },
    rates: { disease: 0.75, coralStress: 0.35, pollution: 0.22 },
  },
  pollution_surge: {
    id: 'pollution_surge',
    name: 'Plastic & Runoff Surge',
    description: 'High turbidity plume with heavy plastic waste and ghost-net accumulation.',
    sensorBias: { temperature: 26.5, ph: 7.52, turbidity: 13.8, dissolvedOxygen: 4.5 },
    rates: { disease: 0.34, coralStress: 0.42, pollution: 0.85 },
  },
};

export const ORGANISM_CATALOG = [
  { species: 'Clownfish (Amphiprion)', healthyStatus: 'Healthy Specimen' },
  { species: 'Blue Tang (Paracanthurus)', healthyStatus: 'Healthy Specimen' },
  { species: 'Parrotfish (Scaridae)', healthyStatus: 'Healthy Specimen' },
  { species: 'Hawksbill Turtle', healthyStatus: 'Healthy Specimen' },
  { species: 'Butterflyfish (Chaetodon)', healthyStatus: 'Healthy Specimen' },
];

export const DISEASE_CONDITIONS = [
  { code: 'FIN_ROT', label: 'Bacterial Fin Rot', severity: 'warning' },
  { code: 'WHITE_SPOT', label: 'Marine Ich (White Spot)', severity: 'critical' },
  { code: 'FUNGAL_LESION', label: 'Dermal Fungal Lesion', severity: 'warning' },
  { code: 'PARASITIC_COPEPODA', label: 'External Parasite Load', severity: 'warning' },
  { code: 'RESPIRATORY_DISTRESS', label: 'Hypoxic Gill Stress', severity: 'critical' },
];

export const CORAL_CONDITIONS = [
  { code: 'HEALTHY_CORAL', label: 'Healthy Pigmented Coral', severity: 'healthy' },
  { code: 'PARTIAL_BLEACHING', label: 'Partial Thermal Bleaching', severity: 'warning' },
  { code: 'SEVERE_BLEACHING', label: 'Severe Coral Bleaching', severity: 'critical' },
  { code: 'STRUCTURAL_DAMAGE', label: 'Broken / Damaged Reef Structure', severity: 'critical' },
  { code: 'ALGAL_OVERGROWTH', label: 'Turf Algae Smothering', severity: 'warning' },
];

export const POLLUTION_TYPES = [
  { code: 'PLASTIC_BOTTLE', label: 'Single-Use Plastic Bottle', severity: 'warning' },
  { code: 'PLASTIC_BAG', label: 'Drifting Plastic Film/Bag', severity: 'warning' },
  { code: 'GHOST_NET', label: 'Abandoned Ghost Fishing Net', severity: 'critical' },
  { code: 'MICRO_DEBRIS', label: 'Accumulated Polymer Debris', severity: 'warning' },
];
