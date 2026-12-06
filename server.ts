import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { BRAND_SUPPORT_PROFILES, createRouterAdapter } from './server/adapters/index.ts';
import { requireFirebaseAuth, type AuthenticatedRequest } from './server/auth.ts';
import { validateRouterTarget } from './server/networkGuard.ts';
import {
  createEncryptedSession,
  destroyOwnedSession,
  getOwnedSession,
  listOwnedSessionSummaries,
  updateSessionPassword,
} from './server/vault.ts';
import type { RouterBrand, RouterCredentials, WifiUpdatePayload } from './src/types/router.ts';

const app = express();
const PORT = 3000;

app.set('trust proxy', true);
app.use(express.json({ limit: '1mb' }));

// Public catalog endpoint: exposes brand capability matrices (no secrets or user data).
app.get('/api/adapters/catalog', (_req, res) => {
  res.json({ brands: Object.values(BRAND_SUPPORT_PROFILES) });
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'wifi-control-pro' });
});

// Connection diagnostics (authenticated, verifies target safety and probes LAN/remote router).
app.post('/api/routers/diagnostics', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
  const body = req.body as Partial<RouterCredentials>;
  const brand = (body.brand && body.brand in BRAND_SUPPORT_PROFILES ? body.brand : 'Other') as RouterBrand;
  const port = Number(body.port ?? BRAND_SUPPORT_PROFILES[brand].defaultPort);
  const validation = validateRouterTarget(String(body.ipAddress ?? ''), port);

  if (!validation.valid || !validation.normalizedHost) {
    res.status(400).json({ error: validation.reason ?? 'Invalid target host.' });
    return;
  }

  const credentials: RouterCredentials = {
    brand,
    model: String(body.model || 'Unknown Model').slice(0, 80),
    ipAddress: validation.normalizedHost,
    port,
    connectionMethod: body.connectionMethod ?? BRAND_SUPPORT_PROFILES[brand].recommendedMethod,
    username: String(body.username || 'admin').slice(0, 64),
    password: String(body.password || ''),
  };

  const adapter = createRouterAdapter(brand);
  const diagnostic = await adapter.runDiagnostics(credentials);
  res.json({ diagnostic, capabilities: adapter.getCapabilities() });
});

// Connect router & create server-side AES-256-GCM encrypted session.
app.post('/api/routers/connect', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
  const uid = req.user!.uid;
  const body = req.body as Partial<RouterCredentials> & { routerId?: string };
  const brand = (body.brand && body.brand in BRAND_SUPPORT_PROFILES ? body.brand : 'Other') as RouterBrand;
  const port = Number(body.port ?? BRAND_SUPPORT_PROFILES[brand].defaultPort);
  const validation = validateRouterTarget(String(body.ipAddress ?? ''), port);

  if (!validation.valid || !validation.normalizedHost) {
    res.status(400).json({ error: validation.reason ?? 'Invalid router IP or port.' });
    return;
  }

  if (!body.username || !body.password) {
    res.status(400).json({ error: 'Router admin username and password are required.' });
    return;
  }

  const credentials: RouterCredentials = {
    brand,
    model: String(body.model || 'Router').slice(0, 80),
    ipAddress: validation.normalizedHost,
    port,
    connectionMethod: body.connectionMethod ?? BRAND_SUPPORT_PROFILES[brand].recommendedMethod,
    username: String(body.username).slice(0, 64),
    password: String(body.password),
  };

  const adapter = createRouterAdapter(brand);
  const outcome = await adapter.connect(credentials);

  if (!outcome.connected) {
    res.status(422).json({
      connected: false,
      message: outcome.message,
      diagnostic: outcome.diagnostic,
      capabilities: adapter.getCapabilities(),
    });
    return;
  }

  const session = createEncryptedSession(
    uid,
    String(body.routerId || `router-${Date.now()}`),
    credentials,
    outcome.ubusSid,
    outcome.firmwareVersion,
  );

  res.json({
    connected: true,
    sessionId: session.sessionId,
    message: outcome.message,
    firmwareVersion: outcome.firmwareVersion ?? 'Verified',
    capabilities: adapter.getCapabilities(),
    diagnostic: outcome.diagnostic,
  });
});

app.get('/api/routers/sessions', requireFirebaseAuth, (req: AuthenticatedRequest, res) => {
  const uid = req.user!.uid;
  res.json({ sessions: listOwnedSessionSummaries(uid) });
});

app.post('/api/routers/sessions/:sessionId/disconnect', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
  const uid = req.user!.uid;
  const sessionId = String(req.params.sessionId);
  const owned = getOwnedSession(sessionId, uid);
  if (!owned) {
    res.status(404).json({ error: 'Router session not found or unauthorized.' });
    return;
  }
  const adapter = createRouterAdapter(owned.credentials.brand);
  await adapter.disconnect(owned.credentials, owned.record.adapterState.ubusSid);
  destroyOwnedSession(sessionId, uid);
  res.json({ disconnected: true });
});

