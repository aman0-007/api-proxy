const DEFAULT_TIMEOUT_MS = Number(process.env.PROXY_TIMEOUT_MS) || 30000;
const MIN_TIMEOUT_MS = 1000;
const MAX_TIMEOUT_MS = 5 * 60 * 1000;

const BINARY_TYPES = ['image/', 'audio/', 'video/', 'application/pdf', 'application/zip', 'application/octet-stream'];

const buildBody = ({ method, isMultipart, multipartFields, isBinary, binaryBody, binaryContentType, body }, headers) => {
    if (method === 'GET' || method === 'HEAD') return undefined;

    if (isMultipart && Array.isArray(multipartFields)) {
        const formData = new FormData();
        for (const field of multipartFields) {
            if (!field || !field.key) continue;
            if (field.type === 'file' && field.value) {
                const blob = new Blob([Buffer.from(field.value, 'base64')], { type: field.contentType || 'application/octet-stream' });
                formData.append(field.key, blob, field.filename || 'file.bin');
            } else {
                formData.append(field.key, field.value != null ? String(field.value) : '');
            }
        }
        // fetch sets the multipart boundary itself
        headers.delete('content-type');
        return formData;
    }
    if (isBinary && binaryBody) {
        if (!headers.has('content-type')) headers.set('content-type', binaryContentType || 'application/octet-stream');
        return Buffer.from(binaryBody, 'base64');
    }
    if (body !== undefined && body !== null && body !== '') {
        return typeof body === 'string' ? body : JSON.stringify(body);
    }
    return undefined;
};

const readHeaders = (headers) => {
    const out = {};
    headers.forEach((value, key) => {
        if (key !== 'set-cookie') out[key] = value;
    });
    // Multiple Set-Cookie headers can't be comma-joined (cookie dates contain commas)
    const cookies = headers.getSetCookie();
    if (cookies.length) out['set-cookie'] = cookies.length === 1 ? cookies[0] : cookies;
    return out;
};

const readBody = async (response) => {
    const contentType = response.headers.get('content-type') || '';
    if (BINARY_TYPES.some(t => contentType.includes(t))) {
        const buffer = Buffer.from(await response.arrayBuffer());
        return {
            _isBinary: true,
            mimeType: contentType,
            sizeBytes: buffer.length,
            dataUri: `data:${contentType};base64,${buffer.toString('base64')}`,
            preview: `[Binary Data: ${contentType || 'unknown'}, ${buffer.length} bytes]`
        };
    }
    const text = await response.text();
    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
};

export const handleProxyRequest = async (req, res) => {
    const {
        targetUrl,
        method = 'GET',
        headers = {},
        followRedirects = true,
        timeoutMs
    } = req.body || {};

    let url;
    try {
        url = new URL(targetUrl);
    } catch {
        return res.status(400).json({ error: 'Invalid URL', details: targetUrl ? `"${targetUrl}" is not a valid URL` : 'targetUrl is required' });
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        return res.status(400).json({ error: 'Invalid URL', details: 'Only http:// and https:// URLs are supported' });
    }

    const timeout = Math.min(MAX_TIMEOUT_MS, Math.max(MIN_TIMEOUT_MS, Number(timeoutMs) || DEFAULT_TIMEOUT_MS));

    // Abort the upstream request if the browser cancels / disconnects
    const clientGone = new AbortController();
    res.on('close', () => {
        if (!res.writableFinished) clientGone.abort();
    });

    try {
        const fetchHeaders = new Headers();
        Object.entries(headers).forEach(([k, v]) => {
            if (v !== undefined && v !== null) fetchHeaders.set(k, String(v));
        });

        const upperMethod = String(method).toUpperCase();
        const targetResponse = await fetch(url, {
            method: upperMethod,
            headers: fetchHeaders,
            body: buildBody({ ...req.body, method: upperMethod }, fetchHeaders),
            redirect: followRedirects === false ? 'manual' : 'follow',
            signal: AbortSignal.any([AbortSignal.timeout(timeout), clientGone.signal])
        });

        const data = await readBody(targetResponse);

        // Always reply 200: the real status lives in the payload. Mirroring it broke
        // 204/304 responses (Express strips their body, so the client JSON parse failed).
        res.status(200).json({
            status: targetResponse.status,
            statusText: targetResponse.statusText,
            headers: readHeaders(targetResponse.headers),
            url: targetResponse.url || url.href,
            redirected: targetResponse.redirected,
            data
        });
    } catch (error) {
        if (clientGone.signal.aborted) return; // nobody is listening any more

        if (error.name === 'TimeoutError') {
            return res.status(504).json({
                error: 'Request timed out',
                details: `No response within ${Math.round(timeout / 1000)}s`
            });
        }
        // Network errors: DNS failure, connection refused, TLS problems…
        res.status(502).json({
            error: 'Failed to proxy request',
            details: error.cause?.message || error.message
        });
    }
};
