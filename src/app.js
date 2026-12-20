import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import proxyRoutes from './routes/proxy.routes.js';
import { requestGuard } from './middleware/request-guard.js';

const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

export function createApp({ allowedHosts = [], token = '' } = {}) {
    const app = express();
    app.disable('x-powered-by');

    // No CORS middleware on purpose: the UI is served from this same origin,
    // and allowing other origins would let any website use the proxy.
    app.use(requestGuard({ allowedHosts, token }));
    app.use(express.json({ limit: '50mb' }));
    app.use(express.static(publicDir));

    app.use('/api', proxyRoutes);

    app.get('/health', (req, res) => {
        res.json({ status: 'ok' });
    });

    return app;
}