app.get('/api/routers/sessions/:sessionId/telemetry', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
  const uid = req.user!.uid;
  const owned = getOwnedSession(String(req.params.sessionId), uid);
  if (!owned) {
    res.status(404).json({ error: 'Router session not found or unauthorized.' });
    return;
  }
  const adapter = createRouterAdapter(owned.credentials.brand);
  const sid = owned.record.adapterState.ubusSid;

  const [info, devices, wifi, traffic, security] = await Promise.all([
    adapter.getRouterInfo(owned.credentials, sid),
    adapter.getConnectedDevices(owned.credentials, sid),
    adapter.getWifiSettings(owned.credentials, sid),
    adapter.getTrafficStats(owned.credentials, sid),
    adapter.getSecurityAudit(owned.credentials, sid),
  ]);

  res.json({
    capabilities: adapter.getCapabilities(),
    info,
    devices,
    wifi,
    traffic,
    security,
  });
});

app.post('/api/routers/sessions/:sessionId/wifi', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
  const uid = req.user!.uid;
  const owned = getOwnedSession(String(req.params.sessionId), uid);
  if (!owned) {
    res.status(404).json({ error: 'Router session not found or unauthorized.' });
    return;
  }
  const adapter = createRouterAdapter(owned.credentials.brand);
  const result = await adapter.updateWifiSettings(
    owned.credentials,
    req.body as WifiUpdatePayload,
    owned.record.adapterState.ubusSid,
  );
  res.status(result.supported ? (result.success ? 200 : 400) : 501).json(result);
});

app.post('/api/routers/sessions/:sessionId/devices/access', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
  const uid = req.user!.uid;
  const owned = getOwnedSession(String(req.params.sessionId), uid);
  if (!owned) {
    res.status(404).json({ error: 'Router session not found or unauthorized.' });
    return;
  }
  const { macAddress, blocked } = req.body as { macAddress?: string; blocked?: boolean };
  if (!macAddress || typeof blocked !== 'boolean') {
    res.status(400).json({ error: 'macAddress and blocked boolean are required.' });
    return;
  }
  const adapter = createRouterAdapter(owned.credentials.brand);
  const result = await adapter.setDeviceAccess(
    owned.credentials,
    macAddress,
    blocked,
    owned.record.adapterState.ubusSid,
  );
  res.status(result.supported ? (result.success ? 200 : 400) : 501).json(result);
});

app.post('/api/routers/sessions/:sessionId/devices/bandwidth', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
  const uid = req.user!.uid;
  const owned = getOwnedSession(String(req.params.sessionId), uid);
  if (!owned) {
    res.status(404).json({ error: 'Router session not found or unauthorized.' });
    return;
  }
  const { macAddress, downloadKbps, uploadKbps } = req.body as {
    macAddress?: string;
    downloadKbps?: number | null;
    uploadKbps?: number | null;
  };
  if (!macAddress) {
    res.status(400).json({ error: 'macAddress is required.' });
    return;
  }
  const adapter = createRouterAdapter(owned.credentials.brand);
  const result = await adapter.setBandwidthLimit(
    owned.credentials,
    macAddress,
    downloadKbps ?? null,
    uploadKbps ?? null,
    owned.record.adapterState.ubusSid,
  );
  res.status(result.supported ? (result.success ? 200 : 400) : 501).json(result);
});

app.post('/api/routers/sessions/:sessionId/reboot', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
  const uid = req.user!.uid;
  const owned = getOwnedSession(String(req.params.sessionId), uid);
  if (!owned) {
    res.status(404).json({ error: 'Router session not found or unauthorized.' });
    return;
  }
  const adapter = createRouterAdapter(owned.credentials.brand);
  const result = await adapter.rebootRouter(owned.credentials, owned.record.adapterState.ubusSid);
  res.status(result.supported ? (result.success ? 200 : 400) : 501).json(result);
});

app.post('/api/routers/sessions/:sessionId/admin-password', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
  const uid = req.user!.uid;
  const owned = getOwnedSession(String(req.params.sessionId), uid);
  if (!owned) {
    res.status(404).json({ error: 'Router session not found or unauthorized.' });
    return;
  }
  const { newPassword } = req.body as { newPassword?: string };
  if (!newPassword || newPassword.length < 8) {
    res.status(400).json({ error: 'New router password must be at least 8 characters.' });
    return;
  }
  const adapter = createRouterAdapter(owned.credentials.brand);
  const result = await adapter.updateAdminPassword(
    owned.credentials,
    newPassword,
    owned.record.adapterState.ubusSid,
  );
  if (result.supported && result.success) {
    updateSessionPassword(String(req.params.sessionId), uid, newPassword);
  }
  res.status(result.supported ? (result.success ? 200 : 400) : 501).json(result);
});

async function startServer() {
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`WiFi Control Pro server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
