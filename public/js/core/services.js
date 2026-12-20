window.StorageService = {
    getDefaultProfiles() {
        return {
            activeProfile: 'Development',
            profiles: {
                'Development': {
                    'base_url': 'https://jsonplaceholder.typicode.com',
                    'api_key': 'dev_sec_98127391',
                    'userId': '1',
                    'authorName': 'Leanne Graham'
                },
                'Staging': {
                    'base_url': 'https://jsonplaceholder.typicode.com',
                    'api_key': 'staging_sec_55482310',
                    'userId': '1',
                    'authorName': 'Leanne Graham'
                },
                'Production': {
                    'base_url': 'https://jsonplaceholder.typicode.com',
                    'api_key': 'prod_live_token_7781',
                    'userId': '1',
                    'authorName': 'Leanne Graham'
                }
            }
        };
    },
    getProfilesData() {
        const stored = localStorage.getItem('apiEnvProfiles');
        if (stored) {
            try {
                const parsed = JSON.parse(stored);
                if (parsed && parsed.profiles && Object.keys(parsed.profiles).length > 0) {
                    if (!parsed.activeProfile || !parsed.profiles[parsed.activeProfile]) {
                        parsed.activeProfile = Object.keys(parsed.profiles)[0];
                    }
                    return parsed;
                }
            } catch (e) {}
        }
        // Seamless migration from legacy flat apiEnv
        const oldEnv = localStorage.getItem('apiEnv');
        if (oldEnv) {
            try {
                const parsedOld = JSON.parse(oldEnv);
                if (parsedOld && typeof parsedOld === 'object' && Object.keys(parsedOld).length > 0) {
                    const migrated = this.getDefaultProfiles();
                    migrated.profiles['Development'] = parsedOld;
                    this.setProfilesData(migrated);
                    return migrated;
                }
            } catch (e) {}
        }
        const defaults = this.getDefaultProfiles();
        this.setProfilesData(defaults);
        return defaults;
    },
    setProfilesData(data) {
        localStorage.setItem('apiEnvProfiles', JSON.stringify(data));
        window.dispatchEvent(new Event('envChanged'));
    },
    // Secret variables: values masked in the UI and left out of backups unless asked.
    // Stored as { secrets: { [profile]: [keys] } } next to the profiles.
    getSecretKeys(profile = null) {
        const data = this.getProfilesData();
        return (data.secrets || {})[profile || data.activeProfile] || [];
    },
    isSecret(key, profile = null) {
        return this.getSecretKeys(profile).includes(key);
    },
    getActiveProfileName() {
        return this.getProfilesData().activeProfile || 'Development';
    },
    setActiveProfile(name) {
        const data = this.getProfilesData();
        if (data.profiles[name]) {
            data.activeProfile = name;
            this.setProfilesData(data);
            window.dispatchEvent(new CustomEvent('profileChanged', { detail: { profile: name } }));
        }
    },
    getActiveEnv() {
        const data = this.getProfilesData();
        return (data.profiles && data.profiles[data.activeProfile]) || {};
    },
    // Merge variables into the active environment profile
    updateActiveEnv(vars) {
        const data = this.getProfilesData();
        data.profiles[data.activeProfile] = { ...(data.profiles[data.activeProfile] || {}), ...vars };
        this.setProfilesData(data);
    },
    get(key) {
        try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) { return []; }
    },
    set(key, val) {
        localStorage.setItem(key, JSON.stringify(val));
    },
    generateId() { return '_' + Math.random().toString(36).substr(2, 9); },
    applyEnv(str) {
        if (!str) return str;
        const env = this.getActiveEnv();
        return str.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (match, key) => env[key] !== undefined ? env[key] : match);
    },
    // Substitute variables in every string of an object (keys too); file contents are left alone
    applyEnvDeep(value) {
        if (typeof value === 'string') return this.applyEnv(value);
        if (Array.isArray(value)) return value.map(v => this.applyEnvDeep(v));
        if (value && typeof value === 'object') {
            return Object.fromEntries(Object.entries(value).map(([k, v]) =>
                [this.applyEnv(k), (k === 'base64' || (k === 'value' && value.type === 'file')) ? v : this.applyEnvDeep(v)]));
        }
        return value;
    },
    // Names of {{variables}} used in the given strings that the active environment doesn't define
    findUndefinedVars(strings) {
        const env = this.getActiveEnv();
        const missing = new Set();
        for (const str of strings) {
            if (typeof str !== 'string' || !str.includes('{{')) continue;
            for (const m of str.matchAll(/\{\{\s*([\w.-]+)\s*\}\}/g)) {
                if (env[m[1]] === undefined) missing.add(m[1]);
            }
        }
        return [...missing];
    },
    getDefaultChains() {
        return [
            {
                id: 'chain_json_placeholder',
                name: 'JSONPlaceholder User & Post Chain',
                description: 'Fetches active user details, extracts user ID and author name, publishes a post with dynamic templating, and queries posts.',
                auth: {
                    type: 'none',
                    token: '',
                    prefix: 'Bearer',
                    user: '',
                    pass: '',
                    keyName: '',
                    keyValue: '',
                    keyAddTo: 'header'
                },
                steps: [
                    {
                        id: 'step_fetch_user',
                        name: 'Fetch Active User',
                        enabled: true,
                        method: 'GET',
                        url: 'https://jsonplaceholder.typicode.com/users/1',
                        headers: {},
                        authType: 'inherit',
                        bodyFormat: 'none',
                        body: '',
                        params: {},
                        extracts: [
                            { id: 'ext_1', target: 'body_json', sourcePath: 'id', variableName: 'userId', saveToEnv: true },
                            { id: 'ext_2', target: 'body_json', sourcePath: 'name', variableName: 'authorName', saveToEnv: true }
                        ],
                        assertions: [
                            { id: 'ass_1', type: 'status_equals', value: '200' },
                            { id: 'ass_2', type: 'json_path_exists', path: 'id', value: 'id' }
                        ]
                    },
                    {
                        id: 'step_create_post',
                        name: 'Create Chained Post',
                        enabled: true,
                        method: 'POST',
                        url: 'https://jsonplaceholder.typicode.com/posts',
                        headers: { 'Content-Type': 'application/json' },
                        authType: 'inherit',
                        bodyFormat: 'json',
                        body: '{\n  "userId": {{userId}},\n  "title": "Post published by {{authorName}}",\n  "body": "Automated pipeline test run via API Client Pro Dynamic Request Chaining."\n}',
                        params: {},
                        extracts: [
                            { id: 'ext_3', target: 'body_json', sourcePath: 'id', variableName: 'newPostId', saveToEnv: true }
                        ],
                        assertions: [
                            { id: 'ass_3', type: 'status_equals', value: '201' },
                            { id: 'ass_4', type: 'body_contains', value: 'Post published by' }
                        ]
                    },
                    {
                        id: 'step_query_posts',
                        name: 'Verify User Posts',
                        enabled: true,
                        method: 'GET',
                        url: 'https://jsonplaceholder.typicode.com/posts?userId={{userId}}',
                        headers: {},
                        authType: 'inherit',
                        bodyFormat: 'none',
                        body: '',
                        params: {},
                        extracts: [],
                        assertions: [
                            { id: 'ass_5', type: 'status_equals', value: '200' },
                            { id: 'ass_6', type: 'json_path_exists', path: '[0].id', value: '[0].id' }
                        ]
                    }
                ]
            }
        ];
    },
    getChains() {
        try {
            const parsed = JSON.parse(localStorage.getItem('apiChains'));
            if (Array.isArray(parsed) && parsed.length > 0) return parsed.filter(Boolean);
        } catch (e) {}
        const defaults = this.getDefaultChains();
        this.saveChains(defaults);
        return defaults;
    },
    restoreDefaultWorkflow() {
        const sample = this.getDefaultChains()[0];
        this.saveChains([sample, ...this.getChains().filter(c => c.id !== sample.id)]);
    },
    saveChains(chains) {
        localStorage.setItem('apiChains', JSON.stringify(chains));
    },
    getChain(id) {
        const chains = this.getChains();
        return chains.find(c => c.id === id) || chains[0];
    },
    saveChain(updatedChain) {
        const chains = this.getChains();
        const idx = chains.findIndex(c => c.id === updatedChain.id);
        if (idx !== -1) {
            chains[idx] = updatedChain;
        } else {
            chains.push(updatedChain);
        }
        this.saveChains(chains);
        return updatedChain;
    },
    deleteChain(id) {
        const chains = this.getChains().filter(c => c.id !== id);
        this.saveChains(chains.length ? chains : this.getDefaultChains());
    }
};

