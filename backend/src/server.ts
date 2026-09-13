/// TrustLine Backend Server
/// Orchestrates Bazantic → CRE → Privy pipeline for agent-to-agent payments

import 'dotenv/config';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import verifyAndPayRouter from './routes/verify-and-pay.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendDir = path.resolve(__dirname, '../../frontend');

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(express.json());

// Serve static frontend dashboard
app.use(express.static(frontendDir));

// Request logging
app.use((req, _res, next) => {
  if (req.method !== 'GET' || !req.url.includes('/demo/')) {
    console.log(`[HTTP] ${req.method} ${req.url}`);
  }
  next();
});

// Routes
app.use('/api', verifyAndPayRouter);

// Health check
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    project: 'TrustLine',
    version: '1.0.0',
    description: 'Agent-to-agent payment protocol with confidential solvency verification',
    sponsors: ['Chainlink CRE', 'Privy', 'Bazantic'],
    timestamp: new Date().toISOString(),
  });
});

// Root redirect
app.get('/', (_req, res) => {
  res.json({
    name: 'TrustLine API',
    endpoints: {
      'POST /api/verify-and-pay': 'Main endpoint — verify solvency and release payment',
      'GET /api/demo/status/:dealId': 'Check deal status',
      'GET /api/demo/deals': 'List all deals',
      'GET /health': 'Health check',
    },
    docs: 'https://github.com/janshafin/TrustLine',
  });
});

// Start server
app.listen(Number(PORT), '0.0.0.0', () => {
  console.log(`
╔══════════════════════════════════════════════════════════╗
║                                                          ║
║   ████████╗██████╗ ██╗   ██╗███████╗████████╗            ║
║   ╚══██╔══╝██╔══██╗██║   ██║██╔════╝╚══██╔══╝            ║
║      ██║   ██████╔╝██║   ██║███████╗   ██║               ║
║      ██║   ██╔══██╗██║   ██║╚════██║   ██║               ║
║      ██║   ██║  ██║╚██████╔╝███████║   ██║               ║
║      ╚═╝   ╚═╝  ╚═╝ ╚═════╝ ╚══════╝   ╚═╝               ║
║                                                          ║
║   ██╗     ██╗███╗   ██╗███████╗                          ║
║   ██║     ██║████╗  ██║██╔════╝                          ║
║   ██║     ██║██╔██╗ ██║█████╗                            ║
║   ██║     ██║██║╚██╗██║██╔══╝                            ║
║   ███████╗██║██║ ╚████║███████╗                          ║
║   ╚══════╝╚═╝╚═╝  ╚═══╝╚══════╝                          ║
║                                                          ║
║   Agent-to-agent payments with confidential trust        ║
║   verification. ETHOnline 2026.                          ║
║                                                          ║
║   Server running on port ${String(PORT).padEnd(5)}                         ║
║   Sponsors: Chainlink CRE · Privy · Bazantic             ║
║                                                          ║
╚══════════════════════════════════════════════════════════╝
  `);
});

export default app;
