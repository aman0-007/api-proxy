import net from 'node:net';
import crypto from 'node:crypto';

const stripBrackets = (host) => host.replace(/^\[|\]$/g, '');

/**
 * Protects the proxy from being used by anyone other than this app's own UI.
 *
 * - Host check: only "localhost", IP addresses and ALLOWED_HOSTS may reach the server.
 *   This blocks DNS-rebinding, where a malicious domain is re-pointed at 127.0.0.1.
 * - Origin check: browsers send Origin on cross-site requests; reject any that isn't us,
 *   so a web page you happen to visit can't drive the proxy.
 * - JSON only: a cross-site HTML form can't send application/json without a CORS preflight,
 *   which this server never approves.
 * - Optional token (PROXY_TOKEN): for LAN mode, so other devices on the network need it.
 */
export function requestGuard({ allowedHosts = [], token = '' } = {}) {
    const allowed = new Set(['localhost', ...allowedHosts.map(h => h.toLowerCase())]);
    const tokenBuf = token ? Buffer.from(token) : null;

    const hostnameOf = (hostHeader) => {
        try {
            return stripBrackets(new URL(`http://${hostHeader}`).hostname.toLowerCase());
        } catch {
            return null;
        }
    };

    const isAllowedHost = (hostHeader) => {
        const hostname = hostHeader && hostnameOf(hostHeader);
        if (!hostname) return false;
        return allowed.has(hostname) || hostname.endsWith('.localhost') || net.isIP(hostname) !== 0;
    };

    const tokenMatches = (given) => {
        if (!tokenBuf) return true;
        const givenBuf = Buffer.from(String(given || ''));
        return givenBuf.length === tokenBuf.length && crypto.timingSafeEqual(givenBuf, tokenBuf);
    };

    return (req, res, next) => {
        if (!isAllowedHost(req.headers.host)) {
            return res.status(403).type('text/plain').send('Host not allowed. Add it to ALLOWED_HOSTS to use this hostname.');
        }

        if (req.path.startsWith('/api/')) {
            const origin = req.headers.origin;
            if (origin) {
                let originHost = null;
                try { originHost = new URL(origin).host; } catch { /* "null" or malformed */ }
                if (originHost !== req.headers.host) {
                    return res.status(403).json({ error: 'Cross-origin requests are not allowed' });
                }
            }
            if (req.method === 'POST' && !req.is('application/json')) {
                return res.status(415).json({ error: 'Content-Type must be application/json' });
            }
            if (!tokenMatches(req.get('x-proxy-token'))) {
                return res.status(401).json({ error: 'Proxy token required', code: 'token_required' });
            }
        }
        next();
    };
}
