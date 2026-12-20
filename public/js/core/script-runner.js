// Runs pre-request / test scripts in isolation.
//
// Scripts may come from imported files written by someone else, so they never run in the app itself:
//   app page -> hidden <iframe sandbox="allow-scripts"> (opaque origin: no cookies, storage or app access)
//            -> a Web Worker per run (terminated on timeout, so infinite loops can't freeze anything)
// A Content-Security-Policy in the frame blocks all network access (fetch, XHR, WebSocket, imports).
// The script only sees the `api` object built from the context we pass in, and its changes come back as data.

(() => {
    const TIMEOUT_MS = 5000;

    // Runs inside the worker. Kept as a function so it is syntax-checked with the rest of the code.
    function workerMain() {
        ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'indexedDB', 'caches'].forEach(k => {
            try { self[k] = undefined; } catch (e) { /* ignore */ }
        });

        const show = (v) => {
            if (typeof v === 'string') return v;
            if (v instanceof Error) return v.message;
            try { return JSON.stringify(v); } catch (e) { return String(v); }
        };
        const same = (a, b) => {
            try { return JSON.stringify(a) === JSON.stringify(b); } catch (e) { return a === b; }
        };

        const makeExpect = (actual, negate = false) => {
            const check = (ok, message) => {
                if (ok === negate) throw new Error(negate ? `Expected not: ${message}` : message);
            };
            const m = {
                toBe: (exp) => check(Object.is(actual, exp), `Expected ${show(actual)} to be ${show(exp)}`),
                toEqual: (exp) => check(same(actual, exp), `Expected ${show(actual)} to equal ${show(exp)}`),
                toContain: (exp) => check(actual != null && actual.includes && actual.includes(exp), `Expected ${show(actual)} to contain ${show(exp)}`),
                toBeTruthy: () => check(!!actual, `Expected ${show(actual)} to be truthy`),
                toBeFalsy: () => check(!actual, `Expected ${show(actual)} to be falsy`),
                toBeDefined: () => check(actual !== undefined, 'Expected value to be defined'),
                toBeGreaterThan: (n) => check(actual > n, `Expected ${show(actual)} to be greater than ${n}`),
                toBeLessThan: (n) => check(actual < n, `Expected ${show(actual)} to be less than ${n}`),
                toMatch: (re) => check(new RegExp(re).test(String(actual)), `Expected ${show(actual)} to match ${re}`),
                toHaveProperty: (key) => check(actual != null && Object.prototype.hasOwnProperty.call(Object(actual), key), `Expected object to have property "${key}"`),
                toHaveLength: (n) => check(actual != null && actual.length === n, `Expected length ${n}, got ${actual == null ? actual : actual.length}`)
            };
            if (!negate) m.not = makeExpect(actual, true);
            return m;
        };

        self.onmessage = async (event) => {
            const { code, context } = event.data;
            const logs = [];
            const tests = [];
            const pendingTests = [];
            const envChanges = {};
            const varChanges = {};
            const log = (level) => (...args) => logs.push({ level, text: args.map(show).join(' ') });
            const console = { log: log('log'), info: log('info'), warn: log('warn'), error: log('error') };

            const store = (source, changes) => ({
                get: (k) => (k in changes ? changes[k] : source[k]),
                has: (k) => (k in changes ? changes[k] !== null : k in source),
                set: (k, v) => { changes[String(k)] = v == null ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v)); },
                unset: (k) => { changes[String(k)] = null; },
                toObject: () => {
                    const out = { ...source };
                    Object.entries(changes).forEach(([k, v]) => { if (v === null) delete out[k]; else out[k] = v; });
                    return out;
                }
            });

            const request = context.request ? JSON.parse(JSON.stringify(context.request)) : null;
            let response = null;
            if (context.response) {
                const r = context.response;
                const lower = Object.fromEntries(Object.entries(r.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
                response = {
                    status: r.status,
                    statusText: r.statusText,
                    headers: r.headers || {},
                    time: r.time,
                    body: r.body,
                    text: () => r.body,
                    json: () => JSON.parse(r.body),
                    header: (name) => lower[String(name).toLowerCase()]
                };
            }

            const api = {
                env: store(context.env || {}, envChanges),
                vars: store(context.vars || {}, varChanges),
                request,
                response,
                expect: (actual) => makeExpect(actual),
                test: (name, fn) => {
                    // Reserve the slot now so results keep the order the tests were written in
                    const slot = tests.push({ name: String(name), passed: false, error: 'Did not finish' }) - 1;
                    const run = (async () => {
                        try {
                            await fn();
                            tests[slot] = { name: String(name), passed: true };
                        } catch (err) {
                            tests[slot] = { name: String(name), passed: false, error: err && err.message ? err.message : String(err) };
                        }
                    })();
                    pendingTests.push(run);
                    return run;
                }
            };

            let error = null;
            try {
                const fn = new Function('api', 'console', `"use strict";\nreturn (async () => {\n${code}\n})();`);
                await fn(api, console);
                await Promise.all(pendingTests);
            } catch (err) {
                error = err && err.message ? err.message : String(err);
            }
            self.postMessage({ logs, tests, envChanges, varChanges, request, error });
        };
    }

    // Runs inside the sandboxed frame: one worker per script run, killed on timeout
    function frameMain(timeoutMs, workerSource) {
        const workerUrl = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
        window.addEventListener('message', (event) => {
            if (event.source !== window.parent) return;
            const { id, code, context } = event.data || {};
            const reply = (result) => window.parent.postMessage({ id, result }, '*');
            let worker;
            try {
                worker = new Worker(workerUrl);
            } catch (err) {
                return reply({ error: `Could not start script sandbox: ${err.message}`, logs: [], tests: [] });
            }
            const timer = setTimeout(() => {
                worker.terminate();
                reply({ error: `Script stopped after ${timeoutMs / 1000}s (infinite loop?)`, logs: [], tests: [] });
            }, timeoutMs);
            worker.onmessage = (e) => { clearTimeout(timer); worker.terminate(); reply(e.data); };
            worker.onerror = (e) => {
                e.preventDefault();
                clearTimeout(timer);
                worker.terminate();
                reply({ error: e.message || 'Script error', logs: [], tests: [] });
            };
            worker.postMessage({ code, context });
        });
        window.parent.postMessage({ ready: true }, '*');
    }

    let frame = null;
    let readyPromise = null;
    let seq = 0;
    const pending = new Map();

    window.addEventListener('message', (event) => {
        if (!frame || event.source !== frame.contentWindow) return;
        const { id, result } = event.data || {};
        const resolve = pending.get(id);
        if (resolve) {
            pending.delete(id);
            resolve(result);
        }
    });

    const ensureFrame = () => {
        if (readyPromise) return readyPromise;
        readyPromise = new Promise((resolve, reject) => {
            const workerSource = `(${workerMain.toString()})();`;
            const csp = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:";
            frame = document.createElement('iframe');
            frame.setAttribute('sandbox', 'allow-scripts');
            frame.setAttribute('aria-hidden', 'true');
            frame.tabIndex = -1;
            frame.style.display = 'none';
            const onReady = (event) => {
                if (event.source === frame.contentWindow && event.data && event.data.ready) {
                    window.removeEventListener('message', onReady);
                    resolve();
                }
            };
            window.addEventListener('message', onReady);
            setTimeout(() => reject(new Error('Script sandbox did not start')), 5000);
            frame.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="${csp}">` +
                `<script>(${frameMain.toString()})(${TIMEOUT_MS}, ${JSON.stringify(workerSource).replace(/<\//g, '<\\/')});<\/script>`;
            document.body.appendChild(frame);
        });
        readyPromise.catch(() => { readyPromise = null; frame?.remove(); frame = null; });
        return readyPromise;
    };

    window.ScriptRunner = {
        hasCode: (code) => typeof code === 'string' && code.trim().length > 0,

        /**
         * context: { env, vars?, request?, response? } (plain data only)
         * resolves to { logs[], tests[], envChanges{}, varChanges{}, request, error }
         * envChanges / varChanges: value null means "unset".
         */
        async run(code, context) {
            if (!this.hasCode(code)) return { logs: [], tests: [], envChanges: {}, varChanges: {}, request: context.request || null, error: null };
            try {
                await ensureFrame();
            } catch (err) {
                return { logs: [], tests: [], envChanges: {}, varChanges: {}, request: null, error: err.message };
            }
            const id = ++seq;
            const result = await new Promise((resolve) => {
                pending.set(id, resolve);
                frame.contentWindow.postMessage({ id, code, context: JSON.parse(JSON.stringify(context)) }, '*');
                // Safety net if the frame itself stops answering
                setTimeout(() => {
                    if (pending.delete(id)) resolve({ error: 'Script sandbox did not respond', logs: [], tests: [] });
                }, TIMEOUT_MS + 2000);
            });
            return { logs: [], tests: [], envChanges: {}, varChanges: {}, request: null, error: null, ...result };
        },

        // Apply env changes from a script to the active environment (null = remove)
        applyEnvChanges(changes) {
            if (!changes || !Object.keys(changes).length) return;
            const data = StorageService.getProfilesData();
            const vars = { ...(data.profiles[data.activeProfile] || {}) };
            Object.entries(changes).forEach(([k, v]) => { if (v === null) delete vars[k]; else vars[k] = v; });
            data.profiles[data.activeProfile] = vars;
            StorageService.setProfilesData(data);
        }
    };
})();
