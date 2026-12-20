window.Toast = {
    container: null,
    init() { if (!this.container) { this.container = document.createElement('div'); this.container.className = 'toast-container'; document.body.appendChild(this.container); } },
    show(message, type = 'success') {
        this.init();
        const toast = document.createElement('div'); toast.className = `toast ${type}`; toast.textContent = message;
        this.container.appendChild(toast);
        setTimeout(() => { toast.classList.add('fade-out'); setTimeout(() => toast.remove(), 300); }, 3000);
    }
};

window.Dialog = {
    createOverlay() {
        const overlay = document.createElement('div'); overlay.className = 'custom-dialog-overlay'; document.body.appendChild(overlay); return overlay;
    },
    // options: { detail, confirmText, danger } (destructive red button by default)
    confirm(message, { detail = '', confirmText = 'Proceed', danger = true } = {}) {
        return new Promise((resolve) => {
            const overlay = this.createOverlay();
            overlay.innerHTML = `<div class="custom-dialog"><h3>${DOM.escapeHTML(message)}</h3>${detail ? `<p class="dialog-detail">${DOM.escapeHTML(detail)}</p>` : ''}<div class="dialog-actions"><button class="dialog-btn dialog-cancel">Cancel</button><button class="dialog-btn dialog-confirm${danger ? ' is-danger' : ''}">${DOM.escapeHTML(confirmText)}</button></div></div>`;
            const close = (val) => { overlay.remove(); resolve(val); };
            overlay.querySelector('.dialog-cancel').onclick = () => close(false);
            overlay.addEventListener('click', (e) => { if(e.target === overlay) close(false); });
            overlay.querySelector('.dialog-confirm').onclick = () => close(true);
        });
    },
    // suggestions: optional list offered as you type (e.g. existing folder names)
    prompt(title, defaultValue = '', placeholder = '', suggestions = []) {
        return new Promise((resolve) => {
            const overlay = this.createOverlay();
            const listId = suggestions.length ? `prompt-suggest-${Date.now()}` : '';
            overlay.innerHTML = `
                <div class="custom-dialog">
                    <h3>${DOM.escapeHTML(title)}</h3>
                    <input type="text" id="dialog-prompt-input" value="${DOM.escapeHTML(defaultValue)}" placeholder="${DOM.escapeHTML(placeholder)}" autocomplete="off" ${listId ? `list="${listId}"` : ''} />
                    ${listId ? `<datalist id="${listId}">${suggestions.map(v => `<option value="${DOM.escapeHTML(v)}"></option>`).join('')}</datalist>` : ''}
                    <div class="dialog-actions">
                        <button class="dialog-btn dialog-cancel">Cancel</button>
                        <button class="dialog-btn dialog-confirm">Confirm</button>
                    </div>
                </div>`;
            const input = overlay.querySelector('#dialog-prompt-input');
            input.focus();
            input.select();
            const close = (val) => { overlay.remove(); resolve(val); };
            overlay.querySelector('.dialog-cancel').onclick = () => close(null);
            overlay.addEventListener('click', (e) => { if (e.target === overlay) close(null); });
            overlay.querySelector('.dialog-confirm').onclick = () => {
                const val = input.value.trim();
                close(val);
            };
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    close(input.value.trim());
                } else if (e.key === 'Escape') {
                    e.stopPropagation(); // don't also close the modal underneath
                    close(null);
                }
            });
        });
    },
    saveRequestDialog(existingFolders = [], defaultFolder = '', defaultName = '', isUpdate = false) {
        return new Promise((resolve) => {
            const overlay = this.createOverlay();
            const folderChips = existingFolders.map(f => `<span class="folder-chip">${DOM.escapeHTML(f)}</span>`).join('');
            overlay.innerHTML = `
                <div class="custom-dialog">
                    <h3>${isUpdate ? 'Save Request' : 'Save as New Request'}</h3>
                    <label style="font-size:12px; color:#8c90a4;">Collection / Folder</label>
                    <input type="text" id="dialog-folder" placeholder="e.g., Stripe API" value="${DOM.escapeHTML(defaultFolder)}" autocomplete="off" />
                    <div class="folder-chips">${folderChips}</div>
                    <label style="font-size:12px; color:#8c90a4;">Request Name</label>
                    <input type="text" id="dialog-name" placeholder="e.g., Get User Data" value="${DOM.escapeHTML(defaultName)}" autocomplete="off" style="margin-bottom:5px;" />
                    <div class="dialog-actions" style="margin-top:20px; flex-wrap:wrap; gap:10px; justify-content:flex-end;">
                        <button class="dialog-btn dialog-cancel">Cancel</button>
                        ${isUpdate ? `<button class="dialog-btn dialog-update" style="background:#007acc; color:#fff;">Update Current</button>` : ''}
                        <button class="dialog-btn dialog-confirm">Save ${isUpdate ? 'as New' : ''}</button>
                    </div>
                </div>`;
            
            const folderInput = overlay.querySelector('#dialog-folder');
            const nameInput = overlay.querySelector('#dialog-name');
            const updateBtn = overlay.querySelector('.dialog-update');
            folderInput.focus();

            const checkChanges = () => {
                if (updateBtn) {
                    updateBtn.style.display = (folderInput.value.trim() !== defaultFolder || nameInput.value.trim() !== defaultName) ? 'none' : 'inline-block';
                }
            };
            folderInput.addEventListener('input', checkChanges);
            nameInput.addEventListener('input', checkChanges);
            overlay.querySelectorAll('.folder-chip').forEach(chip => chip.onclick = () => { folderInput.value = chip.textContent; checkChanges(); });

            const close = (val) => { overlay.remove(); resolve(val); };
            overlay.querySelector('.dialog-cancel').onclick = () => close(null);
            overlay.addEventListener('click', (e) => { if(e.target === overlay) close(null); });
            overlay.querySelector('.dialog-confirm').onclick = () => {
                const name = nameInput.value.trim();
                if (!name) return Toast.show("Request Name required", "error");
                close({ action: 'new', folder: folderInput.value.trim() || 'Uncategorized', name });
            };
            if (isUpdate) updateBtn.onclick = () => {
                const name = nameInput.value.trim();
                if (!name) return Toast.show("Request Name required", "error");
                close({ action: 'update', folder: folderInput.value.trim() || 'Uncategorized', name });
            };
        });
    }
};