window.encodeBasicAuth = (user, pass) => {
    // btoa() only accepts Latin-1; encode as UTF-8 first so non-ASCII credentials don't throw
    const bytes = new TextEncoder().encode(`${user}:${pass}`);
    let bin = '';
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin);
};

window.FormatterService = {
    jsonToXML(obj) {
        if (typeof obj !== 'object' || obj === null) return String(obj);
        let xml = '';
        for (let key in obj) {
            if (obj.hasOwnProperty(key)) {
                let val = obj[key];
                let tag = key.replace(/[^a-zA-Z0-9_-]/g, ''); if (!tag) tag = 'item';
                if (Array.isArray(val)) val.forEach(v => { xml += `<${tag}>\n${this.jsonToXML(v)}</${tag}>\n`; });
                else if (typeof val === 'object') xml += `<${tag}>\n${this.jsonToXML(val)}</${tag}>\n`;
                else xml += `<${tag}>${val}</${tag}>\n`;
            }
        }
        return xml;
    },
    jsonToCSV(obj) {
        if (typeof obj !== 'object' || obj === null) return String(obj);
        const arr = Array.isArray(obj) ? obj : [obj];
        if (arr.length === 0) return '';
        const keys = Object.keys(arr[0]);
        const rows = arr.map(row => keys.map(k => {
            let val = row[k];
            if (typeof val === 'object') val = JSON.stringify(val);
            return `"${String(val).replace(/"/g, '""')}"`;
        }).join(','));
        return [keys.join(','), ...rows].join('\n');
    },
    formatOutput(data, fmt) {
        if (data == null) return 'No data';
        if (typeof data === 'object' && data._isBinary) {
            return `${data.preview}\n\nBase64 Data URI: ${data.dataUri.slice(0, 100)}... (${data.sizeBytes} bytes total)`;
        }
        let isObj = typeof data === 'object';
        let str = isObj ? JSON.stringify(data) : String(data);
        try {
            if (fmt === 'json') return JSON.stringify(isObj ? data : JSON.parse(str), null, 2);
            else if (fmt === 'xml') return isObj ? `<root>\n${this.jsonToXML(data)}</root>` : str;
            else if (fmt === 'csv') return isObj ? this.jsonToCSV(data) : str;
            else if (fmt === 'text') return isObj ? JSON.stringify(data, null, 2) : str;
            else return isObj ? JSON.stringify(data, null, 2) : (JSON.parse(str) ? JSON.stringify(JSON.parse(str), null, 2) : str);
        } catch (e) { return str; }
    }
};

