import os from 'node:os';
import { createApp } from './app.js';

const lanMode = process.argv.includes('--lan');
const PORT = Number(process.env.PORT) || 3000;
// Local-only by default. `npm run dev:lan` (or HOST=0.0.0.0) exposes it to your network, e.g. for phone testing.
const HOST = process.env.HOST || (lanMode ? '0.0.0.0' : '127.0.0.1');
const TOKEN = process.env.PROXY_TOKEN || '';
const ALLOWED_HOSTS = (process.env.ALLOWED_HOSTS || '').split(',').map(h => h.trim()).filter(Boolean);

const app = createApp({ allowedHosts: ALLOWED_HOSTS, token: TOKEN });

app.listen(PORT, HOST, () => {
    const exposed = HOST !== '127.0.0.1' && HOST !== 'localhost' && HOST !== '::1';
    console.log(`API Client Pro running at http://localhost:${PORT}`);
    if (!exposed) return;

    Object.values(os.networkInterfaces()).flat()
        .filter(a => a && a.family === 'IPv4' && !a.internal)
        .forEach(a => console.log(`  on your network: http://${a.address}:${PORT}`));
    if (!TOKEN) {
        console.warn('Warning: reachable from your network without a token. Anyone on it can send requests through this proxy.');
        console.warn('Set PROXY_TOKEN=<secret> to require a token.');
    }
});