window.Exporter = {
    download(textContent, format, customFilename = null) {
        if (!textContent) return Toast.show("No data to export!", "error");
        let mimeType = format === 'json' ? 'application/json' : (format === 'xml' ? 'application/xml' : (format === 'csv' ? 'text/csv' : 'text/plain'));
        const blob = new Blob([textContent], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = customFilename || `export_${Date.now()}.${format === 'auto' ? 'txt' : format}`;
        a.click(); URL.revokeObjectURL(url); Toast.show("Export successful!", "success");
    },
    // Pick a file and get its text: pickFile('.json,.yaml', (text, file) => …)
    pickFile(accept, callback) {
        const input = document.createElement('input'); input.type = 'file'; input.accept = accept;
        input.hidden = true;
        document.body.appendChild(input);
        window.addEventListener('focus', () => setTimeout(() => input.remove(), 1000), { once: true });
        input.onchange = (e) => {
            const file = e.target.files[0]; input.remove(); if (!file) return;
            const reader = new FileReader();
            reader.onload = (event) => callback(String(event.target.result), file);
            reader.onerror = () => Toast.show('Could not read the file', 'error');
            reader.readAsText(file);
        };
        input.click();
    },
    importJSON(callback) {
        // Attached (hidden) because some browsers don't fire change on a detached file input
        const input = document.createElement('input'); input.type = 'file'; input.accept = '.json,application/json';
        input.hidden = true;
        document.body.appendChild(input);
        window.addEventListener('focus', () => setTimeout(() => input.remove(), 1000), { once: true });
        input.onchange = (e) => {
            const file = e.target.files[0]; input.remove(); if (!file) return;
            const reader = new FileReader();
            reader.onload = (event) => { try { callback(JSON.parse(event.target.result)); } catch (err) { Toast.show("Invalid JSON file", "error"); } };
            reader.readAsText(file);
        };
        input.click();
    }
};

window.Snippets = {
    generate(state) {
        let targetUrl = state.url || '';
        const params = { ...(state.params || {}) };
        const headers = { ...(state.headers || {}) };
        const method = state.method || 'GET';

        // Auth handling in snippets
        if (state.authType === 'bearer' && state.authToken) {
            const prefix = state.authPrefix ? state.authPrefix.trim() : 'Bearer';
            headers['Authorization'] = `${prefix} ${state.authToken.trim()}`;
        } else if (state.authType === 'basic' && (state.authUser || state.authPass)) {
            headers['Authorization'] = 'Basic ' + encodeBasicAuth(state.authUser || '', state.authPass || '');
        } else if (state.authType === 'apikey' && state.apiKeyName) {
            const keyName = state.apiKeyName.trim();
            const keyVal = state.apiKeyValue || '';
            if (state.apiKeyAddTo === 'query') {
                params[keyName] = keyVal;
            } else {
                headers[keyName] = keyVal;
            }
        }

        const paramsStr = new URLSearchParams(params).toString();
        if (paramsStr) targetUrl += (targetUrl.includes('?') ? '&' : '?') + paramsStr;

        const hasHeaders = Object.keys(headers).length > 0;
        const isNotGet = method !== 'GET' && method !== 'HEAD';
        const bodyFormat = state.bodyFormat || 'json';

        const generators = {
            curl: () => {
                // Match the proxy's behaviour: it follows redirects unless turned off in request settings
                let code = `curl${state.followRedirects !== false ? ' -L' : ''}${Number(state.timeoutSec) > 0 ? ` --max-time ${Number(state.timeoutSec)}` : ''} -X ${method} "${targetUrl}"`;
                Object.entries(headers).forEach(([k, v]) => {
                    code += ` \\\n  -H "${k}: ${String(v).replace(/"/g, '\\"')}"`;
                });

                if (isNotGet) {
                    if (bodyFormat === 'form-data') {
                        (state.rawFormData || []).filter(f => f.enabled !== false && f.key).forEach(f => {
                            if (f.type === 'file') {
                                code += ` \\\n  -F "${f.key}=@${f.filename || 'file.bin'}"`;
                            } else {
                                code += ` \\\n  -F "${f.key}=${String(f.value || '').replace(/"/g, '\\"')}"`;
                            }
                        });
                    } else if (bodyFormat === 'urlencoded') {
                        const searchParams = new URLSearchParams();
                        (state.rawUrlencoded || []).filter(p => p.enabled !== false && p.key).forEach(p => {
                            searchParams.append(p.key, p.value || '');
                        });
                        code += ` \\\n  -H "Content-Type: application/x-www-form-urlencoded"`;
                        code += ` \\\n  --data "${searchParams.toString()}"`;
                    } else if (bodyFormat === 'binary') {
                        code += ` \\\n  --data-binary "@${(state.binaryFile && state.binaryFile.name) || 'binary.dat'}"`;
                    } else if (state.body) {
                        code += ` \\\n  -d '${state.body.replace(/'/g, "'\\''")}'`;
                    }
                }
                return code;
            },
            fetch: () => {
                let code = ``;
                if (isNotGet && bodyFormat === 'form-data') {
                    code += `const formData = new FormData();\n`;
                    (state.rawFormData || []).filter(f => f.enabled !== false && f.key).forEach(f => {
                        if (f.type === 'file') {
                            code += `formData.append("${f.key}", fileInput.files[0], "${f.filename || 'file.bin'}");\n`;
                        } else {
                            code += `formData.append("${f.key}", ${JSON.stringify(f.value || '')});\n`;
                        }
                    });
                    code += `\n`;
                } else if (isNotGet && bodyFormat === 'urlencoded') {
                    code += `const formParams = new URLSearchParams();\n`;
                    (state.rawUrlencoded || []).filter(p => p.enabled !== false && p.key).forEach(p => {
                        code += `formParams.append("${p.key}", ${JSON.stringify(p.value || '')});\n`;
                    });
                    code += `\n`;
                }

                code += `fetch("${targetUrl}", {\n  method: "${method}"`;
                if (hasHeaders) {
                    code += `,\n  headers: ${JSON.stringify(headers, null, 4).replace(/\n/g, '\n  ')}`;
                }
                if (isNotGet) {
                    if (bodyFormat === 'form-data') {
                        code += `,\n  body: formData`;
                    } else if (bodyFormat === 'urlencoded') {
                        code += `,\n  body: formParams`;
                    } else if (bodyFormat === 'binary') {
                        code += `,\n  body: fileBlob`;
                    } else if (state.body) {
                        code += `,\n  body: ${JSON.stringify(state.body)}`;
                    }
                }
                code += `\n})\n  .then(res => res.json())\n  .then(data => console.log(data))\n  .catch(err => console.error(err));`;
                return code;
            },
            axios: () => {
                let code = `const axios = require('axios');\n\n`;
                code += `const config = {\n`;
                code += `  method: '${method.toLowerCase()}',\n`;
                code += `  url: '${targetUrl}'`;
                if (hasHeaders) {
                    code += `,\n  headers: ${JSON.stringify(headers, null, 2).replace(/\n/g, '\n  ')}`;
                }
                if (isNotGet) {
                    if (bodyFormat === 'form-data') {
                        code += `,\n  data: formData // instance of require('form-data')`;
                    } else if (bodyFormat === 'urlencoded') {
                        const searchParams = new URLSearchParams();
                        (state.rawUrlencoded || []).filter(p => p.enabled !== false && p.key).forEach(p => {
                            searchParams.append(p.key, p.value || '');
                        });
                        code += `,\n  data: "${searchParams.toString()}"`;
                    } else if (bodyFormat === 'binary') {
                        code += `,\n  data: fs.createReadStream("${(state.binaryFile && state.binaryFile.name) || 'binary.dat'}")`;
                    } else if (state.body) {
                        try {
                            const parsed = JSON.parse(state.body);
                            code += `,\n  data: ${JSON.stringify(parsed, null, 2).replace(/\n/g, '\n  ')}`;
                        } catch (e) {
                            code += `,\n  data: ${JSON.stringify(state.body)}`;
                        }
                    }
                }
                code += `\n};\n\naxios(config)\n  .then(response => {\n    console.log(response.data);\n  })\n  .catch(error => {\n    console.error(error);\n  });`;
                return code;
            },
            python: () => {
                let code = `import requests\n`;
                code += `\nurl = "${targetUrl}"\n`;
                code += `headers = ${hasHeaders ? JSON.stringify(headers, null, 4) : '{}'}\n`;
                
                if (isNotGet) {
                    if (bodyFormat === 'form-data') {
                        code += `files = [\n`;
                        (state.rawFormData || []).filter(f => f.enabled !== false && f.key).forEach(f => {
                            if (f.type === 'file') {
                                code += `    ('${f.key}', ('${f.filename || 'file.bin'}', open('path/to/file', 'rb'))),\n`;
                            } else {
                                code += `    ('${f.key}', (None, ${JSON.stringify(f.value || '')})),\n`;
                            }
                        });
                        code += `]\n`;
                        code += `\nresponse = requests.request("${method}", url, headers=headers, files=files)\n`;
                    } else if (bodyFormat === 'urlencoded') {
                        const urlData = {};
                        (state.rawUrlencoded || []).filter(p => p.enabled !== false && p.key).forEach(p => {
                            urlData[p.key] = p.value || '';
                        });
                        code += `payload = ${JSON.stringify(urlData, null, 4)}\n\n`;
                        code += `response = requests.request("${method}", url, headers=headers, data=payload)\n`;
                    } else if (bodyFormat === 'binary') {
                        code += `with open("${(state.binaryFile && state.binaryFile.name) || 'file.bin'}", "rb") as f:\n`;
                        code += `    response = requests.request("${method}", url, headers=headers, data=f)\n`;
                    } else if (state.body) {
                        let parsed = null;
                        try { parsed = JSON.parse(state.body); } catch(e) {}
                        if (parsed) {
                            code += `payload = ${JSON.stringify(parsed, null, 4)}\n\n`;
                            code += `response = requests.request("${method}", url, headers=headers, json=payload)\n`;
                        } else {
                            code += `payload = ${JSON.stringify(state.body)}\n\n`;
                            code += `response = requests.request("${method}", url, headers=headers, data=payload)\n`;
                        }
                    } else {
                        code += `\nresponse = requests.request("${method}", url, headers=headers)\n`;
                    }
                } else {
                    code += `\nresponse = requests.request("${method}", url, headers=headers)\n`;
                }
                code += `\nprint("Status:", response.status_code)\nprint(response.text)`;
                return code;
            },
            go: () => {
                let code = `package main\n\nimport (\n\t"fmt"\n\t"io"\n\t"net/http"`;
                if (isNotGet && state.body) code += `\n\t"strings"`;
                code += `\n)\n\nfunc main() {\n`;
                code += `\turl := "${targetUrl}"\n`;
                if (isNotGet && state.body) {
                    code += `\tpayload := strings.NewReader(${JSON.stringify(state.body)})\n`;
                    code += `\treq, err := http.NewRequest("${method}", url, payload)\n`;
                } else {
                    code += `\treq, err := http.NewRequest("${method}", url, nil)\n`;
                }
                code += `\tif err != nil {\n\t\tpanic(err)\n\t}\n\n`;
                Object.entries(headers).forEach(([k, v]) => {
                    code += `\treq.Header.Add("${k}", "${String(v).replace(/"/g, '\\"')}")\n`;
                });
                code += `\n\tres, err := http.DefaultClient.Do(req)\n\tif err != nil {\n\t\tpanic(err)\n\t}\n\tdefer res.Body.Close()\n\n`;
                code += `\tbody, err := io.ReadAll(res.Body)\n\tif err != nil {\n\t\tpanic(err)\n\t}\n\n`;
                code += `\tfmt.Println(res.Status)\n\tfmt.Println(string(body))\n}`;
                return code;
            }
        };

        return generators;
    },

    show(state) {
        const LANGS = { curl: 'cURL', fetch: 'JavaScript (Fetch)', axios: 'Node.js (Axios)', python: 'Python (requests)', go: 'Go (net/http)' };
        const envName = StorageService.getProfilesData().activeProfile;
        const overlay = Dialog.createOverlay();
        overlay.innerHTML = `
            <div class="custom-dialog snippet-dialog">
                <div class="snippet-head">
                    <h3>Code snippet</h3>
                    <select id="snippet-lang" class="snippet-lang" aria-label="Language">
                        ${Object.entries(LANGS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
                    </select>
                </div>
                <label class="snippet-resolve">
                    <input type="checkbox" id="snippet-resolve" />
                    <span>Fill in variables from <strong>${DOM.escapeHTML(envName || 'environment')}</strong></span>
                </label>
                <pre id="code-snippet-pre" class="snippet-pre"></pre>
                <div class="dialog-actions">
                    <button class="dialog-btn dialog-cancel">Close</button>
                    <button id="copy-code-btn" class="dialog-btn dialog-confirm">Copy</button>
                </div>
            </div>`;
        const pre = overlay.querySelector('#code-snippet-pre');
        const langSelect = overlay.querySelector('#snippet-lang');
        const resolveChk = overlay.querySelector('#snippet-resolve');
        const render = () => {
            const source = resolveChk.checked ? StorageService.applyEnvDeep(state) : state;
            pre.textContent = this.generate(source)[langSelect.value]();
        };
        langSelect.addEventListener('change', render);
        resolveChk.addEventListener('change', render);
        render();
        overlay.querySelector('.dialog-cancel').onclick = () => overlay.remove();
        overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
        overlay.querySelector('#copy-code-btn').onclick = async () => {
            const ok = await DOM.copyText(pre.textContent);
            Toast.show(ok ? 'Code snippet copied' : 'Failed to copy', ok ? 'success' : 'error');
        };
    }
};

window.DOM = {
    // Clipboard API is missing on plain-http LAN origins, so fall back to execCommand
    async copyText(text) {
        try {
            if (navigator.clipboard && window.isSecureContext) {
                await navigator.clipboard.writeText(text);
                return true;
            }
            const temp = document.createElement('textarea');
            temp.value = text;
            temp.style.position = 'fixed';
            temp.style.opacity = '0';
            document.body.appendChild(temp);
            temp.select();
            const ok = document.execCommand('copy');
            temp.remove();
            return ok;
        } catch (e) {
            return false;
        }
    },
    initDropdowns() {
        document.querySelectorAll('.custom-dropdown').forEach(dropdown => {
            const selected = dropdown.querySelector('.dropdown-selected');
            const options = dropdown.querySelector('.dropdown-options');
            selected.addEventListener('click', (e) => {
                e.stopPropagation();
                const willOpen = options.classList.contains('hidden');
                document.querySelectorAll('.dropdown-options').forEach(opt => { 
                    if (opt !== options) opt.classList.add('hidden'); 
                });
                document.querySelectorAll('.custom-dropdown').forEach(d => {
                    if (d !== dropdown) d.classList.remove('is-open');
                });
                options.classList.toggle('hidden', !willOpen);
                dropdown.classList.toggle('is-open', willOpen);
            });
            dropdown.querySelectorAll('.dropdown-item').forEach(item => {
                item.addEventListener('click', (e) => {
                    const val = e.target.dataset.value;
                    selected.dataset.value = val;
                    selected.textContent = e.target.textContent;
                    selected.className = 'dropdown-selected ' + Array.from(e.target.classList).filter(c => c !== 'dropdown-item').join(' ');
                    options.classList.add('hidden');
                    dropdown.classList.remove('is-open');
                    dropdown.dispatchEvent(new CustomEvent('change', { detail: { value: val } }));
                });
            });
        });
        document.addEventListener('click', () => {
            document.querySelectorAll('.dropdown-options').forEach(opt => opt.classList.add('hidden'));
            document.querySelectorAll('.custom-dropdown').forEach(d => d.classList.remove('is-open'));
        });
    },
    setDropdown(id, value) {
        const item = document.getElementById(id).querySelector(`.dropdown-item[data-value="${value}"]`);
        if (item) item.click();
    },
    addRow(containerId, keyPlaceholder, valPlaceholder, initialKey = '', initialVal = '', enabled = true, showToggle = false) {
        const row = document.createElement('div');
        row.className = 'input-row' + (!enabled ? ' row-disabled' : '');

        let toggleHtml = '';
        if (showToggle) {
            toggleHtml = `
                <label class="row-toggle-wrap" title="${enabled ? 'Disable parameter' : 'Enable parameter'}">
                    <input type="checkbox" class="row-toggle" ${enabled ? 'checked' : ''} />
                </label>
            `;
        }

        row.innerHTML = `
            ${toggleHtml}
            <input type="text" class="h-key" placeholder="${keyPlaceholder}" />
            <input type="text" class="h-val" placeholder="${valPlaceholder}" />
            <button class="remove-btn" title="Remove row">×</button>
        `;

        const keyInput = row.querySelector('.h-key');
        const valInput = row.querySelector('.h-val');
        if (initialKey) keyInput.value = initialKey;
        if (initialVal) valInput.value = initialVal;

        if (showToggle) {
            const toggle = row.querySelector('.row-toggle');
            toggle.addEventListener('change', () => {
                row.classList.toggle('row-disabled', !toggle.checked);
                toggle.parentElement.title = toggle.checked ? 'Disable parameter' : 'Enable parameter';
            });
        }

        document.getElementById(containerId).appendChild(row);
        return row;
    },
    getRowData(containerId) {
        const data = {};
        document.getElementById(containerId).querySelectorAll('.input-row').forEach(row => {
            const toggle = row.querySelector('.row-toggle');
            if (toggle && !toggle.checked) return;
            const k = row.querySelector('.h-key').value.trim();
            if (k) data[k] = row.querySelector('.h-val').value.trim();
        });
        return data;
    },
    getFullRows(containerId) {
        const list = [];
        document.getElementById(containerId).querySelectorAll('.input-row').forEach(row => {
            const toggle = row.querySelector('.row-toggle');
            const k = row.querySelector('.h-key').value.trim();
            const v = row.querySelector('.h-val').value.trim();
            if (k || v) {
                list.push({
                    key: k,
                    value: v,
                    enabled: toggle ? toggle.checked : true
                });
            }
        });
        return list;
    },
    escapeHTML(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    },
    getMethodColor(method) { return { GET: 'clr-get', POST: 'clr-post', PUT: 'clr-put', PATCH: 'clr-patch', DELETE: 'clr-delete' }[method] || ''; },
    addFormDataRow(containerId, initialKey = '', initialVal = '', type = 'text', filename = '', contentType = '', enabled = true) {
        const row = document.createElement('div');
        row.className = 'input-row form-data-row' + (!enabled ? ' row-disabled' : '');
        row.dataset.rowType = type;
        row.dataset.filename = filename || '';
        row.dataset.contentType = contentType || '';
        row.dataset.fileBase64 = type === 'file' ? initialVal : '';

        row.innerHTML = `
            <label class="row-toggle-wrap" title="${enabled ? 'Disable field' : 'Enable field'}">
                <input type="checkbox" class="row-toggle" ${enabled ? 'checked' : ''} />
            </label>
            <input type="text" class="h-key fd-key" placeholder="Field Name" value="${DOM.escapeHTML(initialKey)}" />
            <select class="fd-type-select" aria-label="Field type">
                <option value="text" ${type === 'text' ? 'selected' : ''}>Text</option>
                <option value="file" ${type === 'file' ? 'selected' : ''}>File</option>
            </select>
            <div class="fd-val-container">
                <input type="text" class="h-val fd-text-input ${type === 'file' ? 'hidden' : ''}" placeholder="Field Value" value="${type === 'text' ? DOM.escapeHTML(initialVal) : ''}" />
                <div class="fd-file-controls ${type === 'text' ? 'hidden' : ''}">
                    <input type="file" class="fd-file-input hidden" />
                    <button type="button" class="toolbar-btn fd-choose-btn">Choose file</button>
                    <span class="fd-file-label">${filename ? DOM.escapeHTML(filename) : 'No file chosen'}</span>
                </div>
            </div>
            <button class="remove-btn" title="Remove field">×</button>
        `;

        const typeSelect = row.querySelector('.fd-type-select');
        const textInput = row.querySelector('.fd-text-input');
        const fileControls = row.querySelector('.fd-file-controls');
        const fileInput = row.querySelector('.fd-file-input');
        const chooseBtn = row.querySelector('.fd-choose-btn');
        const fileLabel = row.querySelector('.fd-file-label');
        const toggle = row.querySelector('.row-toggle');

        toggle.addEventListener('change', () => {
            row.classList.toggle('row-disabled', !toggle.checked);
        });

        typeSelect.addEventListener('change', () => {
            const isFile = typeSelect.value === 'file';
            row.dataset.rowType = typeSelect.value;
            if (isFile) {
                textInput.classList.add('hidden');
                fileControls.classList.remove('hidden');
            } else {
                fileControls.classList.add('hidden');
                textInput.classList.remove('hidden');
            }
        });

        chooseBtn.addEventListener('click', () => fileInput.click());

        fileInput.addEventListener('change', () => {
            const file = fileInput.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
                const base64 = reader.result.split(',')[1] || '';
                row.dataset.fileBase64 = base64;
                row.dataset.filename = file.name;
                row.dataset.contentType = file.type || 'application/octet-stream';
                fileLabel.textContent = file.name;
                fileLabel.title = `${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
            };
            reader.readAsDataURL(file);
        });

        document.getElementById(containerId).appendChild(row);
        return row;
    },
    getFormDataRows(containerId) {
        const list = [];
        const container = document.getElementById(containerId);
        if (!container) return list;
        container.querySelectorAll('.form-data-row').forEach(row => {
            const toggle = row.querySelector('.row-toggle');
            const key = row.querySelector('.fd-key').value.trim();
            const type = row.dataset.rowType || 'text';
            let value = '';
            let filename = '';
            let contentType = '';

            if (type === 'file') {
                value = row.dataset.fileBase64 || '';
                filename = row.dataset.filename || '';
                contentType = row.dataset.contentType || 'application/octet-stream';
            } else {
                value = row.querySelector('.fd-text-input').value;
            }

            if (key || value) {
                list.push({
                    key,
                    value,
                    type,
                    filename,
                    contentType,
                    enabled: toggle ? toggle.checked : true
                });
            }
        });
        return list;
    }
};

window.TokenHelper = {
    parseJWT(token) {
        if (!token || typeof token !== 'string') return null;
        let clean = token.trim();
        if (clean.toLowerCase().startsWith('bearer ')) {
            clean = clean.slice(7).trim();
        }
        const parts = clean.split('.');
        if (parts.length !== 3) return null;
        try {
            const decodePart = (str) => {
                let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
                while (base64.length % 4) base64 += '=';
                return JSON.parse(decodeURIComponent(escape(atob(base64))));
            };
            const header = decodePart(parts[0]);
            const payload = decodePart(parts[1]);
            return { header, payload, cleanToken: clean };
        } catch (e) {
            return null;
        }
    }
};


// ---------------------------------------------------------------------------
// {{variable}} autocomplete for any text input / textarea inside `root`.
// Opens while typing after "{{", filters as you type; ↑/↓ to move, Enter/Tab to insert, Esc to close.
// getVars() returns [{ name, value?, source? }].
// ---------------------------------------------------------------------------
window.VarAutocomplete = {
    menu: null,
    state: null, // { input, start, items, active }

    attach(root, getVars) {
        if (!root) return;
        const isTextField = (el) => el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && /^(text|search|url)$/.test(el.type)));
        root.addEventListener('input', (e) => {
            if (isTextField(e.target)) this.update(e.target, getVars);
        });
        root.addEventListener('keydown', (e) => this.onKeydown(e));
        root.addEventListener('focusout', () => setTimeout(() => {
            if (this.state && document.activeElement !== this.state.input) this.close();
        }, 0));
    },

    update(input, getVars) {
        const before = input.value.slice(0, input.selectionStart ?? input.value.length);
        const match = before.match(/\{\{\s*([\w.-]*)$/);
        if (!match) return this.close();
        const query = match[1].toLowerCase();
        const items = getVars()
            .filter(v => v.name.toLowerCase().includes(query))
            .sort((a, b) => Number(b.name.toLowerCase().startsWith(query)) - Number(a.name.toLowerCase().startsWith(query)));
        if (!items.length) return this.close();
        this.state = { input, start: match.index, items, active: 0 };
        this.render();
    },

    render() {
        if (!this.menu) {
            this.menu = document.createElement('div');
            this.menu.className = 'var-suggest';
            this.menu.setAttribute('role', 'listbox');
            // Keep focus in the field while clicking a suggestion
            this.menu.addEventListener('pointerdown', (e) => e.preventDefault());
            this.menu.addEventListener('click', (e) => {
                const item = e.target.closest('.var-suggest-item');
                if (item) this.insert(Number(item.dataset.index));
            });
        }
        const { input, items, active } = this.state;
        this.menu.innerHTML = items.slice(0, 50).map((v, i) => `
            <div class="var-suggest-item${i === active ? ' active' : ''}" role="option" data-index="${i}">
                <span class="var-suggest-name">{{${DOM.escapeHTML(v.name)}}}</span>
                ${v.value !== undefined ? `<span class="var-suggest-value">${DOM.escapeHTML(String(v.value).slice(0, 40)) || '<em>empty</em>'}</span>` : ''}
                ${v.source ? `<span class="var-suggest-source">${DOM.escapeHTML(v.source)}</span>` : ''}
            </div>`).join('');
        if (!this.menu.isConnected) document.body.appendChild(this.menu);

        const rect = input.getBoundingClientRect();
        const width = Math.min(Math.max(rect.width, 240), 360, window.innerWidth - 16);
        this.menu.style.width = `${width}px`;
        this.menu.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))}px`;
        const below = window.innerHeight - rect.bottom;
        if (below < 180 && rect.top > below) {
            this.menu.style.top = '';
            this.menu.style.bottom = `${window.innerHeight - rect.top + 4}px`;
        } else {
            this.menu.style.bottom = '';
            this.menu.style.top = `${rect.bottom + 4}px`;
        }
        this.menu.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
    },

    onKeydown(e) {
        if (!this.state || e.target !== this.state.input) return;
        const count = Math.min(this.state.items.length, 50);
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            this.state.active = (this.state.active + (e.key === 'ArrowDown' ? 1 : count - 1)) % count;
            this.render();
        } else if (e.key === 'Enter' || e.key === 'Tab') {
            e.preventDefault();
            e.stopPropagation();
            this.insert(this.state.active);
        } else if (e.key === 'Escape') {
            e.stopPropagation();
            this.close();
        }
    },

    insert(index) {
        const { input, start, items } = this.state;
        const name = items[index]?.name;
        if (!name) return this.close();
        const cursor = input.selectionStart ?? input.value.length;
        let after = input.value.slice(cursor);
        // Typing "{{" in some fields is followed by an auto-closed or existing "}}": don't double it
        after = after.replace(/^[\w.-]*\s*\}\}/, '');
        const insertion = `{{${name}}}`;
        input.value = input.value.slice(0, start) + insertion + after;
        input.selectionStart = input.selectionEnd = start + insertion.length;
        this.close();
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.focus();
    },

    close() {
        this.state = null;
        this.menu?.remove();
    }
};
window.addEventListener('resize', () => VarAutocomplete.close());
document.addEventListener('scroll', () => VarAutocomplete.close(), true);