window.ApiService = {
    TOKEN_KEY: 'proxyToken',

    // `signal` lets the caller cancel; the proxy then aborts the upstream request too
    async execute(state, { signal } = {}) {
        let targetUrl = StorageService.applyEnv(state.url);
        const headers = {}; 
        Object.entries(state.headers || {}).forEach(([k,v]) => {
            headers[StorageService.applyEnv(k)] = StorageService.applyEnv(v);
        });

        if (!targetUrl) throw new Error('URL is required');

        // Append query parameters
        const queryParams = { ...(state.params || {}) };

        // Handle Auth Types
        if (state.authType === 'bearer' && state.authToken) {
            const prefix = state.authPrefix ? StorageService.applyEnv(state.authPrefix).trim() : 'Bearer';
            const token = StorageService.applyEnv(state.authToken).trim();
            headers['Authorization'] = prefix ? `${prefix} ${token}` : token;
        } else if (state.authType === 'basic' && (state.authUser || state.authPass)) {
            const user = StorageService.applyEnv(state.authUser || '');
            const pass = StorageService.applyEnv(state.authPass || '');
            headers['Authorization'] = 'Basic ' + encodeBasicAuth(user, pass);
        } else if (state.authType === 'apikey' && state.apiKeyName) {
            const keyName = StorageService.applyEnv(state.apiKeyName).trim();
            const keyVal = StorageService.applyEnv(state.apiKeyValue || '').trim();
            if (state.apiKeyAddTo === 'query') {
                queryParams[keyName] = keyVal;
            } else {
                headers[keyName] = keyVal;
            }
        }

        const paramsStr = new URLSearchParams(queryParams).toString();
        if (paramsStr) targetUrl += (targetUrl.includes('?') ? '&' : '?') + paramsStr;

        const payload = {
            targetUrl,
            method: state.method,
            headers,
            followRedirects: state.followRedirects !== false
        };
        const timeoutSec = Number(state.timeoutSec);
        if (timeoutSec > 0) payload.timeoutMs = timeoutSec * 1000;

        // Handle Body Formats
        if (state.method !== 'GET' && state.method !== 'HEAD') {
            if (state.bodyFormat === 'none') {
                // No body
            } else if (state.bodyFormat === 'form-data') {
                payload.isMultipart = true;
                payload.multipartFields = (state.rawFormData || []).filter(f => f.enabled !== false && f.key).map(f => {
                    if (f.type === 'file') {
                        return {
                            key: StorageService.applyEnv(f.key),
                            type: 'file',
                            filename: f.filename || 'file.bin',
                            contentType: f.contentType || 'application/octet-stream',
                            value: f.value // base64 string
                        };
                    }
                    return {
                        key: StorageService.applyEnv(f.key),
                        type: 'text',
                        value: StorageService.applyEnv(f.value || '')
                    };
                });
            } else if (state.bodyFormat === 'urlencoded') {
                if (Array.isArray(state.rawUrlencoded)) {
                    const searchParams = new URLSearchParams();
                    state.rawUrlencoded.filter(p => p.enabled !== false && p.key).forEach(p => {
                        searchParams.append(StorageService.applyEnv(p.key), StorageService.applyEnv(p.value || ''));
                    });
                    payload.body = searchParams.toString();
                } else {
                    // Raw "a=1&b=2" string (used by workflow steps); also accept one pair per line
                    payload.body = StorageService.applyEnv(state.body || '').split('\n').map(l => l.trim()).filter(Boolean).join('&');
                }
                if (!Object.keys(headers).some(k => k.toLowerCase() === 'content-type')) {
                    headers['Content-Type'] = 'application/x-www-form-urlencoded';
                }
            } else if (state.bodyFormat === 'binary') {
                if (state.binaryFile && state.binaryFile.base64) {
                    payload.isBinary = true;
                    payload.binaryBody = state.binaryFile.base64;
                    payload.binaryContentType = state.binaryFile.type || 'application/octet-stream';
                    if (!Object.keys(headers).some(k => k.toLowerCase() === 'content-type')) {
                        headers['Content-Type'] = payload.binaryContentType;
                    }
                }
            } else {
                // json, xml, text
                payload.body = StorageService.applyEnv(state.body || '');
                if (!Object.keys(headers).some(k => k.toLowerCase() === 'content-type')) {
                    headers['Content-Type'] = state.bodyFormat === 'json' ? 'application/json' : (state.bodyFormat === 'xml' ? 'application/xml' : 'text/plain');
                }
            }
        }

        return this.sendToProxy(payload, signal);
    },

    async sendToProxy(payload, signal) {
        const proxyHeaders = { 'Content-Type': 'application/json' };
        const token = localStorage.getItem(this.TOKEN_KEY);
        if (token) proxyHeaders['X-Proxy-Token'] = token;

        const res = await fetch('/api/proxy', {
            method: 'POST',
            headers: proxyHeaders,
            body: JSON.stringify(payload),
            signal
        });

        let result;
        try {
            result = await res.json();
        } catch (e) {
            throw new Error(`Proxy returned an invalid response (HTTP ${res.status})`);
        }

        // The server was started with PROXY_TOKEN: ask for it once, remember it, retry
        if (res.status === 401 && result?.code === 'token_required') {
            localStorage.removeItem(this.TOKEN_KEY);
            const entered = await Dialog.prompt(
                token ? 'Wrong access token. Enter the PROXY_TOKEN this server was started with' : 'This proxy needs an access token (PROXY_TOKEN)',
                '', 'Access token');
            if (!entered) throw new Error('Proxy access token required');
            localStorage.setItem(this.TOKEN_KEY, entered);
            return this.sendToProxy(payload, signal);
        }

        if (result && result.error && result.status === undefined) {
            throw new Error(result.details ? `${result.error}: ${result.details}` : result.error);
        }
        return result;
    }
};

