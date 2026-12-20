import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SimulationService } from './src/simulationService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('Request payload too large'));
      }
    });
    req.on('end', () => {
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function serveStaticFile(reqPath, res) {
  const safePath = reqPath === '/' ? '/index.html' : reqPath;
  const resolved = path.resolve(PUBLIC_DIR, `.${safePath}`);
  if (!resolved.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(resolved, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    const ext = path.extname(resolved);
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    });
    res.end(content);
  });
}

export function createAppServer(simulation = new SimulationService()) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://localhost');
    const pathname = url.pathname;

    try {
      if (req.method === 'GET' && pathname === '/api/health') {
        return sendJson(res, 200, {
          status: 'ok',
          service: 'autonomous-underwater-marine-doctor',
          database: simulation.getDatabaseSummary(),
        });
      }

      if (req.method === 'GET' && pathname === '/api/database/summary') {
        return sendJson(res, 200, simulation.getDatabaseSummary());
      }

      if (req.method === 'GET' && pathname === '/api/database/records') {
        const tableName = url.searchParams.get('table') || 'water_quality';
        const limit = Number(url.searchParams.get('limit') || 25);
        return sendJson(res, 200, simulation.getDatabaseRecords(tableName, limit));
      }

      if (req.method === 'GET' && pathname === '/api/state') {
        return sendJson(res, 200, simulation.getState());
      }

      if (req.method === 'GET' && pathname === '/api/stream') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        });
        res.write(`data: ${JSON.stringify(simulation.getState())}\n\n`);
        const unsubscribe = simulation.subscribe((state) => {
          res.write(`data: ${JSON.stringify(state)}\n\n`);
        });
        req.on('close', () => {
          unsubscribe();
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/scenario') {
        const body = await readJsonBody(req);
        const state = simulation.setScenario(body.scenarioId);
        return sendJson(res, 200, state);
      }

      if (req.method === 'POST' && pathname === '/api/control') {
        const body = await readJsonBody(req);
        const state = simulation.applyControl(body.action, body);
        return sendJson(res, 200, state);
      }

      if (req.method === 'POST' && pathname.startsWith('/api/alerts/') && pathname.endsWith('/ack')) {
        const parts = pathname.split('/');
        const alertId = parts[3];
        const result = simulation.acknowledgeAlert(alertId);
        if (!result) {
          return sendJson(res, 404, { error: `Alert ${alertId} not found` });
        }
        return sendJson(res, 200, { ok: true, result });
      }

      if (req.method === 'POST' && pathname === '/api/analyze-image') {
        const body = await readJsonBody(req);
        const analysis = simulation.analyzeUploadedImage(body);
        return sendJson(res, 200, analysis);
      }

      if (req.method === 'GET' && pathname === '/api/report') {
        const format = url.searchParams.get('format') || 'json';
        const report = simulation.generateReport(format);
        res.writeHead(200, {
          'Content-Type': report.contentType,
          'Content-Disposition': `attachment; filename="${report.filename}"`,
          'Cache-Control': 'no-store',
        });
        res.end(report.body);
        return;
      }

      if (req.method === 'GET') {
        return serveStaticFile(pathname, res);
      }

      return sendJson(res, 405, { error: 'Method Not Allowed' });
    } catch (err) {
      return sendJson(res, 400, { error: err.message || 'Bad Request' });
    }
  });

  return { server, simulation };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const port = Number(process.env.PORT || 3000);
  const { server, simulation } = createAppServer();
  simulation.start();
  server.listen(port, () => {
    console.log(`Autonomous Underwater Marine Doctor dashboard running at http://localhost:${port}`);
  });
}