// ---------------------------------------------------------------------------
// Collapsible JSON tree. Nodes deeper than `openDepth` are built lazily when first opened.
// ---------------------------------------------------------------------------
window.JsonTree = {
    build(data, openDepth = 2) {
        const root = document.createElement('div');
        root.className = 'json-tree';
        root.appendChild(this.node(data, null, 0, openDepth));
        return root;
    },

    // Build every lazy node (used by search, so matches inside closed nodes are found)
    buildAll(root) {
        let pending;
        while ((pending = root.querySelectorAll('details[data-lazy]')).length) {
            pending.forEach(d => this.fill(d));
        }
    },

    span(cls, text) {
        const el = document.createElement('span');
        el.className = cls;
        el.textContent = text;
        return el;
    },

    keyLabel(key, row) {
        if (key === null) return;
        row.appendChild(this.span(typeof key === 'number' ? 'jt-index' : 'jt-key', typeof key === 'number' ? String(key) : JSON.stringify(key)));
        row.appendChild(this.span('jt-punct', ': '));
    },

    node(value, key, depth, openDepth) {
        if (value === null || typeof value !== 'object') {
            const row = document.createElement('div');
            row.className = 'jt-row';
            this.keyLabel(key, row);
            const type = value === null ? 'null' : typeof value;
            row.appendChild(this.span(`jt-${type}`, type === 'string' ? JSON.stringify(value) : String(value)));
            return row;
        }
        const isArray = Array.isArray(value);
        const size = isArray ? value.length : Object.keys(value).length;
        const details = document.createElement('details');
        details.className = 'jt-branch';
        const summary = document.createElement('summary');
        this.keyLabel(key, summary);
        summary.appendChild(this.span('jt-punct', isArray ? '[' : '{'));
        summary.appendChild(this.span('jt-meta', size === 0 ? '' : ` ${size} ${isArray ? (size === 1 ? 'item' : 'items') : (size === 1 ? 'key' : 'keys')} `));
        summary.appendChild(this.span('jt-punct', isArray ? ']' : '}'));
        details.appendChild(summary);
        details._value = value;
        details._depth = depth;
        details._openDepth = openDepth;
        if (size === 0) {
            details.classList.add('jt-empty');
        } else if (depth < openDepth) {
            details.open = true;
            this.fill(details);
        } else {
            details.dataset.lazy = '1';
            details.addEventListener('toggle', () => { if (details.open) this.fill(details); }, { once: true });
        }
        return details;
    },

    fill(details) {
        if (!details.dataset.lazy && details.querySelector(':scope > .jt-children')) return;
        delete details.dataset.lazy;
        const children = document.createElement('div');
        children.className = 'jt-children';
        const value = details._value;
        const entries = Array.isArray(value) ? value.map((v, i) => [i, v]) : Object.entries(value);
        for (const [k, v] of entries) children.appendChild(this.node(v, k, details._depth + 1, details._openDepth));
        details.appendChild(children);
    }
};