// Backup / restore of everything kept in this browser, and single-workflow files.
// Restoring merges: items with the same id are replaced, everything else is kept.
window.BackupService = {
    FORMAT: 'api-client-pro',
    VERSION: 1,

    wrap(type, body) {
        return { format: this.FORMAT, version: this.VERSION, type, exportedAt: new Date().toISOString(), ...body };
    },

    createBackup({ includeSecrets = false } = {}) {
        const environments = JSON.parse(JSON.stringify(StorageService.getProfilesData()));
        if (!includeSecrets) {
            Object.entries(environments.secrets || {}).forEach(([profile, keys]) => {
                const vars = environments.profiles[profile];
                if (vars) keys.forEach(k => { if (k in vars) vars[k] = ''; });
            });
        }
        environments.secretsIncluded = includeSecrets;
        return this.wrap('backup', {
            data: {
                environments,
                workflows: StorageService.getChains(),
                collections: StorageService.get('apiCollections'),
                history: StorageService.get('apiHistory')
            }
        });
    },

    createWorkflowExport(chain) {
        return this.wrap('workflow', { workflow: chain });
    },

    isWorkflow(w) {
        return w && typeof w === 'object' && typeof w.name === 'string' && Array.isArray(w.steps);
    },

    // Workflow files are always added as a new workflow (never overwrite one you have)
    importWorkflow(workflow) {
        const copy = JSON.parse(JSON.stringify(workflow));
        const chains = StorageService.getChains();
        if (!copy.id || chains.some(c => c.id === copy.id)) copy.id = `chain_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        if (chains.some(c => c.name === copy.name)) copy.name = `${copy.name} (imported)`;
        StorageService.saveChains([...chains, copy]);
        return copy;
    },

    mergeById(current, incoming) {
        const byId = new Map(current.map((item, i) => [item.id ?? `__${i}`, item]));
        incoming.forEach((item, i) => byId.set(item.id ?? `__in${i}`, item));
        return [...byId.values()];
    },

    // Returns a summary of what was restored; throws on files it doesn't understand
    restore(file) {
        if (!file || typeof file !== 'object') throw new Error('Not a valid file');
        if (file.type === 'workflow' || (!file.format && this.isWorkflow(file))) {
            const wf = file.workflow || file;
            if (!this.isWorkflow(wf)) throw new Error('This workflow file is incomplete');
            return { kind: 'workflow', workflow: this.importWorkflow(wf) };
        }
        if (file.format !== this.FORMAT || file.type !== 'backup' || !file.data) {
            throw new Error('Not an API Client Pro backup or workflow file');
        }
        const { environments, workflows, collections, history } = file.data;
        const summary = { kind: 'backup', environments: 0, workflows: 0, collections: 0, history: 0 };

        if (environments?.profiles && typeof environments.profiles === 'object') {
            const current = StorageService.getProfilesData();
            current.secrets = current.secrets || {};
            Object.entries(environments.profiles).forEach(([name, vars]) => {
                if (!vars || typeof vars !== 'object') return;
                const secretKeys = (environments.secrets || {})[name] || [];
                const incoming = { ...vars };
                // Secrets were blanked in the backup: keep the values already here
                if (environments.secretsIncluded === false) {
                    secretKeys.forEach(k => { if (incoming[k] === '' && current.profiles[name]?.[k] !== undefined) delete incoming[k]; });
                }
                current.profiles[name] = { ...(current.profiles[name] || {}), ...incoming };
                if (secretKeys.length) current.secrets[name] = [...new Set([...(current.secrets[name] || []), ...secretKeys])];
                summary.environments++;
            });
            StorageService.setProfilesData(current);
        }
        if (Array.isArray(workflows)) {
            const valid = workflows.filter(w => this.isWorkflow(w));
            StorageService.saveChains(this.mergeById(StorageService.getChains(), valid));
            summary.workflows = valid.length;
        }
        if (Array.isArray(collections)) {
            StorageService.set('apiCollections', this.mergeById(StorageService.get('apiCollections'), collections));
            summary.collections = collections.length;
        }
        if (Array.isArray(history)) {
            const seen = new Set();
            const merged = [...history, ...StorageService.get('apiHistory')]
                .filter(h => {
                    const key = `${h.timestamp}|${h.method}|${h.url}`;
                    return seen.has(key) ? false : seen.add(key);
                })
                .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
                .slice(0, 50);
            StorageService.set('apiHistory', merged);
            summary.history = history.length;
        }
        return summary;
    }
};

window.ChainService = {
    resolvePath(obj, path) {
        if (!path || obj === null || obj === undefined) return obj;
        // Strip leading $ or $. or $[ if provided
        let cleanPath = String(path).trim().replace(/^\$(\.?)/, '');
        if (!cleanPath) return obj;

        // Convert bracket notation [0] or ['id'] or ["id"] to .0 or .id
        const normalized = cleanPath
            .replace(/\[\s*['"]?([^'"\]]+)['"]?\s*\]/g, '.$1')
            .replace(/^\./, '');

        if (!normalized) return obj;
        const parts = normalized.split('.');
        let current = obj;
        for (let i = 0; i < parts.length; i++) {
            const part = parts[i];
            if (current === null || current === undefined) return undefined;

            if (current[part] !== undefined) {
                current = current[part];
            } else if (Array.isArray(current)) {
                // If current is an array and part is not a numeric index, check first element as fallback
                if (current[0] && current[0][part] !== undefined) {
                    current = current[0][part];
                } else {
                    return undefined;
                }
            } else {
                return undefined;
            }
        }
        return current;
    },

    applyVariables(str, context) {
        if (!str || typeof str !== 'string') return str;
        return str.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (match, key) => {
            return context[key] !== undefined ? context[key] : match;
        });
    },

    // Workflow auth uses short keys; steps / the request editor use the long ones
    AUTH_FIELDS: { token: 'authToken', prefix: 'authPrefix', user: 'authUser', pass: 'authPass', keyName: 'apiKeyName', keyValue: 'apiKeyValue', keyAddTo: 'apiKeyAddTo' },

    // The auth a step actually uses, in request-editor field names
    resolveAuth(step, workflowAuth) {
        const inherit = !step.authType || step.authType === 'inherit';
        const src = inherit ? (workflowAuth || {}) : step;
        const auth = { authType: (inherit ? src.type : step.authType) || 'none' };
        for (const [short, long] of Object.entries(this.AUTH_FIELDS)) {
            auth[long] = (inherit ? src[short] : src[long]) || '';
        }
        auth.authPrefix = auth.authPrefix || 'Bearer';
        auth.apiKeyAddTo = auth.apiKeyAddTo || 'header';
        return auth;
    },

    parseJSON(data) {
        if (typeof data !== 'string') return data;
        try { return JSON.parse(data); } catch (e) { return data; }
    },

    async executeStep(step, runtimeContext = {}, workflowAuth = null) {
        const startTime = Date.now();
        const logs = [];
        const scriptVars = {};

        // Pre-request script: sees the step before variables are filled in, can set env/workflow variables
        // and change the request. Its changes apply to this request.
        let template = { method: step.method || 'GET', url: step.url || '', headers: { ...(step.headers || {}) }, params: { ...(step.params || {}) }, body: step.body || '' };
        if (ScriptRunner.hasCode(step.preScript)) {
            const pre = await ScriptRunner.run(step.preScript, { env: StorageService.getActiveEnv(), vars: { ...runtimeContext }, request: template });
            logs.push(...pre.logs.map(l => ({ ...l, phase: 'pre' })));
            ScriptRunner.applyEnvChanges(pre.envChanges);
            Object.entries(pre.varChanges || {}).forEach(([k, v]) => { if (v !== null) scriptVars[k] = v; });
            if (pre.error) {
                return { passed: false, duration: Date.now() - startTime, error: `Pre-request script error: ${pre.error}`, status: 0, statusText: 'Script error', headers: {}, data: null, extracted: scriptVars, assertions: [], logs };
            }
            if (pre.request) template = { ...template, ...pre.request };
        }

        const context = { ...StorageService.getActiveEnv(), ...runtimeContext, ...scriptVars };
        const sub = (v) => this.applyVariables(v == null ? '' : String(v), context);
        const subObj = (obj) => Object.fromEntries(Object.entries(obj || {}).map(([k, v]) => [sub(k), sub(v)]));
        const auth = this.resolveAuth(step, workflowAuth);

        const requestState = {
            ...auth,
            authToken: sub(auth.authToken),
            authUser: sub(auth.authUser),
            authPass: sub(auth.authPass),
            apiKeyName: sub(auth.apiKeyName),
            apiKeyValue: sub(auth.apiKeyValue),
            method: String(template.method || 'GET').toUpperCase(),
            url: sub(template.url),
            headers: subObj(template.headers),
            params: subObj(template.params),
            bodyFormat: step.bodyFormat || 'none',
            body: sub(template.body),
            rawFormData: step.rawFormData,
            binaryFile: step.binaryFile
        };

        let response;
        try {
            response = await ApiService.execute(requestState);
        } catch (err) {
            return {
                passed: false,
                duration: Date.now() - startTime,
                error: err.message || 'Request failed',
                status: 0,
                statusText: 'Network Error',
                headers: {},
                data: null,
                extracted: scriptVars,
                assertions: [],
                logs
            };
        }

        const duration = Date.now() - startTime;
        const json = this.parseJSON(response.data);
        const bodyText = typeof response.data === 'object' && response.data !== null ? JSON.stringify(response.data) : String(response.data ?? '');
        const findHeader = (name) => {
            const target = String(name || '').trim().toLowerCase();
            const hit = Object.entries(response.headers || {}).find(([k]) => k.toLowerCase() === target);
            return hit ? hit[1] : undefined;
        };

        // Extractions
        const extracted = { ...scriptVars };
        const envUpdates = {};
        for (const ext of step.extracts || []) {
            if (!ext.variableName) continue;
            const val = ext.target === 'status' ? response.status
                : ext.target === 'header' ? findHeader(ext.sourcePath)
                : this.resolvePath(json, ext.sourcePath);
            if (val === undefined || val === null) continue;
            const strVal = typeof val === 'object' ? JSON.stringify(val) : String(val);
            extracted[ext.variableName] = strVal;
            if (ext.saveToEnv) envUpdates[ext.variableName] = strVal;
        }
        if (Object.keys(envUpdates).length) StorageService.updateActiveEnv(envUpdates);

        // Assertions (none = any 2xx/3xx passes)
        const assertionResults = (step.assertions || []).map(a => {
            const expected = sub(a.value);
            const path = a.path || a.value || '';
            switch (a.type) {
                case 'status_equals': {
                    const passed = String(response.status) === expected;
                    return { type: a.type, passed, message: passed ? `Status is ${response.status}` : `Expected status ${expected}, got ${response.status}` };
                }
                case 'response_time_lt': {
                    const limit = Number(expected) || 2000;
                    const passed = duration < limit;
                    return { type: a.type, passed, message: passed ? `${duration}ms < ${limit}ms` : `${duration}ms exceeded ${limit}ms` };
                }
                case 'body_contains': {
                    const passed = bodyText.includes(expected);
                    return { type: a.type, passed, message: passed ? `Body contains "${expected}"` : `Body does not contain "${expected}"` };
                }
                case 'json_path_exists': {
                    const v = this.resolvePath(json, path);
                    const passed = v !== undefined && v !== null;
                    return { type: a.type, passed, message: passed ? `"${path}" found` : `"${path}" not found` };
                }
                case 'json_path_equals': {
                    const v = this.resolvePath(json, a.path);
                    const actual = v == null ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v));
                    const passed = actual === expected;
                    return { type: a.type, passed, message: passed ? `"${a.path}" is "${expected}"` : `"${a.path}" is "${actual}", expected "${expected}"` };
                }
                default:
                    return { type: a.type, passed: false, message: `Unknown assertion type "${a.type}"` };
            }
        });

        // Test script: its api.test() results count as assertions
        if (ScriptRunner.hasCode(step.testScript)) {
            const test = await ScriptRunner.run(step.testScript, {
                env: StorageService.getActiveEnv(),
                vars: { ...runtimeContext, ...extracted },
                response: { status: response.status, statusText: response.statusText, headers: response.headers || {}, body: bodyText, time: duration }
            });
            logs.push(...test.logs.map(l => ({ ...l, phase: 'test' })));
            ScriptRunner.applyEnvChanges(test.envChanges);
            Object.entries(test.varChanges || {}).forEach(([k, v]) => { if (v !== null) extracted[k] = v; });
            test.tests.forEach(t => assertionResults.push({ type: 'script', passed: t.passed, message: t.passed ? t.name : `${t.name}: ${t.error}` }));
            if (test.error) assertionResults.push({ type: 'script', passed: false, message: `Test script error: ${test.error}` });
        }

        const passed = assertionResults.length
            ? assertionResults.every(r => r.passed)
            : response.status >= 200 && response.status < 400;

        return {
            passed,
            duration,
            error: response.error || null,
            status: response.status,
            statusText: response.statusText,
            headers: response.headers,
            data: response.data,
            extracted,
            assertions: assertionResults,
            logs
        };
    },

    // Wait, checking for a stop request every 100ms. Resolves false if stopped.
    async wait(ms, isCancelled) {
        const end = Date.now() + ms;
        while (Date.now() < end) {
            if (isCancelled()) return false;
            await new Promise(r => setTimeout(r, Math.min(100, end - Date.now())));
        }
        return !isCancelled();
    },

    // Runs a step honouring its "wait before" and "retries" options
    async executeStepWithOptions(step, runtimeContext, workflowAuth, isCancelled, onRetry) {
        const delayMs = Math.max(0, Number(step.delayMs) || 0);
        const retries = Math.min(10, Math.max(0, Number(step.retries) || 0));
        const retryDelayMs = Math.max(0, Number(step.retryDelayMs ?? 1000) || 0);
        if (delayMs && !(await this.wait(delayMs, isCancelled))) return null;
        let result;
        for (let attempt = 0; attempt <= retries; attempt++) {
            if (attempt > 0) {
                onRetry?.(attempt, retries);
                if (!(await this.wait(retryDelayMs, isCancelled))) return null;
            }
            result = await this.executeStep(step, runtimeContext, workflowAuth);
            result.attempts = attempt + 1;
            if (result.passed) break;
        }
        return result;
    },

    // options.startStepId: skip enabled steps before it (variables from options.initialContext stand in for them)
    async runChain(chain, onStepProgress, isCancelled = () => false, options = {}) {
        const runtimeContext = { ...(options.initialContext || {}) };
        const results = [];
        let chainPassed = true;
        const startTime = Date.now();

        let steps = (chain.steps || []).filter(s => s.enabled !== false);
        if (options.startStepId) {
            const from = steps.findIndex(s => s.id === options.startStepId);
            if (from > 0) steps = steps.slice(from);
        }

        const workflowAuth = chain.auth || { type: 'none' };

        let cancelled = false;
        for (let i = 0; i < steps.length; i++) {
            if (isCancelled()) {
                cancelled = true;
                break;
            }

            const step = steps[i];
            if (onStepProgress) {
                onStepProgress({
                    stepIndex: i,
                    stepId: step.id,
                    status: 'running',
                    runtimeContext: { ...runtimeContext }
                });
            }

            const stepResult = await this.executeStepWithOptions(step, runtimeContext, workflowAuth, isCancelled, (attempt, max) => {
                onStepProgress?.({ stepIndex: i, stepId: step.id, status: 'retrying', attempt, maxRetries: max, runtimeContext: { ...runtimeContext } });
            });
            if (!stepResult) { cancelled = true; break; }

            // Merge newly extracted variables into runtime context
            if (stepResult.extracted) {
                Object.assign(runtimeContext, stepResult.extracted);
            }

            results.push({
                stepId: step.id,
                stepName: step.name,
                result: stepResult
            });

            if (onStepProgress) {
                onStepProgress({
                    stepIndex: i,
                    stepId: step.id,
                    status: stepResult.passed ? 'passed' : 'failed',
                    result: stepResult,
                    runtimeContext: { ...runtimeContext }
                });
            }

            if (!stepResult.passed) {
                chainPassed = false;
                // Halt sequential execution on failure
                break;
            }
        }

        return {
            passed: chainPassed && !cancelled,
            cancelled,
            totalDuration: Date.now() - startTime,
            results,
            runtimeContext,
            stepCount: steps.length,
            startedAt: startTime
        };
    }
};