// ---------------------------------------------------------------------------
// Find-in-text: wraps matches in <mark class="find-hit"> inside a container.
// ---------------------------------------------------------------------------
window.TextFinder = {
    MAX_HITS: 2000,

    clear(root) {
        root.querySelectorAll('mark.find-hit').forEach(m => m.replaceWith(document.createTextNode(m.textContent)));
        root.normalize();
    },

    // Returns the list of <mark> elements, in document order
    highlight(root, query) {
        this.clear(root);
        if (!query) return [];
        const needle = query.toLowerCase();
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        const textNodes = [];
        while (walker.nextNode()) textNodes.push(walker.currentNode);
        const hits = [];
        for (const node of textNodes) {
            const text = node.nodeValue;
            const lower = text.toLowerCase();
            let idx = lower.indexOf(needle);
            if (idx === -1) continue;
            const frag = document.createDocumentFragment();
            let last = 0;
            while (idx !== -1 && hits.length < this.MAX_HITS) {
                frag.appendChild(document.createTextNode(text.slice(last, idx)));
                const mark = document.createElement('mark');
                mark.className = 'find-hit';
                mark.textContent = text.slice(idx, idx + needle.length);
                frag.appendChild(mark);
                hits.push(mark);
                last = idx + needle.length;
                idx = lower.indexOf(needle, last);
            }
            frag.appendChild(document.createTextNode(text.slice(last)));
            node.replaceWith(frag);
            if (hits.length >= this.MAX_HITS) break;
        }
        return hits;
    }
};


// ---------------------------------------------------------------------------
// Small popover menu: Menu.open(anchorEl, [{ label, onClick, danger }, 'separator', …])
// ---------------------------------------------------------------------------
window.Menu = {
    el: null,
    cleanup: null,

    open(anchor, items) {
        this.close();
        const menu = document.createElement('div');
        menu.className = 'popover-menu';
        menu.setAttribute('role', 'menu');
        items.forEach(item => {
            if (item === 'separator') {
                menu.appendChild(Object.assign(document.createElement('div'), { className: 'popover-sep' }));
                return;
            }
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `popover-item${item.danger ? ' danger' : ''}`;
            btn.setAttribute('role', 'menuitem');
            btn.textContent = item.label;
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.close();
                item.onClick();
            });
            menu.appendChild(btn);
        });
        document.body.appendChild(menu);

        const r = anchor.getBoundingClientRect();
        const w = menu.offsetWidth, h = menu.offsetHeight;
        menu.style.left = `${Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8))}px`;
        menu.style.top = `${r.bottom + 4 + h > window.innerHeight - 8 ? Math.max(8, r.top - h - 4) : r.bottom + 4}px`;
        menu.querySelector('button')?.focus({ preventScroll: true });

        const onDown = (e) => { if (!menu.contains(e.target) && e.target !== anchor && !anchor.contains(e.target)) this.close(); };
        const onKey = (e) => {
            if (e.key === 'Escape') { e.stopPropagation(); this.close(); anchor.focus?.(); }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                const btns = [...menu.querySelectorAll('button')];
                const i = btns.indexOf(document.activeElement);
                btns[(i + (e.key === 'ArrowDown' ? 1 : btns.length - 1)) % btns.length]?.focus();
            }
        };
        const onScroll = (e) => { if (!menu.contains(e.target)) this.close(); };
        document.addEventListener('pointerdown', onDown, true);
        document.addEventListener('keydown', onKey, true);
        window.addEventListener('resize', onScroll);
        document.addEventListener('scroll', onScroll, true);
        this.el = menu;
        this.cleanup = () => {
            document.removeEventListener('pointerdown', onDown, true);
            document.removeEventListener('keydown', onKey, true);
            window.removeEventListener('resize', onScroll);
            document.removeEventListener('scroll', onScroll, true);
        };
    },

    // Toggle: clicking the same anchor again closes the menu
    toggle(anchor, items) {
        if (this.el && this.anchor === anchor) return this.close();
        this.open(anchor, items);
        this.anchor = anchor;
    },

    close() {
        this.cleanup?.();
        this.cleanup = null;
        this.el?.remove();
        this.el = null;
        this.anchor = null;
    }
};
