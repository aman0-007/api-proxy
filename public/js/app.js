document.addEventListener('DOMContentLoaded', () => {
    let rawResponseData = null;
    let rawResponseHeaders = null;
    let currentCollectionId = null;
    let binaryFileState = null; // { name, size, type, base64 }

    // Multi-Environment Profiles State in Modal
    let modalViewingProfile = StorageService.getActiveProfileName();

    // Initialize UI Components
    DOM.initDropdowns();

    // Request Config Tabs
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.tab-btn, .tab-content').forEach(el => el.classList.remove('active'));
            btn.classList.add('active');
            const target = document.getElementById(btn.dataset.tab);
            if (target) target.classList.add('active');
        });
    });

    // Response Sub-Tabs (Body vs Headers)
    document.querySelectorAll('.resp-tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.resp-tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.resp-tab-content').forEach(c => {
                c.classList.remove('active');
                c.classList.add('hidden');
            });
            btn.classList.add('active');
            const target = document.getElementById(btn.dataset.respTab);
            if (target) {
                target.classList.remove('hidden');
                target.classList.add('active');
            }

            const isBody = btn.dataset.respTab === 'resp-tab-body';
            const isHeaders = btn.dataset.respTab === 'resp-tab-headers';
            document.getElementById('response-format-selector').style.display = isBody ? 'flex' : 'none';
            document.getElementById('response-headers-meta').style.display = isHeaders ? 'flex' : 'none';
            document.getElementById('resp-search-btn')?.classList.toggle('hidden', !isBody);
            document.querySelector('.response-actions')?.classList.toggle('hidden', !isBody && !isHeaders);
        });
    });

    // ----------------------------------------------------
    // Body Formats Handling
    // ----------------------------------------------------
    const bodyContainers = {
        'json': document.getElementById('body-raw-container'),
        'xml': document.getElementById('body-raw-container'),
        'text': document.getElementById('body-raw-container'),
        'form-data': document.getElementById('body-form-data-container'),
        'urlencoded': document.getElementById('body-urlencoded-container'),
        'binary': document.getElementById('body-binary-container'),
        'none': document.getElementById('body-none-container')
    };

    const updateBodyFormatUI = (format) => {
        const textArea = document.getElementById('request-body');
        const prettifyBtn = document.getElementById('prettify-body-btn');

        // Hide all body containers
        Object.values(bodyContainers).forEach(el => {
            if (el) el.classList.add('hidden');
        });

        // Show selected container
        if (bodyContainers[format]) {
            bodyContainers[format].classList.remove('hidden');
        }

        // Prettify button is available for raw JSON / Text
        if (prettifyBtn) {
            prettifyBtn.style.display = (format === 'json' || format === 'text') ? 'inline-flex' : 'none';
        }

        // Update placeholder for raw textarea
        if (format === 'json') {
            textArea.placeholder = '{\n  "key": "value"\n}';
        } else if (format === 'xml') {
            textArea.placeholder = '<root>\n  <item>value</item>\n</root>';
        } else if (format === 'text') {
            textArea.placeholder = 'Enter plain text here...';
        }
    };

    document.getElementById('body-format-dropdown').addEventListener('change', (e) => {
        updateBodyFormatUI(e.detail.value);
    });

    // JSON Prettifier & Validator
    document.getElementById('prettify-body-btn').addEventListener('click', () => {
        const textArea = document.getElementById('request-body');
        const content = textArea.value.trim();

        if (!content) {
            return Toast.show("Request body is empty", "error");
        }

        try {
            const parsed = JSON.parse(content);
            textArea.value = JSON.stringify(parsed, null, 2);
            Toast.show("JSON is valid and formatted!", "success");
        } catch (err) {
            Toast.show(`Invalid JSON: ${err.message}`, "error");
            textArea.focus();
        }
    });

    // Multipart form-data row adder
    document.getElementById('add-form-data-btn').addEventListener('click', () => {
        DOM.addFormDataRow('form-data-list', '', '', 'text', '', '', true);
    });

    // x-www-form-urlencoded row adder
    document.getElementById('add-urlencoded-btn').addEventListener('click', () => {
        DOM.addRow('urlencoded-list', 'Key', 'Value', '', '', true, true);
    });

    // Binary file upload handling
    const binaryInput = document.getElementById('binary-file-input');
    const binaryDropzone = document.getElementById('binary-dropzone');
    const binaryFileInfo = document.getElementById('binary-file-info');
    const binaryName = document.getElementById('binary-info-name');
    const binaryMeta = document.getElementById('binary-info-meta');
    const clearBinaryBtn = document.getElementById('clear-binary-btn');

    const handleBinaryFile = (file) => {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            const base64 = reader.result.split(',')[1] || '';
            binaryFileState = {
                name: file.name,
                size: file.size,
                type: file.type || 'application/octet-stream',
                base64
            };
            binaryName.textContent = file.name;
            const sizeStr = file.size < 1024 ? `${file.size} B` : `${(file.size / 1024).toFixed(1)} KB`;
            binaryMeta.textContent = `${sizeStr} • ${binaryFileState.type}`;
            binaryFileInfo.classList.remove('hidden');
            Toast.show(`Loaded file: ${file.name}`);
        };
        reader.readAsDataURL(file);
    };

    binaryDropzone.addEventListener('click', () => binaryInput.click());
    binaryInput.addEventListener('change', () => {
        if (binaryInput.files[0]) handleBinaryFile(binaryInput.files[0]);
    });

    binaryDropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        binaryDropzone.classList.add('dragover');
    });
    binaryDropzone.addEventListener('dragleave', () => binaryDropzone.classList.remove('dragover'));
    binaryDropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        binaryDropzone.classList.remove('dragover');
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            handleBinaryFile(e.dataTransfer.files[0]);
        }
    });

    clearBinaryBtn.addEventListener('click', () => {
        binaryFileState = null;
        binaryInput.value = '';
        binaryFileInfo.classList.add('hidden');
        Toast.show("Binary file removed");
    });

    // ----------------------------------------------------
    // Auth UI Logic & Helpers
    // ----------------------------------------------------
    const renderAuthUI = (type, authData = {}) => {
        const container = document.getElementById('auth-inputs');
        if (type === 'bearer') {
            container.innerHTML = `
                <div class="auth-sub-container">
                    <div class="auth-grid">
                        <div class="auth-field narrow"><label class="auth-field-label" for="auth-bearer-prefix">Prefix</label><input type="text" id="auth-bearer-prefix" placeholder="Bearer" value="${DOM.escapeHTML(authData.authPrefix || 'Bearer')}" autocapitalize="off" /></div>
                        <div class="auth-field"><label class="auth-field-label" for="auth-bearer-token">Token</label><input type="text" id="auth-bearer-token" placeholder="Paste token or {{variable}}" value="${DOM.escapeHTML(authData.authToken || '')}" autocapitalize="off" spellcheck="false" /></div>
                    </div>
                    <div class="auth-token-helpers">
                        <button type="button" id="auth-strip-bearer-btn" class="outline-btn mini-btn" title="Remove a pasted 'Bearer ' prefix">Strip "Bearer"</button>
                        <button type="button" id="auth-inspect-jwt-btn" class="outline-btn mini-btn" title="Inspect & Decode JWT Claims">Inspect JWT</button>
                        <button type="button" id="auth-clear-token-btn" class="outline-btn mini-btn" title="Clear token">Clear</button>
                    </div>
                </div>
            `;

            // Token Helpers Handlers
            container.querySelector('#auth-strip-bearer-btn').addEventListener('click', () => {
                const tokenInput = container.querySelector('#auth-bearer-token');
                let val = tokenInput.value.trim();
                if (val.toLowerCase().startsWith('bearer ')) {
                    tokenInput.value = val.slice(7).trim();
                    Toast.show("Stripped 'Bearer ' prefix!");
                } else {
                    Toast.show("No leading 'Bearer ' prefix found");
                }
            });

            container.querySelector('#auth-clear-token-btn').addEventListener('click', () => {
                container.querySelector('#auth-bearer-token').value = '';
            });

            container.querySelector('#auth-inspect-jwt-btn').addEventListener('click', () => {
                const rawToken = container.querySelector('#auth-bearer-token').value.trim();
                const resolvedToken = StorageService.applyEnv(rawToken);
                const parsed = TokenHelper.parseJWT(resolvedToken);

                if (!parsed) {
                    return Toast.show("Invalid JWT structure (must have 3 dot-separated segments)", "error");
                }

                // Check expiration
                let expStatus = '<span style="color:#8c90a4;">No expiration (exp) claim</span>';
                if (parsed.payload.exp) {
                    const expTimeMs = parsed.payload.exp * 1000;
                    const diffMs = expTimeMs - Date.now();
                    const expDateStr = new Date(expTimeMs).toLocaleString();
                    if (diffMs > 0) {
                        const hours = Math.round(diffMs / 3600000);
                        expStatus = `<span style="color:#4caf50; font-weight:bold;">Valid</span> (Expires in ~${hours}h • ${expDateStr})`;
                    } else {
                        const hoursAgo = Math.round(Math.abs(diffMs) / 3600000);
                        expStatus = `<span style="color:#ef5350; font-weight:bold;">EXPIRED</span> (~${hoursAgo}h ago • ${expDateStr})`;
                    }
                }

                const overlay = Dialog.createOverlay();
                overlay.innerHTML = `
                    <div class="custom-dialog" style="max-width: 580px; width: 92%;">
                        <h3 style="margin-bottom:10px;">Decoded JWT Token</h3>
                        <div style="font-size:12px; margin-bottom:8px; color:#8c90a4;">
                            Status: ${expStatus}
                        </div>
                        <div style="font-size:11px; color:#8c90a4; margin-bottom:4px; font-weight:bold;">HEADER</div>
                        <pre class="jwt-claims-pre" style="max-height:120px; margin-bottom:10px;">${DOM.escapeHTML(JSON.stringify(parsed.header, null, 2))}</pre>
                        <div style="font-size:11px; color:#8c90a4; margin-bottom:4px; font-weight:bold;">PAYLOAD CLAIMS</div>
                        <pre class="jwt-claims-pre">${DOM.escapeHTML(JSON.stringify(parsed.payload, null, 2))}</pre>
                        <div class="dialog-actions" style="margin-top:14px;">
                            <button class="dialog-btn dialog-cancel">Close</button>
                        </div>
                    </div>
                `;
                overlay.querySelector('.dialog-cancel').onclick = () => overlay.remove();
            });

        } else if (type === 'apikey') {
            const currentAddTo = authData.apiKeyAddTo || 'header';
            container.innerHTML = `
                <div class="auth-sub-container">
                    <div class="auth-grid">
                        <div class="auth-field"><label class="auth-field-label" for="auth-api-key-name">Key</label><input type="text" id="auth-api-key-name" placeholder="X-API-Key" value="${DOM.escapeHTML(authData.apiKeyName || 'X-API-Key')}" autocapitalize="off" /></div>
                        <div class="auth-field"><label class="auth-field-label" for="auth-api-key-val">Value</label><input type="text" id="auth-api-key-val" placeholder="{{api_key}}" value="${DOM.escapeHTML(authData.apiKeyValue || '')}" autocapitalize="off" spellcheck="false" /></div>
                    </div>
                    <div class="auth-radio-row">
                        <span class="auth-field-label">Send in</span>
                        <label class="auth-radio-label"><input type="radio" name="api-key-add-to" value="header" ${currentAddTo === 'header' ? 'checked' : ''} /> Header</label>
                        <label class="auth-radio-label"><input type="radio" name="api-key-add-to" value="query" ${currentAddTo === 'query' ? 'checked' : ''} /> Query param</label>
                    </div>
                    <div class="auth-token-helpers">
                        <span class="auth-field-label">Presets</span>
                        <button type="button" class="outline-btn mini-btn preset-x-key">X-API-Key</button>
                        <button type="button" class="outline-btn mini-btn preset-query-key">api_key (Query)</button>
                        <button type="button" class="outline-btn mini-btn preset-auth-header">Authorization</button>
                    </div>
                </div>
            `;

            container.querySelector('.preset-x-key').addEventListener('click', () => {
                container.querySelector('#auth-api-key-name').value = 'X-API-Key';
                container.querySelector('input[name="api-key-add-to"][value="header"]').checked = true;
            });
            container.querySelector('.preset-query-key').addEventListener('click', () => {
                container.querySelector('#auth-api-key-name').value = 'api_key';
                container.querySelector('input[name="api-key-add-to"][value="query"]').checked = true;
            });
            container.querySelector('.preset-auth-header').addEventListener('click', () => {
                container.querySelector('#auth-api-key-name').value = 'Authorization';
                container.querySelector('input[name="api-key-add-to"][value="header"]').checked = true;
            });

        } else if (type === 'basic') {
            container.innerHTML = `
                <div class="auth-sub-container">
                    <div class="auth-grid">
                        <div class="auth-field"><label class="auth-field-label" for="auth-basic-user">Username</label><input type="text" id="auth-basic-user" placeholder="Username" value="${DOM.escapeHTML(authData.authUser || '')}" autocapitalize="off" /></div>
                        <div class="auth-field"><label class="auth-field-label" for="auth-basic-pass">Password</label><div class="password-wrap">
                            <input type="password" id="auth-basic-pass" placeholder="Password" value="${DOM.escapeHTML(authData.authPass || '')}" />
                            <button type="button" id="toggle-basic-pass-btn" class="outline-btn mini-btn">Show</button>
                        </div></div>
                    </div>
                </div>
            `;

            const passInput = container.querySelector('#auth-basic-pass');
            const toggleBtn = container.querySelector('#toggle-basic-pass-btn');
            toggleBtn.addEventListener('click', () => {
                if (passInput.type === 'password') {
                    passInput.type = 'text';
                    toggleBtn.textContent = 'Hide';
                } else {
                    passInput.type = 'password';
                    toggleBtn.textContent = 'Show';
                }
            });

        } else {
            container.innerHTML = `<p class="text-muted mt-10">This request does not use any authorization.</p>`;
        }
    };

    document.getElementById('auth-type-dropdown').addEventListener('change', (e) => {
        renderAuthUI(e.detail.value);
    });

    // Dynamic Rows Event Listeners with toggle checkboxes
    document.getElementById('add-param-btn').addEventListener('click', () => DOM.addRow('params-list', 'Param Key', 'Value', '', '', true, true));
    document.getElementById('add-header-btn').addEventListener('click', () => DOM.addRow('headers-list', 'Header Key', 'Value', '', '', true, true));
    document.getElementById('add-env-btn').addEventListener('click', () => addEnvRow().querySelector('.h-key').focus());
    document.addEventListener('click', (e) => {
        if (!e.target.classList.contains('remove-btn')) return;
        e.target.closest('.input-row').remove();
        updateTabCounts();
    });

    // Show how many enabled params / headers a request has on their tabs
    const updateTabCounts = () => {
        [['params-list', 'params-count'], ['headers-list', 'headers-count']].forEach(([listId, badgeId]) => {
            const n = Object.keys(DOM.getRowData(listId)).length;
            const badge = document.getElementById(badgeId);
            badge.textContent = n;
            badge.classList.toggle('hidden', n === 0);
        });
    };
    ['params-list', 'headers-list'].forEach(id => {
        const list = document.getElementById(id);
        list.addEventListener('input', updateTabCounts);
        list.addEventListener('change', updateTabCounts);
    });

    // Modals Handling (currentTarget: the close buttons contain SVG children)
    document.querySelectorAll('.close-modal-btn').forEach(btn => btn.addEventListener('click', (e) => e.currentTarget.closest('.modal').classList.add('hidden')));
    // Escape closes the topmost dialog, otherwise any open modal
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        const overlays = document.querySelectorAll('.custom-dialog-overlay');
        if (overlays.length) {
            const top = overlays[overlays.length - 1];
            // Prompt dialogs handle Escape themselves; others cancel so pending promises resolve
            if (!top.querySelector('#dialog-prompt-input')) {
                const cancel = top.querySelector('.dialog-cancel');
                if (cancel) cancel.click(); else top.remove();
            }
            return;
        }
        document.querySelectorAll('.var-autocomplete-menu').forEach(el => el.remove());
        document.querySelectorAll('.modal:not(.hidden)').forEach(m => m.classList.add('hidden'));
    });
    document.querySelectorAll('.modal').forEach(modal => {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) modal.classList.add('hidden');
        });
    });

    // ----------------------------------------------------
    // Multi-Environment Profiles
    // ----------------------------------------------------
    const ENV_SHORT_NAMES = { development: 'dev', dev: 'dev', production: 'prod', prod: 'prod', staging: 'staging', stage: 'staging', testing: 'test', test: 'test' };
    const updateEnvButtonLabel = () => {
        const name = StorageService.getActiveProfileName() || 'Development';
        const lower = name.toLowerCase();
        const envBtn = document.getElementById('open-env-btn');
        document.getElementById('env-label').textContent = ENV_SHORT_NAMES[lower] || (lower.length <= 10 ? lower : lower.slice(0, 8) + '…');
        envBtn.dataset.env = ENV_SHORT_NAMES[lower] || 'custom';
        envBtn.title = `Active environment: ${name} (click to manage)`;
    };

    window.addEventListener('profileChanged', () => {
        updateEnvButtonLabel();
    });

    // Environment Profiles Modal Rendering
    const renderEnvModal = (selectedProfileName = null) => {
        const data = StorageService.getProfilesData();
        const profileNames = Object.keys(data.profiles);
        if (profileNames.length === 0) {
            data.profiles['Development'] = {};
            data.activeProfile = 'Development';
            StorageService.setProfilesData(data);
        }

        if (!selectedProfileName || !data.profiles[selectedProfileName]) {
            selectedProfileName = data.activeProfile || Object.keys(data.profiles)[0];
        }
        modalViewingProfile = selectedProfileName;

        const tabsContainer = document.getElementById('profile-tabs-list');
        tabsContainer.innerHTML = Object.keys(data.profiles).map(name => {
            const isActive = name === data.activeProfile;
            const isViewing = name === modalViewingProfile;
            return `
                <button type="button" class="profile-tab ${isViewing ? 'active' : ''}" data-profile="${DOM.escapeHTML(name)}">
                    ${DOM.escapeHTML(name)}
                    ${isActive ? '<span class="profile-active-tag">Active</span>' : ''}
                </button>
            `;
        }).join('');

        tabsContainer.querySelectorAll('.profile-tab').forEach(btn => {
            btn.addEventListener('click', () => {
                renderEnvModal(btn.dataset.profile);
            });
        });

        // Update profile meta bar
        const isViewingActive = modalViewingProfile === data.activeProfile;
        document.getElementById('viewing-profile-name').textContent = modalViewingProfile;
        const activeTag = document.getElementById('viewing-profile-tag');
        const setActiveBtn = document.getElementById('set-active-profile-btn');

        if (isViewingActive) {
            activeTag.classList.remove('hidden');
            activeTag.style.display = 'inline-block';
            setActiveBtn.classList.add('hidden');
        } else {
            activeTag.classList.add('hidden');
            activeTag.style.display = 'none';
            setActiveBtn.classList.remove('hidden');
        }

        // Render variables for modalViewingProfile
        const envList = document.getElementById('env-list');
        envList.innerHTML = '';
        const vars = data.profiles[modalViewingProfile] || {};
        const secretKeys = StorageService.getSecretKeys(modalViewingProfile);
        Object.entries(vars).forEach(([k, v]) => addEnvRow(k, v, secretKeys.includes(k)));
    };

    // Env variable row with a lock toggle: secret values are masked except while editing
    const addEnvRow = (key = '', value = '', secret = false) => {
        DOM.addRow('env-list', 'VARIABLE_NAME', 'Value', key, value, true, false);
        const row = document.getElementById('env-list').lastElementChild;
        const valInput = row.querySelector('.h-val');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'secret-toggle';
        btn.innerHTML = `<svg class="ui-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
        const apply = (on) => {
            row.classList.toggle('is-secret', on);
            btn.setAttribute('aria-pressed', String(on));
            btn.title = on ? 'Secret: hidden on screen and left out of backups. Click to make it plain.' : 'Mark as secret';
            if (document.activeElement !== valInput) valInput.type = on ? 'password' : 'text';
        };
        btn.addEventListener('click', () => apply(!row.classList.contains('is-secret')));
        valInput.addEventListener('focus', () => { valInput.type = 'text'; });
        valInput.addEventListener('blur', () => { if (row.classList.contains('is-secret')) valInput.type = 'password'; });
        valInput.autocomplete = 'off';
        row.querySelector('.remove-btn')?.before(btn);
        apply(secret);
        return row;
    };

    document.getElementById('open-env-btn').addEventListener('click', () => {
        renderEnvModal(StorageService.getActiveProfileName());
        document.getElementById('env-modal').classList.remove('hidden');
    });

    // Set Active Profile Button inside Modal
    document.getElementById('set-active-profile-btn').addEventListener('click', () => {
        StorageService.setActiveProfile(modalViewingProfile);
        renderEnvModal(modalViewingProfile);
        updateEnvButtonLabel();
        Toast.show(`Set "${modalViewingProfile}" as active environment`);
    });

    // Create New Profile (starts as a copy of the active profile's variables)
    document.getElementById('new-profile-btn').addEventListener('click', async () => {
        const name = await Dialog.prompt('New environment profile', '', 'e.g. QA');
        if (!name) return;
        const data = StorageService.getProfilesData();
        if (data.profiles[name]) return Toast.show('A profile with that name already exists', 'error');
        data.profiles[name] = { ...StorageService.getActiveEnv() };
        data.secrets = { ...(data.secrets || {}), [name]: [...StorageService.getSecretKeys()] };
        StorageService.setProfilesData(data);
        renderEnvModal(name);
        Toast.show(`Profile "${name}" created`);
    });

    // Duplicate Profile
    document.getElementById('duplicate-profile-btn').addEventListener('click', () => {
        const data = StorageService.getProfilesData();
        let newName = `${modalViewingProfile} Copy`;
        let counter = 1;
        while (data.profiles[newName]) {
            counter++;
            newName = `${modalViewingProfile} Copy ${counter}`;
        }
        data.profiles[newName] = { ...data.profiles[modalViewingProfile] };
        data.secrets = { ...(data.secrets || {}), [newName]: [...StorageService.getSecretKeys(modalViewingProfile)] };
        StorageService.setProfilesData(data);
        renderEnvModal(newName);
        updateEnvButtonLabel();
        Toast.show(`Duplicated to "${newName}"`);
    });

    // Rename Profile (keeps its position in the tab order)
    document.getElementById('rename-profile-btn').addEventListener('click', async () => {
        const oldName = modalViewingProfile;
        const newName = await Dialog.prompt('Rename profile', oldName, 'Profile name');
        if (!newName || newName === oldName) return;
        const data = StorageService.getProfilesData();
        if (data.profiles[newName]) return Toast.show('A profile with that name already exists', 'error');
        data.profiles = Object.fromEntries(Object.entries(data.profiles).map(([k, v]) => [k === oldName ? newName : k, v]));
        if (data.activeProfile === oldName) data.activeProfile = newName;
        if (data.secrets?.[oldName]) { data.secrets[newName] = data.secrets[oldName]; delete data.secrets[oldName]; }
        StorageService.setProfilesData(data);
        renderEnvModal(newName);
        updateEnvButtonLabel();
        Toast.show(`Renamed to "${newName}"`);
    });

    // Delete Profile
    document.getElementById('delete-profile-btn').addEventListener('click', async () => {
        const data = StorageService.getProfilesData();
        const names = Object.keys(data.profiles);
        if (names.length <= 1) {
            return Toast.show("Cannot delete the only remaining profile", "error");
        }
        if (await Dialog.confirm(`Delete profile "${modalViewingProfile}"?`)) {
            delete data.profiles[modalViewingProfile];
            if (data.secrets) delete data.secrets[modalViewingProfile];
            if (data.activeProfile === modalViewingProfile) {
                data.activeProfile = Object.keys(data.profiles)[0];
            }
            StorageService.setProfilesData(data);
            renderEnvModal(data.activeProfile);
            updateEnvButtonLabel();
            Toast.show(`Deleted profile`);
        }
    });

    // Save Environment Variables
    document.getElementById('save-env-btn').addEventListener('click', () => {
        const currentVars = DOM.getRowData('env-list');
        const secretKeys = [...document.querySelectorAll('#env-list .input-row.is-secret .h-key')].map(i => i.value.trim()).filter(k => k in currentVars);
        const data = StorageService.getProfilesData();
        data.profiles[modalViewingProfile] = currentVars;
        data.secrets = { ...(data.secrets || {}), [modalViewingProfile]: secretKeys };
        StorageService.setProfilesData(data);
        document.getElementById('env-modal').classList.add('hidden');
        Toast.show(`Saved variables for "${modalViewingProfile}"`);
    });

    // ----------------------------------------------------
    // Workflows (master/detail editor, inherited auth, extracts, assertions)
    // ----------------------------------------------------
    let activeChainId = StorageService.getChains()[0]?.id || 'chain_json_placeholder';
    let selectedStepId = null;
    let activeInspectorTab = 'request'; // 'request' | 'extracts' | 'assertions' | 'response'
    let lastWorkflowResults = {};
    let activeRuntimeContext = {};
    let isWorkflowRunning = false;
    let runningStepId = null;
    let retryInfo = null;      // { stepId, attempt, max } while a step is being retried
    let lastRunReport = null;  // data for "Download report" after a full run

    // Test results + console output from scripts (shared by workflow steps and the request editor)
    const renderScriptResults = (tests = [], logs = [], error = '') => {
        if (!tests.length && !(logs || []).length && !error) return '';
        const passed = tests.filter(t => t.passed).length;
        return `
            <div class="script-results">
                ${error ? `<div class="script-error">${DOM.escapeHTML(error)}</div>` : ''}
                ${tests.length ? `
                    <div class="script-results-head"><span class="badge ${passed === tests.length ? 'status-green' : 'status-red'}">${passed}/${tests.length} tests passed</span></div>
                    <ul class="test-list">${tests.map(t => `
                        <li class="${t.passed ? 'pass' : 'fail'}">
                            <span class="test-mark" aria-label="${t.passed ? 'Passed' : 'Failed'}">${t.passed ? '✓' : '✗'}</span>
                            <span class="test-name">${DOM.escapeHTML(t.name)}</span>
                            ${t.error ? `<span class="test-err">${DOM.escapeHTML(t.error)}</span>` : ''}
                        </li>`).join('')}
                    </ul>` : ''}
                ${(logs || []).length ? `
                    <div class="console-head">Console</div>
                    <pre class="console-out">${logs.map(l => `<span class="log-${DOM.escapeHTML(l.level)}">${l.phase === 'pre' ? '<span class="log-phase">pre</span> ' : ''}${DOM.escapeHTML(l.text)}</span>`).join('\n')}</pre>` : ''}
            </div>`;
    };
    let ribbonState = { status: 'Ready', duration: '' };

    const DEFAULT_WORKFLOW_AUTH = { type: 'none', token: '', prefix: 'Bearer', user: '', pass: '', keyName: '', keyValue: '', keyAddTo: 'header' };

    // Clean SVG Icons for Workflow UI (Consistent with application aesthetic)
    const WorkflowIcons = {
        playFrom: `<svg class="ui-icon" width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="4 4 13 12 4 20 4 4"/><polygon points="12 4 21 12 12 20 12 4"/></svg>`,
        grip: `<svg class="ui-icon" width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>`,
        copy: `<svg class="ui-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`,
        play: `<svg class="ui-icon" width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>`,
        spinner: `<svg class="ui-icon spinner-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><circle cx="12" cy="12" r="10" stroke-opacity="0.25"/><path d="M12 2a10 10 0 0 1 10 10"/></svg>`,
        load: `<svg class="ui-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6"/><path d="M10 14L21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>`,
        shield: `<svg class="ui-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
        check: `<svg class="ui-icon" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
        cross: `<svg class="ui-icon" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
        clock: `<svg class="ui-icon" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
        arrowRight: `<svg class="ui-icon chip-arrow" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>`,
        chevronUp: `<svg class="ui-icon" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>`,
        chevronDown: `<svg class="ui-icon" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`,
        trash: `<svg class="ui-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`,
        plus: `<svg class="ui-icon" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
        stop: `<svg class="ui-icon" width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="5" width="14" height="14" rx="2"/></svg>`,
        back: `<svg class="ui-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>`
    };

    // Mobile shows one pane at a time: 'master' = step list, 'detail' = inspector
    const setMobileWorkflowView = (view) => {
        const splitLayout = document.getElementById('chain-split-layout');
        if (!splitLayout) return;
        splitLayout.classList.toggle('view-detail', view === 'detail');
        splitLayout.classList.toggle('view-master', view !== 'detail');
    };

    const parseHeadersText = (text) => {
        const headers = {};
        if (!text) return headers;
        text.split('\n').forEach(line => {
            const idx = line.indexOf(':');
            if (idx > 0) {
                const key = line.slice(0, idx).trim();
                const val = line.slice(idx + 1).trim();
                if (key) headers[key] = val;
            }
        });
        return headers;
    };

    // Query params as "key=value" lines
    const parseParamsText = (text) => {
        const params = {};
        String(text || '').split('\n').forEach(line => {
            const t = line.trim();
            if (!t || t.startsWith('#')) return;
            const idx = t.indexOf('=');
            const key = (idx >= 0 ? t.slice(0, idx) : t).trim();
            if (key) params[key] = idx >= 0 ? t.slice(idx + 1).trim() : '';
        });
        return params;
    };
    const stringifyParams = (params) => Object.entries(params || {}).map(([k, v]) => `${k}=${v}`).join('\n');

    const stringifyHeaders = (headersObj) => {
        if (!headersObj || typeof headersObj !== 'object') return '';
        return Object.entries(headersObj).map(([k, v]) => `${k}: ${v}`).join('\n');
    };

    // Helper: Collect available variables for autocomplete / insertion
    const getAvailableVariables = (targetStepId = null) => {
        const chain = StorageService.getChain(activeChainId);
        const vars = [];
        const seen = new Set();

        // 1. Variables from earlier steps in active workflow
        if (chain && Array.isArray(chain.steps)) {
            for (const step of chain.steps) {
                if (targetStepId && step.id === targetStepId) {
                    break; // Only include variables extracted before this step
                }
                if (Array.isArray(step.extracts)) {
                    step.extracts.forEach(ext => {
                        const vName = (ext.variableName || '').trim();
                        if (vName && !seen.has(vName)) {
                            seen.add(vName);
                            vars.push({
                                name: vName,
                                source: step.name ? `Step: ${step.name.slice(0, 16)}` : 'Workflow',
                                type: 'workflow'
                            });
                        }
                    });
                }
            }
        }

        // 2. Active runtime context variables (from live execution)
        Object.keys(activeRuntimeContext).forEach(k => {
            if (!seen.has(k)) {
                seen.add(k);
                vars.push({
                    name: k,
                    source: 'Runtime',
                    type: 'runtime'
                });
            }
        });

        // 3. Environment profile variables
        const activeEnv = StorageService.getActiveEnv() || {};
        Object.keys(activeEnv).forEach(k => {
            if (!seen.has(k)) {
                seen.add(k);
                vars.push({
                    name: k,
                    source: 'Active Env',
                    type: 'env'
                });
            }
        });

        return vars;
    };

    // Helper: Insert variable at input cursor position
    const insertVariableAtCursor = (inputEl, varName) => {
        if (!inputEl) return;
        const insertion = `{{${varName}}}`;
        const start = inputEl.selectionStart ?? inputEl.value.length;
        const end = inputEl.selectionEnd ?? inputEl.value.length;
        const val = inputEl.value;

        // Check if user was already typing `{{` right before cursor
        let textBefore = val.substring(0, start);
        if (textBefore.endsWith('{{')) {
            textBefore = textBefore.slice(0, -2);
        }

        inputEl.value = textBefore + insertion + val.substring(end);
        inputEl.selectionStart = inputEl.selectionEnd = textBefore.length + insertion.length;
        inputEl.focus();
        inputEl.dispatchEvent(new Event('input', { bubbles: true }));
    };

    // Helper: Show variable autocomplete menu at target element
    const showVariableAutocomplete = (targetInput, anchorEl = null) => {
        document.querySelectorAll('.var-autocomplete-menu').forEach(el => el.remove());

        const vars = getAvailableVariables(selectedStepId);
        if (vars.length === 0) {
            Toast.show("No variables defined yet. Define extracts in prior steps or set environment variables.", "info");
            return;
        }

        const menu = document.createElement('div');
        menu.className = 'var-autocomplete-menu';

        menu.innerHTML = `
            <div class="var-autocomplete-header">Available Variables (Click to Insert)</div>
            ${vars.map(v => `
                <div class="var-autocomplete-item" data-var="${DOM.escapeHTML(v.name)}">
                    <span>{{${DOM.escapeHTML(v.name)}}}</span>
                    <span class="var-source-badge">${DOM.escapeHTML(v.source)}</span>
                </div>
            `).join('')}
        `;

        const ref = anchorEl || targetInput;
        const rect = ref.getBoundingClientRect();
        menu.style.position = 'fixed';
        menu.style.left = `${Math.max(10, Math.min(window.innerWidth - 270, rect.left))}px`;
        menu.style.top = `${rect.bottom + 4}px`;

        menu.addEventListener('click', (e) => {
            const item = e.target.closest('.var-autocomplete-item');
            if (!item) return;
            const varName = item.dataset.var;
            insertVariableAtCursor(targetInput, varName);
            menu.remove();
        });

        document.body.appendChild(menu);

        const closeHandler = (e) => {
            if (!menu.contains(e.target) && e.target !== ref) {
                menu.remove();
                document.removeEventListener('pointerdown', closeHandler);
            }
        };
        setTimeout(() => document.addEventListener('pointerdown', closeHandler), 50);
    };

    // Always mutate a fresh copy from storage, so edits made from different panes
    // (step list, inspector, settings drawer) never overwrite one another.
    const getActiveChain = () => StorageService.getChain(activeChainId);
    const mutateChain = (fn) => {
        const chain = getActiveChain();
        if (!chain) return null;
        chain.steps = chain.steps || [];
        fn(chain);
        StorageService.saveChain(chain);
        return chain;
    };
    const mutateStep = (stepId, fn) => mutateChain(chain => {
        const step = chain.steps.find(s => s.id === stepId);
        if (step) fn(step);
    });

    const stripStepNumber = (name) => String(name || '').replace(/^\d+\.\s*/, '');

    const describeAssertion = (a) => {
        switch (a.type) {
            case 'status_equals': return `Status = ${a.value}`;
            case 'response_time_lt': return `Time < ${a.value}ms`;
            case 'body_contains': return `Body contains "${a.value}"`;
            case 'json_path_exists': return `${a.path || a.value} exists`;
            case 'json_path_equals': return `${a.path} = ${a.value}`;
            default: return a.type;
        }
    };

    const describeExtractSource = (ext) => {
        if (ext.target === 'status') return 'Status code';
        if (ext.target === 'header') return `Header ${ext.sourcePath || ''}`;
        return `Body ${ext.sourcePath || '(root)'}`;
    };

    const updateRibbonUI = (status = ribbonState.status, duration = ribbonState.duration) => {
        ribbonState = { status, duration };
        const statusPill = document.getElementById('chain-status-pill');
        const durationPill = document.getElementById('chain-duration-pill');
        const countPill = document.getElementById('chain-steps-count-pill');
        const chipsContainer = document.getElementById('chain-vars-chips');

        if (statusPill) {
            statusPill.textContent = status;
            statusPill.className = 'badge ' + (/passed$/i.test(status) ? 'status-green' : (/failed$/i.test(status) ? 'status-red' : 'badge-default'));
        }
        if (durationPill) {
            durationPill.textContent = duration;
            durationPill.classList.toggle('hidden', !duration);
        }
        if (countPill) countPill.textContent = String((getActiveChain()?.steps || []).length);
        document.getElementById('chain-report-btn')?.classList.toggle('hidden', !lastRunReport || isWorkflowRunning);

        if (chipsContainer) {
            const keys = Object.keys(activeRuntimeContext);
            if (keys.length === 0) {
                chipsContainer.innerHTML = `<span class="chain-vars-empty">Extracted variables show here after a run</span>`;
            } else {
                chipsContainer.innerHTML = keys.map(k => `
                    <span class="chain-var-chip" title="${DOM.escapeHTML(String(activeRuntimeContext[k]))} (click to copy {{${DOM.escapeHTML(k)}}})" data-var-name="${DOM.escapeHTML(k)}">
                        <strong>${DOM.escapeHTML(k)}</strong> ${DOM.escapeHTML(String(activeRuntimeContext[k]).slice(0, 24))}
                    </span>
                `).join('');
            }
        }
    };

    document.getElementById('chain-vars-chips')?.addEventListener('click', (e) => {
        const chip = e.target.closest('.chain-var-chip');
        if (!chip) return;
        const vn = chip.dataset.varName;
        DOM.copyText(`{{${vn}}}`).then(ok => Toast.show(ok ? `Copied {{${vn}}}` : 'Failed to copy', ok ? 'success' : 'error'));
    });

    // Workflow selector + default auth inputs in the settings drawer
    const renderWorkflowMetaAndAuth = () => {
        const chains = StorageService.getChains();
        const select = document.getElementById('chain-select');
        if (select) {
            select.innerHTML = chains.map(c => `
                <option value="${DOM.escapeHTML(c.id)}" ${c.id === activeChainId ? 'selected' : ''}>${DOM.escapeHTML(c.name)}</option>
            `).join('');
        }

        const chain = getActiveChain();
        if (!chain) return;
        const auth = { ...DEFAULT_WORKFLOW_AUTH, ...(chain.auth || {}) };

        const authSelect = document.getElementById('workflow-auth-type');
        const authInputs = document.getElementById('workflow-auth-inputs');
        if (authSelect) authSelect.value = auth.type;
        if (!authInputs) return;

        if (auth.type === 'bearer') {
            authInputs.innerHTML = `
                <input type="text" data-field="token" class="workflow-auth-input wide" placeholder="Token or {{token}}" value="${DOM.escapeHTML(auth.token)}">`;
        } else if (auth.type === 'apikey') {
            authInputs.innerHTML = `
                <input type="text" data-field="keyName" class="workflow-auth-input" placeholder="Key name" value="${DOM.escapeHTML(auth.keyName)}">
                <input type="text" data-field="keyValue" class="workflow-auth-input" placeholder="Key value" value="${DOM.escapeHTML(auth.keyValue)}">
                <select data-field="keyAddTo" class="chain-select-mini">
                    <option value="header" ${auth.keyAddTo !== 'query' ? 'selected' : ''}>Header</option>
                    <option value="query" ${auth.keyAddTo === 'query' ? 'selected' : ''}>Query</option>
                </select>`;
        } else if (auth.type === 'basic') {
            authInputs.innerHTML = `
                <input type="text" data-field="user" class="workflow-auth-input" placeholder="Username" value="${DOM.escapeHTML(auth.user)}">
                <input type="password" data-field="pass" class="workflow-auth-input" placeholder="Password" value="${DOM.escapeHTML(auth.pass)}">`;
        } else {
            authInputs.innerHTML = `<span class="text-muted text-xs">Steps send no auth unless they override it.</span>`;
        }
    };

    const onWorkflowAuthInput = (e) => {
        const field = e.target.dataset.field;
        if (!field) return;
        mutateChain(c => { c.auth = { ...DEFAULT_WORKFLOW_AUTH, ...(c.auth || {}), [field]: e.target.value }; });
    };
    document.getElementById('workflow-auth-inputs')?.addEventListener('input', onWorkflowAuthInput);
    document.getElementById('workflow-auth-inputs')?.addEventListener('change', onWorkflowAuthInput);

    // Step list (left pane)
    const renderMasterList = () => {
        const chain = getActiveChain();
        const list = document.getElementById('chain-master-list');
        if (!chain || !list) return;

        const steps = chain.steps || [];
        if (!steps.some(s => s.id === selectedStepId)) {
            selectedStepId = steps[0]?.id || null;
        }

        if (steps.length === 0) {
            list.innerHTML = `
                <div class="chain-empty-state">
                    <p>This workflow has no steps yet.</p>
                    <button class="primary-btn mini-btn" id="master-add-step-btn">+ Add step</button>
                </div>`;
            return;
        }

        list.innerHTML = steps.map((step, idx) => {
            const res = lastWorkflowResults[step.id];
            const isRunning = runningStepId === step.id;
            const isDisabled = step.enabled === false;
            let statusClass = 'ready';
            let statusText = isDisabled ? 'Skipped' : 'Not run';
            if (isRunning) {
                statusClass = 'running';
                statusText = retryInfo && retryInfo.stepId === step.id ? `Retry ${retryInfo.attempt}/${retryInfo.max}…` : 'Running…';
            } else if (res) {
                statusClass = res.passed ? 'passed' : 'failed';
                statusText = res.passed ? `${res.status} · ${res.duration}ms` : `Failed · ${res.status || 'error'}`;
            }
            const id = DOM.escapeHTML(step.id);
            const name = stripStepNumber(step.name) || 'Untitled';

            return `
                <div class="chain-master-item ${step.id === selectedStepId ? 'is-selected' : ''} ${isRunning ? 'is-running' : ''} ${!isRunning && res ? (res.passed ? 'is-passed' : 'is-failed') : ''} ${isDisabled ? 'is-disabled' : ''}" data-step-id="${id}">
                    <span class="drag-handle" title="Drag to reorder" aria-hidden="true">${WorkflowIcons.grip}</span>
                    <input type="checkbox" class="step-checkbox master-step-checkbox" data-step-id="${id}" ${isDisabled ? '' : 'checked'} title="${isDisabled ? 'Enable step' : 'Skip this step when running'}">
                    <div class="step-item-meta">
                        <div class="step-item-top">
                            <span class="step-method-badge ${DOM.getMethodColor(step.method)}">${DOM.escapeHTML(step.method || 'GET')}</span>
                            <span class="step-item-name" title="${DOM.escapeHTML(name)}">${DOM.escapeHTML(name)}</span>
                        </div>
                        <div class="step-item-sub">
                            <span class="step-index-num">${idx + 1}</span>
                            <span class="step-item-status ${statusClass}">${statusText}</span>
                        </div>
                    </div>
                    <div class="step-item-actions">
                        <button class="step-icon-btn step-move-up" data-step-id="${id}" title="Move up" ${idx === 0 ? 'disabled' : ''}>${WorkflowIcons.chevronUp}</button>
                        <button class="step-icon-btn step-move-down" data-step-id="${id}" title="Move down" ${idx === steps.length - 1 ? 'disabled' : ''}>${WorkflowIcons.chevronDown}</button>
                        <button class="step-icon-btn danger master-delete-step-btn" data-step-id="${id}" title="Delete step">${WorkflowIcons.cross}</button>
                    </div>
                </div>`;
        }).join('');
    };

    const renderStepAuthFields = (step) => {
        if (step.authType === 'bearer') {
            return `<input type="text" data-step-field="authToken" class="rule-input-mini" placeholder="Token or {{token}}" value="${DOM.escapeHTML(step.authToken || '')}">`;
        }
        if (step.authType === 'apikey') {
            return `
                <input type="text" data-step-field="apiKeyName" class="rule-input-mini" placeholder="Key name" value="${DOM.escapeHTML(step.apiKeyName || '')}">
                <input type="text" data-step-field="apiKeyValue" class="rule-input-mini" placeholder="Key value" value="${DOM.escapeHTML(step.apiKeyValue || '')}">
                <select data-step-field="apiKeyAddTo" class="rule-select-mini">
                    <option value="header" ${step.apiKeyAddTo !== 'query' ? 'selected' : ''}>Header</option>
                    <option value="query" ${step.apiKeyAddTo === 'query' ? 'selected' : ''}>Query</option>
                </select>`;
        }
        if (step.authType === 'basic') {
            return `
                <input type="text" data-step-field="authUser" class="rule-input-mini" placeholder="Username" value="${DOM.escapeHTML(step.authUser || '')}">
                <input type="password" data-step-field="authPass" class="rule-input-mini" placeholder="Password" value="${DOM.escapeHTML(step.authPass || '')}">`;
        }
        return '';
    };

    const BODY_FORMAT_LABELS = { none: 'None', json: 'JSON', text: 'Text', xml: 'XML', urlencoded: 'URL encoded' };
    const isRawBodyFormat = (fmt) => ['json', 'text', 'xml', 'urlencoded'].includes(fmt);

    // Step inspector (right pane)
    const renderDetailPane = (stepId) => {
        const chain = getActiveChain();
        const detailPane = document.getElementById('chain-detail-pane');
        if (!chain || !detailPane) return;

        const step = (chain.steps || []).find(s => s.id === stepId);
        if (!step) {
            detailPane.innerHTML = `<div class="chain-empty-state"><p>Select a step to edit its request, extracts and assertions.</p></div>`;
            // On phones the list is hidden while the inspector shows; with no step to inspect,
            // go back to the list so "+ Add step" is reachable (new/empty workflow, last step deleted)
            setMobileWorkflowView('master');
            return;
        }

        const res = lastWorkflowResults[step.id];
        const stepIndex = chain.steps.findIndex(s => s.id === step.id) + 1;
        const extracts = step.extracts || [];
        const assertions = step.assertions || [];
        const isInheritingAuth = !step.authType || step.authType === 'inherit';
        const wfAuthType = chain.auth?.type || 'none';
        const bodyFormat = step.bodyFormat || 'none';
        const bodyFormats = { ...BODY_FORMAT_LABELS };
        if (bodyFormat === 'form-data') bodyFormats['form-data'] = 'Form data (imported)';
        if (bodyFormat === 'binary') bodyFormats['binary'] = 'Binary (imported)';
        const tab = (key, label, extra = '') => `
            <button class="step-inspector-tab ${activeInspectorTab === key ? 'active' : ''}" data-tab="${key}">${label}${extra}</button>`;
        const panelStyle = (key) => activeInspectorTab === key ? '' : 'style="display:none"';

        detailPane.innerHTML = `
            <div class="step-detail-header">
                <button type="button" class="outline-btn mini-btn mobile-back-to-steps-btn" id="mobile-back-to-steps-btn" title="Back to steps">${WorkflowIcons.back}<span>Steps</span></button>
                <span class="step-index-badge">Step ${stepIndex}</span>
                <input type="text" class="step-detail-name-input" id="step-name-input" value="${DOM.escapeHTML(stripStepNumber(step.name))}" placeholder="Step name" aria-label="Step name">
                <div class="step-detail-actions">
                    <button class="primary-btn mini-btn" id="detail-run-step-btn" title="Run only this step">${WorkflowIcons.play}<span class="btn-text-hide-mobile">Run step</span></button>
                    <button class="outline-btn mini-btn icon-only-btn" id="detail-run-from-btn" title="Run the workflow from this step to the end">${WorkflowIcons.playFrom}</button>
                    <button class="outline-btn mini-btn icon-only-btn" id="detail-load-step-btn" title="Open in the main request editor">${WorkflowIcons.load}</button>
                    <button class="outline-btn mini-btn icon-only-btn" id="detail-duplicate-step-btn" title="Duplicate step">${WorkflowIcons.copy}</button>
                    <button class="outline-btn mini-btn icon-only-btn danger-outline" id="detail-delete-step-btn" title="Delete step">${WorkflowIcons.trash}</button>
                </div>
            </div>

            <div class="step-detail-url-bar">
                <select class="step-detail-method-select ${DOM.getMethodColor(step.method)}" id="step-method-select" aria-label="HTTP method">
                    ${['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'].map(m => `<option value="${m}" ${step.method === m ? 'selected' : ''}>${m}</option>`).join('')}
                </select>
                <div class="step-detail-url-wrap">
                    <input type="text" class="step-detail-url-input" id="step-url-input" value="${DOM.escapeHTML(step.url || '')}" placeholder="https://api.example.com/items/{{id}}" aria-label="URL">
                    <button type="button" class="var-helper-btn var-helper-inline" id="step-url-var-btn" title="Insert variable">{x}</button>
                </div>
            </div>

            <div class="step-inspector-tabs" role="tablist">
                ${tab('request', 'Request')}
                ${tab('extracts', 'Extracts', extracts.length ? ` <span class="tab-badge-counter">${extracts.length}</span>` : '')}
                ${tab('assertions', 'Assertions', assertions.length ? ` <span class="tab-badge-counter">${assertions.length}</span>` : '')}
                ${tab('scripts', 'Scripts', ScriptRunner.hasCode(step.preScript) || ScriptRunner.hasCode(step.testScript) ? ' <span class="tab-dot"></span>' : '')}
                ${tab('response', 'Response', res ? ` <span class="tab-result-dot ${res.passed ? 'passed' : 'failed'}"></span>` : '')}
            </div>

            <div class="step-inspector-panel" id="panel-request" ${panelStyle('request')}>
                <div class="step-field">
                    <div class="step-field-head">
                        <span class="chain-label">Auth</span>
                        <label class="step-auth-override-toggle">
                            <input type="checkbox" id="step-auth-override-chk" ${isInheritingAuth ? '' : 'checked'}>
                            <span>Override</span>
                        </label>
                    </div>
                    ${isInheritingAuth ? `
                        <div class="step-auth-inherited-tag">${WorkflowIcons.shield}<span>Uses workflow default: <b>${wfAuthType === 'none' ? 'No auth' : DOM.escapeHTML(wfAuthType)}</b></span></div>
                    ` : `
                        <div class="step-auth-fields">
                            <select id="step-custom-authtype" class="rule-select-mini" aria-label="Auth type">
                                <option value="none" ${step.authType === 'none' ? 'selected' : ''}>No auth</option>
                                <option value="bearer" ${step.authType === 'bearer' ? 'selected' : ''}>Bearer token</option>
                                <option value="apikey" ${step.authType === 'apikey' ? 'selected' : ''}>API key</option>
                                <option value="basic" ${step.authType === 'basic' ? 'selected' : ''}>Basic auth</option>
                            </select>
                            ${renderStepAuthFields(step)}
                        </div>
                    `}
                </div>

                <div class="step-field">
                    <div class="step-field-head">
                        <span class="chain-label">Headers</span>
                        <button type="button" class="var-helper-btn" id="step-headers-var-btn" title="Insert variable">{x}</button>
                    </div>
                    <textarea id="step-headers-textarea" class="step-textarea" rows="3" spellcheck="false" placeholder="Content-Type: application/json&#10;X-Request-Id: {{requestId}}">${DOM.escapeHTML(stringifyHeaders(step.headers))}</textarea>
                </div>

                <div class="step-field">
                    <div class="step-field-head">
                        <span class="chain-label">Query params</span>
                    </div>
                    <textarea id="step-params-textarea" class="step-textarea" rows="2" spellcheck="false" placeholder="page=1&#10;userId={{userId}}">${DOM.escapeHTML(stringifyParams(step.params))}</textarea>
                </div>

                <div class="step-field">
                    <div class="step-field-head">
                        <span class="chain-label">Body</span>
                        <select id="step-bodyformat-select" class="rule-select-mini" aria-label="Body format">
                            ${Object.entries(bodyFormats).map(([v, l]) => `<option value="${v}" ${bodyFormat === v ? 'selected' : ''}>${l}</option>`).join('')}
                        </select>
                        <button type="button" class="var-helper-btn" id="step-body-var-btn" title="Insert variable" ${isRawBodyFormat(bodyFormat) ? '' : 'style="display:none"'}>{x}</button>
                    </div>
                    <textarea id="step-body-textarea" class="step-textarea step-body-textarea" rows="6" spellcheck="false" placeholder='{ "id": "{{userId}}" }' ${isRawBodyFormat(bodyFormat) ? '' : 'style="display:none"'}>${DOM.escapeHTML(step.body || '')}</textarea>
                    <p class="step-empty-hint" id="step-body-hint" ${isRawBodyFormat(bodyFormat) ? 'style="display:none"' : ''}>${bodyFormat === 'form-data' || bodyFormat === 'binary' ? 'This body was imported from the request editor and is sent as-is.' : 'No request body.'}</p>
                </div>

                <div class="step-field">
                    <div class="step-field-head"><span class="chain-label">Run options</span></div>
                    <div class="step-run-options">
                        <label><span>Wait before</span><input type="number" min="0" step="100" inputmode="numeric" data-step-num="delayMs" value="${Number(step.delayMs) || ''}" placeholder="0"><small>ms</small></label>
                        <label><span>Retries</span><input type="number" min="0" max="10" step="1" inputmode="numeric" data-step-num="retries" value="${Number(step.retries) || ''}" placeholder="0"></label>
                        <label><span>Retry wait</span><input type="number" min="0" step="100" inputmode="numeric" data-step-num="retryDelayMs" value="${step.retryDelayMs ?? ''}" placeholder="1000"><small>ms</small></label>
                    </div>
                    <p class="step-panel-hint">Retries run again when the request fails or a check doesn't pass.</p>
                </div>
            </div>

            <div class="step-inspector-panel" id="panel-scripts" ${panelStyle('scripts')}>
                <p class="step-panel-hint">JavaScript that runs in a sandbox (no network, no access to the app). Use <code>api.env</code> / <code>api.vars</code> to get or set variables, <code>api.request</code> to change this request, <code>api.test(name, fn)</code> with <code>api.expect(…)</code> to add checks.</p>
                <div class="step-field">
                    <div class="step-field-head"><span class="chain-label">Pre-request</span></div>
                    <textarea id="step-prescript" class="step-textarea script-textarea" rows="4" spellcheck="false" placeholder="api.vars.set('requestId', String(Date.now()));">${DOM.escapeHTML(step.preScript || '')}</textarea>
                </div>
                <div class="step-field">
                    <div class="step-field-head"><span class="chain-label">Tests</span></div>
                    <textarea id="step-testscript" class="step-textarea script-textarea" rows="5" spellcheck="false" placeholder="api.test('has id', () => {&#10;  api.expect(api.response.json().id).toBeDefined();&#10;});">${DOM.escapeHTML(step.testScript || '')}</textarea>
                </div>
            </div>

            <div class="step-inspector-panel" id="panel-extracts" ${panelStyle('extracts')}>
                <p class="step-panel-hint">Save values from this response as variables you can use in later steps as <code>{{name}}</code>.</p>
                <div class="rule-list">
                    ${extracts.length === 0 ? `<div class="rule-empty">No extracts yet.</div>` : extracts.map((ext, i) => `
                        <div class="rule-row">
                            <span class="rule-row-source">${DOM.escapeHTML(describeExtractSource(ext))}</span>
                            ${WorkflowIcons.arrowRight}
                            <code class="rule-row-var">{{${DOM.escapeHTML(ext.variableName)}}}</code>
                            ${ext.saveToEnv ? `<span class="rule-chip-env" title="Also saved to the active environment">ENV</span>` : ''}
                            <button class="chip-remove-btn delete-ext-chip" data-ext-idx="${i}" title="Remove">${WorkflowIcons.cross}</button>
                        </div>`).join('')}
                </div>
                <div class="rule-inline-adder">
                    <select id="new-ext-target" class="rule-select-mini" aria-label="Extract from">
                        <option value="body_json">Body (JSON path)</option>
                        <option value="header">Header</option>
                        <option value="status">Status code</option>
                    </select>
                    <input type="text" id="new-ext-path" class="rule-input-mini" placeholder="data.id or [0].token">
                    <input type="text" id="new-ext-var" class="rule-input-mini" placeholder="Variable name">
                    <label class="rule-checkbox-label" title="Also save to the active environment">
                        <input type="checkbox" id="new-ext-env"><span>Env</span>
                    </label>
                    <button type="button" class="primary-btn mini-btn" id="new-ext-btn">${WorkflowIcons.plus} Add</button>
                </div>
            </div>

            <div class="step-inspector-panel" id="panel-assertions" ${panelStyle('assertions')}>
                <p class="step-panel-hint">The workflow stops at this step if any check fails. With no checks, any 2xx/3xx status passes.</p>
                <div class="rule-list">
                    ${assertions.length === 0 ? `<div class="rule-empty">No assertions yet.</div>` : assertions.map((a, i) => {
                        const aRes = res?.assertions?.[i];
                        return `
                        <div class="rule-row ${aRes ? (aRes.passed ? 'passed' : 'failed') : ''}" ${aRes ? `title="${DOM.escapeHTML(aRes.message)}"` : ''}>
                            ${aRes ? (aRes.passed ? WorkflowIcons.check : WorkflowIcons.cross) : ''}
                            <span class="rule-row-source">${DOM.escapeHTML(describeAssertion(a))}</span>
                            ${aRes && !aRes.passed ? `<span class="rule-row-msg">${DOM.escapeHTML(aRes.message)}</span>` : ''}
                            <button class="chip-remove-btn delete-ass-chip" data-ass-idx="${i}" title="Remove">${WorkflowIcons.cross}</button>
                        </div>`;
                    }).join('')}
                </div>
                <div class="rule-inline-adder">
                    <select id="new-ass-type" class="rule-select-mini" aria-label="Assertion type">
                        <option value="status_equals">Status equals</option>
                        <option value="response_time_lt">Time under (ms)</option>
                        <option value="body_contains">Body contains</option>
                        <option value="json_path_exists">JSON path exists</option>
                        <option value="json_path_equals">JSON path equals</option>
                    </select>
                    <input type="text" id="new-ass-path" class="rule-input-mini" placeholder="JSON path, e.g. data[0].id" style="display:none">
                    <input type="text" id="new-ass-val" class="rule-input-mini" placeholder="Expected, e.g. 200">
                    <button type="button" class="primary-btn mini-btn" id="new-ass-btn">${WorkflowIcons.plus} Add</button>
                </div>
            </div>

            <div class="step-inspector-panel" id="panel-response" ${panelStyle('response')}>
                ${res ? `
                    <div class="step-response-summary">
                        <span class="badge ${res.status >= 200 && res.status < 400 ? 'status-green' : 'status-red'}">${res.status || 0} ${DOM.escapeHTML(res.statusText || '')}</span>
                        <span class="badge badge-default">${res.duration}ms</span>
                        <span class="badge ${res.passed ? 'status-green' : 'status-red'}">${res.passed ? 'Passed' : 'Failed'}</span>
                    </div>
                    ${res.error ? `<div class="step-response-error">${DOM.escapeHTML(res.error)}</div>` : ''}
                    ${res.attempts > 1 ? `<p class="step-panel-hint">Took ${res.attempts} attempts.</p>` : ''}
                    ${renderScriptResults((res.assertions || []).filter(a => a.type === 'script').map(a => ({ name: a.message, passed: a.passed })), res.logs)}
                    <pre class="step-response-pre">${DOM.escapeHTML(res.data == null || res.data === '' ? 'No content' : (typeof res.data === 'object' ? JSON.stringify(res.data, null, 2) : String(res.data)))}</pre>
                ` : `
                    <div class="chain-empty-state">
                        <p>This step hasn't run yet.</p>
                        <button class="primary-btn mini-btn" id="response-run-now-btn">Run step</button>
                    </div>
                `}
            </div>
        `;

        bindDetailPaneEvents(step);
    };

    const bindDetailPaneEvents = (step) => {
        const detailPane = document.getElementById('chain-detail-pane');
        if (!detailPane) return;
        const $ = (id) => document.getElementById(id);
        // Apply a change to the rendered copy and to storage
        const update = (fn) => { fn(step); mutateStep(step.id, fn); };

        $('step-name-input')?.addEventListener('input', (e) => {
            const name = e.target.value.trim() || 'Untitled';
            update(s => { s.name = name; });
            const el = document.querySelector(`.chain-master-item[data-step-id="${CSS.escape(step.id)}"] .step-item-name`);
            if (el) { el.textContent = name; el.title = name; }
        });

        $('step-method-select')?.addEventListener('change', (e) => {
            const method = e.target.value;
            update(s => { s.method = method; });
            e.target.className = `step-detail-method-select ${DOM.getMethodColor(method)}`;
            renderMasterList();
        });

        const urlInput = $('step-url-input');
        urlInput?.addEventListener('input', (e) => {
            const url = e.target.value;
            update(s => { s.url = url; });
        });
        $('step-url-var-btn')?.addEventListener('click', (e) => showVariableAutocomplete(urlInput, e.currentTarget));

        detailPane.querySelectorAll('.step-inspector-tab').forEach(tabBtn => {
            tabBtn.addEventListener('click', () => {
                activeInspectorTab = tabBtn.dataset.tab;
                detailPane.querySelectorAll('.step-inspector-tab').forEach(b => b.classList.toggle('active', b === tabBtn));
                detailPane.querySelectorAll('.step-inspector-panel').forEach(p => {
                    p.style.display = p.id === `panel-${activeInspectorTab}` ? '' : 'none';
                });
            });
        });

        // Auth
        $('step-auth-override-chk')?.addEventListener('change', (e) => {
            const checked = e.target.checked;
            update(s => { s.authType = checked ? (s.authType && s.authType !== 'inherit' ? s.authType : 'bearer') : 'inherit'; });
            renderDetailPane(step.id);
        });
        $('step-custom-authtype')?.addEventListener('change', (e) => {
            const type = e.target.value;
            update(s => { s.authType = type; });
            renderDetailPane(step.id);
        });
        detailPane.querySelectorAll('[data-step-field]').forEach(inp => {
            const handler = () => {
                const field = inp.dataset.stepField;
                const value = inp.value;
                update(s => { s[field] = value; });
            };
            inp.addEventListener('input', handler);
            inp.addEventListener('change', handler);
        });

        // Headers
        const headersTextarea = $('step-headers-textarea');
        headersTextarea?.addEventListener('input', () => {
            const headers = parseHeadersText(headersTextarea.value);
            update(s => { s.headers = headers; });
        });
        $('step-headers-var-btn')?.addEventListener('click', (e) => showVariableAutocomplete(headersTextarea, e.currentTarget));

        // Query params
        $('step-params-textarea')?.addEventListener('input', (e) => {
            const params = parseParamsText(e.target.value);
            update(s => { s.params = params; });
        });

        // Run options
        detailPane.querySelectorAll('[data-step-num]').forEach(inp => inp.addEventListener('input', () => {
            const field = inp.dataset.stepNum;
            const value = inp.value === '' ? null : Math.max(0, Number(inp.value) || 0);
            update(s => { if (value === null) delete s[field]; else s[field] = value; });
        }));

        // Scripts
        [['step-prescript', 'preScript'], ['step-testscript', 'testScript']].forEach(([id, field]) => {
            $(id)?.addEventListener('input', (e) => {
                const code = e.target.value;
                update(s => { s[field] = code; });
                const tabBtn = detailPane.querySelector('.step-inspector-tab[data-tab="scripts"]');
                const has = ScriptRunner.hasCode(step.preScript) || ScriptRunner.hasCode(step.testScript);
                if (tabBtn && has !== !!tabBtn.querySelector('.tab-dot')) tabBtn.innerHTML = `Scripts${has ? ' <span class="tab-dot"></span>' : ''}`;
            });
        });

        $('detail-run-from-btn')?.addEventListener('click', () => runWorkflow({ startStepId: step.id }));

        // Body
        const bodyTextarea = $('step-body-textarea');
        bodyTextarea?.addEventListener('input', () => {
            const body = bodyTextarea.value;
            update(s => { s.body = body; });
        });
        $('step-body-var-btn')?.addEventListener('click', (e) => showVariableAutocomplete(bodyTextarea, e.currentTarget));
        $('step-bodyformat-select')?.addEventListener('change', (e) => {
            const fmt = e.target.value;
            update(s => { s.bodyFormat = fmt; });
            const raw = isRawBodyFormat(fmt);
            bodyTextarea.style.display = raw ? '' : 'none';
            $('step-body-var-btn').style.display = raw ? '' : 'none';
            $('step-body-hint').style.display = raw ? 'none' : '';
        });

        // Extracts
        detailPane.querySelectorAll('.delete-ext-chip').forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = parseInt(btn.dataset.extIdx, 10);
                update(s => { s.extracts.splice(idx, 1); });
                renderDetailPane(step.id);
            });
        });
        const newExtTarget = $('new-ext-target');
        const newExtPath = $('new-ext-path');
        newExtTarget?.addEventListener('change', () => {
            newExtPath.style.display = newExtTarget.value === 'status' ? 'none' : '';
            newExtPath.placeholder = newExtTarget.value === 'header' ? 'Header name, e.g. X-Request-Id' : 'data.id or [0].token';
        });
        const addExtract = () => {
            const target = newExtTarget.value;
            const path = newExtPath.value.trim();
            const varName = $('new-ext-var').value.trim().replace(/^\{\{|\}\}$/g, '');
            const saveToEnv = $('new-ext-env').checked;
            if (target !== 'status' && !path) return Toast.show(target === 'header' ? 'Enter a header name' : 'Enter a JSON path', 'error');
            if (!varName) return Toast.show('Enter a variable name', 'error');
            update(s => {
                s.extracts = s.extracts || [];
                s.extracts.push({ id: 'ext_' + Date.now(), target, sourcePath: target === 'status' ? '' : path, variableName: varName, saveToEnv });
            });
            renderDetailPane(step.id);
            Toast.show(`Added extract {{${varName}}}`);
        };
        $('new-ext-btn')?.addEventListener('click', addExtract);
        [newExtPath, $('new-ext-var')].forEach(el => el?.addEventListener('keydown', (e) => { if (e.key === 'Enter') addExtract(); }));

        // Assertions
        detailPane.querySelectorAll('.delete-ass-chip').forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = parseInt(btn.dataset.assIdx, 10);
                update(s => { s.assertions.splice(idx, 1); });
                renderDetailPane(step.id);
            });
        });
        const newAssType = $('new-ass-type');
        const newAssPath = $('new-ass-path');
        const newAssVal = $('new-ass-val');
        newAssType?.addEventListener('change', () => {
            const t = newAssType.value;
            newAssPath.style.display = t.startsWith('json_path') ? '' : 'none';
            newAssVal.style.display = t === 'json_path_exists' ? 'none' : '';
            newAssVal.placeholder = t === 'response_time_lt' ? 'Max ms, e.g. 1000' : (t === 'body_contains' ? 'Text to find' : 'Expected, e.g. 200');
        });
        const addAssertion = () => {
            const type = newAssType.value;
            const path = newAssPath.value.trim();
            const val = newAssVal.value.trim();
            if (type.startsWith('json_path') && !path) return Toast.show('Enter a JSON path', 'error');
            if (type !== 'json_path_exists' && !val) return Toast.show('Enter an expected value', 'error');
            update(s => {
                s.assertions = s.assertions || [];
                s.assertions.push({ id: 'ass_' + Date.now(), type, path, value: type === 'json_path_exists' ? path : val });
            });
            renderDetailPane(step.id);
            Toast.show('Added assertion');
        };
        $('new-ass-btn')?.addEventListener('click', addAssertion);
        [newAssPath, newAssVal].forEach(el => el?.addEventListener('keydown', (e) => { if (e.key === 'Enter') addAssertion(); }));

        // Run this step only
        const runSingleStep = async () => {
            if (isWorkflowRunning) return;
            const chain = getActiveChain();
            const freshStep = chain?.steps?.find(s => s.id === step.id);
            if (!freshStep) return;

            isWorkflowRunning = true;
            runningStepId = freshStep.id;
            const runBtn = $('detail-run-step-btn');
            if (runBtn) runBtn.disabled = true;
            renderMasterList();
            updateRibbonUI('Running…', '');

            try {
                const res = await ChainService.executeStep(freshStep, activeRuntimeContext, chain.auth);
                lastWorkflowResults[freshStep.id] = res;
                Object.assign(activeRuntimeContext, res.extracted || {});
                updateRibbonUI(res.passed ? 'Step passed' : 'Step failed', `${res.duration}ms`);
                Toast.show(res.passed ? `Step passed (${res.status} in ${res.duration}ms)` : `Step failed: ${res.error || 'assertion failed'}`, res.passed ? 'success' : 'error');
            } catch (err) {
                updateRibbonUI('Step failed', '');
                Toast.show(`Execution error: ${err.message}`, 'error');
            } finally {
                isWorkflowRunning = false;
                runningStepId = null;
                activeInspectorTab = 'response';
                renderMasterList();
                if (selectedStepId === freshStep.id) renderDetailPane(freshStep.id);
            }
        };
        $('detail-run-step-btn')?.addEventListener('click', runSingleStep);
        $('response-run-now-btn')?.addEventListener('click', runSingleStep);

        $('mobile-back-to-steps-btn')?.addEventListener('click', () => setMobileWorkflowView('master'));

        // Open step in the main request editor
        $('detail-load-step-btn')?.addEventListener('click', () => {
            const chain = getActiveChain();
            const s = chain?.steps?.find(x => x.id === step.id);
            if (!s) return;
            const data = {
                ...ChainService.resolveAuth(s, chain.auth),
                url: s.url || '',
                method: s.method || 'GET',
                params: s.params || {},
                headers: s.headers || {},
                bodyFormat: s.bodyFormat || 'none',
                body: s.body || '',
                rawFormData: s.rawFormData,
                binaryFile: s.binaryFile
            };
            if (data.bodyFormat === 'urlencoded') {
                // The editor uses key/value rows for urlencoded bodies
                data.rawUrlencoded = [...new URLSearchParams((s.body || '').split('\n').map(l => l.trim()).filter(Boolean).join('&'))]
                    .map(([key, value]) => ({ key, value, enabled: true }));
                data.body = '';
            }
            data.preScript = s.preScript || '';
            data.testScript = s.testScript || '';
            openRequest(data);
            document.getElementById('chains-modal')?.classList.add('hidden');
            Toast.show(`Opened "${stripStepNumber(s.name)}" in the editor`);
        });

        $('detail-delete-step-btn')?.addEventListener('click', () => deleteStep(step.id));
        $('detail-duplicate-step-btn')?.addEventListener('click', () => duplicateStep(step.id));
    };

    const deleteStep = async (stepId) => {
        const chain = getActiveChain();
        const idx = (chain?.steps || []).findIndex(s => s.id === stepId);
        if (idx === -1) return;
        if (!await Dialog.confirm(`Delete step "${stripStepNumber(chain.steps[idx].name)}"?`)) return;
        const updated = mutateChain(c => { c.steps = c.steps.filter(s => s.id !== stepId); });
        delete lastWorkflowResults[stepId];
        if (selectedStepId === stepId) {
            selectedStepId = updated.steps[Math.min(idx, updated.steps.length - 1)]?.id || null;
        }
        renderMasterList();
        renderDetailPane(selectedStepId);
        updateRibbonUI();
        Toast.show('Step deleted');
    };

    const renderActiveWorkflow = () => {
        const chain = getActiveChain();
        if (!chain) return;
        activeChainId = chain.id;
        if (!selectedStepId || !(chain.steps || []).some(s => s.id === selectedStepId)) {
            selectedStepId = chain.steps?.[0]?.id || null;
        }
        renderWorkflowMetaAndAuth();
        renderMasterList();
        renderDetailPane(selectedStepId);
        updateRibbonUI();
    };

    // Switching / deleting workflows mid-run would mix results from two workflows
    const blockedByRun = () => {
        if (isWorkflowRunning) Toast.show('Wait for the run to finish (or stop it) first', 'error');
        return isWorkflowRunning;
    };

    const resetRunState = () => {
        lastRunReport = null;
        lastWorkflowResults = {};
        activeRuntimeContext = {};
        ribbonState = { status: 'Ready', duration: '' };
    };

    // Step list interactions (delegated)
    const masterList = document.getElementById('chain-master-list');
    Sortable.attach(masterList, {
        itemSelector: '.chain-master-item',
        handleSelector: '.drag-handle',
        onReorder: (from, to) => {
            if (isWorkflowRunning) {
                renderMasterList();
                return Toast.show('Wait for the run to finish before reordering', 'error');
            }
            mutateChain(c => { c.steps = Sortable.move(c.steps, from, to); });
            renderMasterList();
            if (selectedStepId) renderDetailPane(selectedStepId);
        }
    });

    // Self-contained HTML report of the last run (opens in any browser, prints well)
    const buildRunReport = ({ chain, overall, startStepId, environment }) => {
        const esc = (v) => DOM.escapeHTML(v == null ? '' : String(v));
        const when = new Date(overall.startedAt || Date.now());
        const passedCount = overall.results.filter(r => r.result.passed).length;
        const stepsById = Object.fromEntries((chain.steps || []).map((st, i) => [st.id, { ...st, index: i + 1 }]));
        const body = (data) => {
            const text = data == null || data === '' ? '' : (typeof data === 'object' ? JSON.stringify(data, null, 2) : String(data));
            return text.length > 20000 ? `${text.slice(0, 20000)}\n… (${text.length - 20000} more characters)` : text;
        };
        const status = overall.cancelled ? 'Stopped' : (overall.passed ? 'Passed' : 'Failed');
        const rows = overall.results.map(({ stepId, stepName, result: r }) => {
            const st = stepsById[stepId] || {};
            return `
            <section class="step ${r.passed ? 'ok' : 'bad'}">
                <h2><span class="mark">${r.passed ? '✓' : '✗'}</span> ${esc(st.index ? `${st.index}. ` : '')}${esc(String(stepName || '').replace(/^\d+\.\s*/, ''))}</h2>
                <p class="meta"><b>${esc(st.method || 'GET')}</b> <code>${esc(st.url)}</code></p>
                <p class="meta">Status <b>${esc(r.status || 0)} ${esc(r.statusText)}</b> · ${esc(r.duration)}ms${r.attempts > 1 ? ` · ${r.attempts} attempts` : ''}</p>
                ${r.error ? `<p class="err">${esc(r.error)}</p>` : ''}
                ${(r.assertions || []).length ? `<ul>${r.assertions.map(a => `<li class="${a.passed ? 'ok' : 'bad'}">${a.passed ? '✓' : '✗'} ${esc(a.message)}</li>`).join('')}</ul>` : ''}
                ${Object.keys(r.extracted || {}).length ? `<p class="meta">Variables: ${Object.entries(r.extracted).map(([k, v]) => `<code>${esc(k)}=${esc(String(v).slice(0, 80))}</code>`).join(' ')}</p>` : ''}
                ${(r.logs || []).length ? `<details><summary>Console (${r.logs.length})</summary><pre>${esc(r.logs.map(l => l.text).join('\n'))}</pre></details>` : ''}
                <details><summary>Response body</summary><pre>${esc(body(r.data)) || '(empty)'}</pre></details>
            </section>`;
        }).join('');
        const json = JSON.stringify({ workflow: chain.name, environment, startedAt: when.toISOString(), status, totalDuration: overall.totalDuration, startStep: startStepId || null, results: overall.results.map(({ stepId, stepName, result }) => ({ stepId, stepName, ...result })) });
        return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(chain.name)}: ${status}</title>
<style>
body{font:14px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;max-width:900px;margin:0 auto;padding:24px;color:#1d1f27;background:#fff}
h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:0 0 6px}.sub{color:#666;margin:0 0 18px}
.summary{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:20px}.pill{padding:4px 10px;border-radius:999px;background:#f1f2f6;font-weight:600}
.pill.ok{background:#e3f6e8;color:#13702f}.pill.bad{background:#fde8e8;color:#a61b1b}
.step{border:1px solid #e2e4ea;border-left:4px solid #2fa84f;border-radius:8px;padding:12px 14px;margin-bottom:12px}
.step.bad{border-left-color:#d93636}.mark{color:#2fa84f}.step.bad .mark{color:#d93636}
.meta{margin:2px 0;color:#444}code{font:12px ui-monospace,Menlo,monospace;background:#f4f5f8;padding:1px 4px;border-radius:3px;word-break:break-all}
ul{margin:6px 0;padding-left:18px}li.ok{color:#13702f}li.bad{color:#a61b1b}.err{color:#a61b1b;font-weight:600}
pre{white-space:pre-wrap;word-break:break-word;background:#f7f8fa;border:1px solid #eceef2;border-radius:6px;padding:10px;font:12px/1.45 ui-monospace,Menlo,monospace;max-height:400px;overflow:auto}
summary{cursor:pointer;color:#555;margin-top:6px}@media print{details{display:none}}
</style></head><body>
<h1>${esc(chain.name)}</h1>
<p class="sub">Run ${esc(when.toLocaleString())} · environment <b>${esc(environment)}</b>${startStepId ? ' · started from a later step' : ''}</p>
<div class="summary"><span class="pill ${overall.passed ? 'ok' : 'bad'}">${status}</span><span class="pill">${passedCount}/${overall.stepCount} steps passed</span><span class="pill">${esc(overall.totalDuration)}ms</span></div>
${rows || '<p>No steps ran.</p>'}
<script type="application/json" id="report-data">${json.replace(/</g, '\\u003c')}</script>
</body></html>`;
    };

    document.getElementById('chain-report-btn')?.addEventListener('click', () => {
        if (!lastRunReport) return;
        const slug = lastRunReport.chain.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'workflow';
        const stamp = new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-');
        const blob = new Blob([buildRunReport(lastRunReport)], { type: 'text/html' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `report-${slug}-${stamp}.html`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    masterList?.addEventListener('click', (e) => {
        if (e.target.closest('#master-add-step-btn')) {
            document.getElementById('add-chain-step-btn')?.click();
            return;
        }

        const moveBtn = e.target.closest('.step-move-up, .step-move-down');
        if (moveBtn) {
            const dir = moveBtn.classList.contains('step-move-up') ? -1 : 1;
            mutateChain(c => {
                const idx = c.steps.findIndex(s => s.id === moveBtn.dataset.stepId);
                const to = idx + dir;
                if (idx !== -1 && to >= 0 && to < c.steps.length) {
                    [c.steps[idx], c.steps[to]] = [c.steps[to], c.steps[idx]];
                }
            });
            renderMasterList();
            if (selectedStepId) renderDetailPane(selectedStepId); // step number in header changes
            return;
        }

        const delBtn = e.target.closest('.master-delete-step-btn');
        if (delBtn) {
            deleteStep(delBtn.dataset.stepId);
            return;
        }

        const item = e.target.closest('.chain-master-item');
        if (item && !e.target.closest('input')) {
            const stepId = item.dataset.stepId;
            if (stepId !== selectedStepId) {
                selectedStepId = stepId;
                masterList.querySelectorAll('.chain-master-item').forEach(el => el.classList.toggle('is-selected', el === item));
                renderDetailPane(stepId);
            }
            setMobileWorkflowView('detail');
        }
    });

    masterList?.addEventListener('change', (e) => {
        const chk = e.target.closest('.master-step-checkbox');
        if (!chk) return;
        mutateStep(chk.dataset.stepId, s => { s.enabled = chk.checked; });
        renderMasterList();
    });

    // Workflow-level controls
    document.getElementById('chain-select')?.addEventListener('change', (e) => {
        if (blockedByRun()) { e.target.value = activeChainId; return; }
        activeChainId = e.target.value;
        selectedStepId = null;
        resetRunState();
        renderActiveWorkflow();
        setMobileWorkflowView('master');
    });

    document.getElementById('workflow-auth-type')?.addEventListener('change', (e) => {
        const type = e.target.value;
        mutateChain(c => { c.auth = { ...DEFAULT_WORKFLOW_AUTH, ...(c.auth || {}), type }; });
        renderWorkflowMetaAndAuth();
        if (selectedStepId) renderDetailPane(selectedStepId);
    });

    document.getElementById('new-chain-btn')?.addEventListener('click', async () => {
        if (blockedByRun()) return;
        const name = await Dialog.prompt('New workflow', '', 'Workflow name');
        if (!name) return;
        const now = Date.now();
        const newChain = {
            id: 'chain_' + now,
            name,
            description: 'Custom chained sequence of API requests',
            auth: { ...DEFAULT_WORKFLOW_AUTH },
            steps: []
        };
        StorageService.saveChain(newChain);
        activeChainId = newChain.id;
        selectedStepId = null;
        resetRunState();
        renderActiveWorkflow();
        setMobileWorkflowView('master');
        Toast.show('Workflow created');
    });

    document.getElementById('toggle-workflow-settings-btn')?.addEventListener('click', (e) => {
        const drawer = document.getElementById('workflow-settings-drawer');
        drawer.classList.toggle('hidden');
        e.currentTarget.classList.toggle('active', !drawer.classList.contains('hidden'));
    });

    document.getElementById('duplicate-chain-btn')?.addEventListener('click', () => {
        if (blockedByRun()) return;
        const chain = getActiveChain();
        if (!chain) return;
        const dupChain = JSON.parse(JSON.stringify(chain));
        dupChain.id = 'chain_' + Date.now();
        dupChain.name = `${chain.name} (Copy)`;
        StorageService.saveChain(dupChain);
        activeChainId = dupChain.id;
        selectedStepId = dupChain.steps?.[0]?.id || null;
        resetRunState();
        renderActiveWorkflow();
        Toast.show('Workflow duplicated');
    });

    document.getElementById('export-chain-btn')?.addEventListener('click', () => {
        const chain = getActiveChain();
        if (!chain) return;
        const slug = chain.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'workflow';
        Exporter.download(JSON.stringify(BackupService.createWorkflowExport(chain), null, 2), 'json', `workflow-${slug}.json`);
    });

    document.getElementById('import-chain-file-btn')?.addEventListener('click', () => {
        if (blockedByRun()) return;
        Exporter.importJSON((data) => {
            if (data?.type === 'backup') return Toast.show('That is a full backup. Use Backup in the header to restore it.', 'error');
            let result;
            try {
                result = BackupService.restore(data);
            } catch (err) {
                return Toast.show(err.message, 'error');
            }
            activeChainId = result.workflow.id;
            selectedStepId = null;
            resetRunState();
            renderActiveWorkflow();
            setMobileWorkflowView('master');
            Toast.show(`Imported "${result.workflow.name}"`);
        });
    });

    document.getElementById('rename-chain-btn')?.addEventListener('click', async () => {
        const chain = getActiveChain();
        if (!chain) return;
        const newName = await Dialog.prompt('Rename workflow', chain.name, 'Workflow name');
        if (!newName) return;
        mutateChain(c => { c.name = newName; });
        renderWorkflowMetaAndAuth();
        Toast.show('Workflow renamed');
    });

    document.getElementById('delete-chain-btn')?.addEventListener('click', async () => {
        if (blockedByRun()) return;
        if (StorageService.getChains().length <= 1) {
            return Toast.show('Cannot delete the only workflow', 'error');
        }
        if (!await Dialog.confirm(`Delete workflow "${getActiveChain()?.name}"?`)) return;
        StorageService.deleteChain(activeChainId);
        activeChainId = StorageService.getChains()[0]?.id;
        selectedStepId = null;
        resetRunState();
        renderActiveWorkflow();
        Toast.show('Workflow deleted');
    });

    document.getElementById('reset-sample-chain-btn')?.addEventListener('click', async () => {
        if (blockedByRun()) return;
        if (!await Dialog.confirm('Reset the sample JSONPlaceholder workflow to its defaults?')) return;
        StorageService.restoreDefaultWorkflow();
        activeChainId = 'chain_json_placeholder';
        selectedStepId = 'step_fetch_user';
        resetRunState();
        renderActiveWorkflow();
        Toast.show('Sample workflow restored');
    });

    // Run all enabled steps in order. While running, the button becomes Stop.
    let stopRequested = false;
    document.getElementById('run-all-chain-btn')?.addEventListener('click', () => {
        const runBtn = document.getElementById('run-all-chain-btn');
        if (isWorkflowRunning) {
            if (runBtn.dataset.mode === 'stop') { // a single-step run can't be stopped
                stopRequested = true;
                runBtn.disabled = true;
                runBtn.innerHTML = `${WorkflowIcons.spinner}<span>Stopping</span>`;
            }
            return;
        }
        runWorkflow();
    });

    // Runs the active workflow; with startStepId, starts there and reuses variables from earlier runs
    const runWorkflow = async ({ startStepId = null } = {}) => {
        if (blockedByRun()) return;
        const runBtn = document.getElementById('run-all-chain-btn');
        const chain = getActiveChain();
        const enabledSteps = (chain?.steps || []).filter(s => s.enabled !== false);
        if (startStepId && !enabledSteps.some(s => s.id === startStepId)) {
            return Toast.show('This step is disabled. Enable it to run from here.', 'error');
        }
        const fromIndex = startStepId ? enabledSteps.findIndex(s => s.id === startStepId) : 0;
        const enabledCount = enabledSteps.length - fromIndex;
        if (!enabledCount) {
            return Toast.show('No enabled steps to run', 'error');
        }
        // Variables the skipped steps produced last time (or the current runtime values)
        const initialContext = startStepId ? { ...activeRuntimeContext } : {};

        isWorkflowRunning = true;
        stopRequested = false;
        const runBtnHTML = runBtn.innerHTML;
        runBtn.dataset.mode = 'stop';
        runBtn.classList.add('is-stop');
        runBtn.title = 'Stop after the current request';
        runBtn.innerHTML = `${WorkflowIcons.stop}<span>Stop</span>`;

        if (startStepId) {
            // Keep earlier steps' results; clear this step and everything after it
            enabledSteps.slice(fromIndex).forEach(s => { delete lastWorkflowResults[s.id]; });
            lastRunReport = null;
            updateRibbonUI();
        } else {
            resetRunState();
        }
        Object.assign(activeRuntimeContext, initialContext);
        updateRibbonUI(`Running 1/${enabledCount}`, '');

        let overallResult;
        try {
            overallResult = await ChainService.runChain(chain, (progress) => {
                if (progress.status === 'running') {
                    runningStepId = progress.stepId;
                    retryInfo = null;
                    updateRibbonUI(`Running ${progress.stepIndex + 1}/${enabledCount}`, '');
                } else if (progress.status === 'retrying') {
                    retryInfo = { stepId: progress.stepId, attempt: progress.attempt, max: progress.maxRetries };
                } else {
                    retryInfo = null;
                    runningStepId = null;
                    lastWorkflowResults[progress.stepId] = progress.result;
                    Object.assign(activeRuntimeContext, progress.runtimeContext || {});
                    updateRibbonUI();
                    if (selectedStepId === progress.stepId) renderDetailPane(progress.stepId);
                }
                renderMasterList();
            }, () => stopRequested, { startStepId, initialContext });
        } finally {
            isWorkflowRunning = false;
            runningStepId = null;
            retryInfo = null;
            delete runBtn.dataset.mode;
            runBtn.classList.remove('is-stop');
            runBtn.title = 'Run all enabled steps in order';
            runBtn.innerHTML = runBtnHTML;
            runBtn.disabled = false;
        }

        const { passed, cancelled, totalDuration, results } = overallResult;
        lastRunReport = { chain: getActiveChain(), overall: overallResult, startStepId, environment: StorageService.getActiveProfileName() };
        updateRibbonUI(cancelled ? 'Stopped' : (passed ? 'Passed' : 'Failed'), `${totalDuration}ms`);

        const failed = results.find(r => !r.result.passed);
        if (failed) {
            selectedStepId = failed.stepId;
            activeInspectorTab = 'response';
            renderDetailPane(selectedStepId);
        }
        renderMasterList();

        if (cancelled) Toast.show(`Stopped after ${results.length} of ${enabledCount} steps`, 'error');
        else Toast.show(passed ? `All steps passed in ${totalDuration}ms` : 'Workflow stopped: a step failed', passed ? 'success' : 'error');
    };

    const appendStep = (step) => {
        mutateChain(c => { c.steps.push(step); });
        selectedStepId = step.id;
        activeInspectorTab = 'request';
        renderMasterList();
        renderDetailPane(step.id);
        updateRibbonUI();
        setMobileWorkflowView('detail');
    };

    // Insert a copy right after the original and open it
    const duplicateStep = (stepId) => {
        if (blockedByRun()) return;
        const stamp = Date.now();
        let newId = null;
        mutateChain(chain => {
            const index = chain.steps.findIndex(s => s.id === stepId);
            if (index === -1) return;
            const copy = JSON.parse(JSON.stringify(chain.steps[index]));
            newId = copy.id = `step_${stamp}`;
            copy.name = `${stripStepNumber(copy.name) || 'Step'} (copy)`;
            (copy.extracts || []).forEach((x, i) => { x.id = `ext_${stamp}_${i}`; });
            (copy.assertions || []).forEach((a, i) => { a.id = `ass_${stamp}_${i}`; });
            chain.steps.splice(index + 1, 0, copy);
        });
        if (!newId) return;
        selectedStepId = newId;
        renderMasterList();
        renderDetailPane(newId);
        Toast.show('Step duplicated');
    };

    document.getElementById('add-chain-step-btn')?.addEventListener('click', () => {
        const stepNum = (getActiveChain()?.steps || []).length + 1;
        appendStep({
            id: 'step_' + Date.now(),
            name: `Step ${stepNum}`,
            enabled: true,
            method: 'GET',
            url: '',
            headers: {},
            authType: 'inherit',
            bodyFormat: 'none',
            body: '',
            params: {},
            extracts: [],
            assertions: [{ id: 'ass_' + Date.now(), type: 'status_equals', value: '200' }]
        });
        document.getElementById('step-url-input')?.focus();
    });

    document.getElementById('import-current-as-step-btn')?.addEventListener('click', () => {
        const req = scrapeCurrentState();
        if (!req.url) return Toast.show('The request editor has no URL to import', 'error');
        let stepName = `${req.method} `;
        try {
            stepName += new URL(StorageService.applyEnv(req.url)).pathname;
        } catch (e) {
            stepName += req.url.slice(0, 30);
        }

        let bodyFormat = req.bodyFormat || 'none';
        let body = req.body || '';
        if (bodyFormat === 'urlencoded') {
            // Steps store urlencoded bodies as a raw string
            const sp = new URLSearchParams();
            (req.rawUrlencoded || []).filter(p => p.enabled !== false && p.key).forEach(p => sp.append(p.key, p.value || ''));
            body = sp.toString();
        }

        // Steps have no params editor, so fold query params into the URL ({{vars}} kept readable)
        const enc = (v) => encodeURIComponent(v).replace(/%7B%7B(.*?)%7D%7D/g, '{{$1}}');
        const query = Object.entries(req.params || {}).map(([k, v]) => `${enc(k)}=${enc(v)}`).join('&');
        const url = query ? req.url + (req.url.includes('?') ? '&' : '?') + query : req.url;

        appendStep({
            id: 'step_' + Date.now(),
            name: stepName,
            enabled: true,
            method: req.method || 'GET',
            url,
            headers: req.headers || {},
            // Keep the editor's auth if it had one; otherwise inherit the workflow default
            authType: req.authType && req.authType !== 'none' ? req.authType : 'inherit',
            authToken: req.authToken || '',
            authPrefix: req.authPrefix || 'Bearer',
            authUser: req.authUser || '',
            authPass: req.authPass || '',
            apiKeyName: req.apiKeyName || '',
            apiKeyValue: req.apiKeyValue || '',
            apiKeyAddTo: req.apiKeyAddTo || 'header',
            bodyFormat,
            body,
            rawFormData: bodyFormat === 'form-data' ? req.rawFormData : undefined,
            binaryFile: bodyFormat === 'binary' ? req.binaryFile : undefined,
            params: {},
            extracts: [],
            assertions: [{ id: 'ass_' + Date.now(), type: 'status_equals', value: '200' }]
        });
        Toast.show('Imported request as a new step');
    });

    document.getElementById('open-chains-btn')?.addEventListener('click', () => {
        renderActiveWorkflow();
        setMobileWorkflowView('master');
        document.getElementById('workflow-settings-drawer')?.classList.add('hidden');
        document.getElementById('toggle-workflow-settings-btn')?.classList.remove('active');
        document.getElementById('chains-modal').classList.remove('hidden');
    });

    // ----------------------------------------------------
    // History & Collections
    // ----------------------------------------------------
    const timeAgo = (ts) => {
        if (!ts) return '';
        const sec = Math.max(0, Math.round((Date.now() - ts) / 1000));
        if (sec < 60) return 'now';
        if (sec < 3600) return `${Math.floor(sec / 60)}m`;
        if (sec < 86400) return `${Math.floor(sec / 3600)}h`;
        return sec < 604800 ? `${Math.floor(sec / 86400)}d` : new Date(ts).toLocaleDateString();
    };
    const matchesQuery = (query, ...fields) => !query || fields.some(f => String(f || '').toLowerCase().includes(query));

    const renderHistory = () => {
        const items = StorageService.get('apiHistory');
        const list = document.getElementById('history-list');
        const searchEl = document.getElementById('history-search');
        searchEl.classList.toggle('hidden', items.length < 2);
        if (items.length === 0) return list.innerHTML = '<p class="empty-list">No requests sent yet</p>';
        const query = searchEl.value.trim().toLowerCase();
        const rows = items.map((item, i) => ({ item, i })).filter(({ item }) => matchesQuery(query, item.url, item.method));
        if (!rows.length) return list.innerHTML = '<p class="empty-list">No matching requests</p>';
        list.innerHTML = rows.map(({ item, i }) => `
            <li class="list-item" data-index="${i}" data-store="apiHistory">
                <div class="item-info"><span class="hist-method ${DOM.getMethodColor(item.method)}">${item.method}</span><span class="item-url">${DOM.escapeHTML(item.url)}</span></div>
                <span class="item-time" title="${item.timestamp ? new Date(item.timestamp).toLocaleString() : ''}">${timeAgo(item.timestamp)}</span>
                <button class="delete-btn" aria-label="Remove from history">×</button>
            </li>
        `).join('');
    };

    const renderCollections = () => {
        const items = StorageService.get('apiCollections');
        const list = document.getElementById('collections-list');
        const searchEl = document.getElementById('collections-search');
        searchEl.classList.toggle('hidden', items.length < 2);
        if (items.length === 0) return list.innerHTML = '<p class="empty-list">No saved requests yet. Use Save to add one.</p>';
        const query = searchEl.value.trim().toLowerCase();
        const folders = {};
        items.forEach((item, i) => {
            if (!matchesQuery(query, item.name, item.url, item.folder, item.method)) return;
            const fName = item.folder || 'Uncategorized';
            if (!folders[fName]) folders[fName] = [];
            folders[fName].push({ ...item, originalIndex: i });
        });
        
        if (!Object.keys(folders).length) return list.innerHTML = '<p class="empty-list">No matching requests</p>';
        // Keep folders open across re-renders; while searching (or with a single folder) show them open
        const wasOpen = new Set([...list.querySelectorAll('.folder-header.open')].map(h => h.dataset.folder));
        const single = Object.keys(folders).length === 1;
        list.innerHTML = Object.keys(folders).map(folderName => {
            const openCls = query || single || wasOpen.has(folderName) ? ' open' : '';
            return `
            <div class="folder-group">
                <div class="folder-header${openCls}" data-folder="${DOM.escapeHTML(folderName)}">
                    <svg class="chevron-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
                    <svg class="folder-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>
                    <span class="folder-name">${DOM.escapeHTML(folderName)}</span>
                    <span class="folder-count">${folders[folderName].length}</span>
                    <button type="button" class="folder-menu-btn icon-menu-btn" aria-label="Folder actions" title="Folder actions"><svg class="ui-icon" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></button>
                </div>
                <ul class="folder-content${openCls}" data-folder="${DOM.escapeHTML(folderName)}">
                    ${folders[folderName].map(item => `
                        <li class="list-item" data-index="${item.originalIndex}" data-store="apiCollections">
                            ${query ? '' : `<span class="drag-handle" title="Drag to reorder" aria-hidden="true"><svg class="ui-icon" width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg></span>`}
                            <div class="item-info"><span class="hist-method ${DOM.getMethodColor(item.method)}">${item.method}</span><span class="item-name" title="${DOM.escapeHTML(item.url || '')}">${DOM.escapeHTML(item.name)}</span></div>
                            <button type="button" class="item-menu-btn icon-menu-btn" aria-label="Request actions" title="More actions"><svg class="ui-icon" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></button>
                        </li>`).join('')}
                </ul>
            </div>`;
        }).join('');
        list.querySelectorAll('.folder-header').forEach(header => {
            header.addEventListener('click', (e) => {
                if (e.target.closest('.folder-menu-btn')) return openFolderMenu(e.target.closest('.folder-menu-btn'), header.dataset.folder);
                header.classList.toggle('open');
                header.nextElementSibling.classList.toggle('open');
            });
        });
        if (!query) {
            list.querySelectorAll('.folder-content').forEach(ul => Sortable.attach(ul, {
                itemSelector: '.list-item',
                handleSelector: '.drag-handle',
                onReorder: (from, to) => reorderInFolder(ul.dataset.folder, from, to)
            }));
        }
    };

    const folderOf = (item) => item.folder || 'Uncategorized';
    const existingFolders = () => [...new Set(StorageService.get('apiCollections').map(c => c.folder).filter(Boolean))];

    // Move an item within its folder (indexes are positions inside the folder)
    const reorderInFolder = (folder, from, to) => {
        const items = StorageService.get('apiCollections');
        const positions = items.map((it, i) => (folderOf(it) === folder ? i : -1)).filter(i => i >= 0);
        const moving = items[positions[from]];
        const target = items[positions[to]];
        const rest = items.filter((_, i) => i !== positions[from]);
        rest.splice(rest.indexOf(target) + (to > from ? 1 : 0), 0, moving);
        StorageService.set('apiCollections', rest);
        renderCollections();
    };

    const keepFolderOpen = (folder) => {
        renderCollections();
        const header = [...document.querySelectorAll('#collections-list .folder-header')].find(h => h.dataset.folder === folder);
        header?.classList.add('open');
        header?.nextElementSibling?.classList.add('open');
    };

    const openCollectionItemMenu = (btn, index) => {
        const items = StorageService.get('apiCollections');
        const item = items[index];
        if (!item) return;
        Menu.toggle(btn, [
            { label: 'Rename', onClick: async () => {
                const name = await Dialog.prompt('Rename request', item.name || '', 'Request name');
                if (!name) return;
                const all = StorageService.get('apiCollections');
                const target = all.find(c => c.id === item.id) || all[index];
                target.name = name;
                StorageService.set('apiCollections', all);
                keepFolderOpen(folderOf(target));
                Toast.show('Request renamed');
            } },
            { label: 'Move to folder…', onClick: async () => {
                const folder = await Dialog.prompt('Move to folder', item.folder || '', 'Folder name (empty for none)', existingFolders());
                if (folder === null) return;
                const all = StorageService.get('apiCollections');
                const target = all.find(c => c.id === item.id) || all[index];
                target.folder = folder;
                StorageService.set('apiCollections', all);
                keepFolderOpen(folderOf(target));
                Toast.show(folder ? `Moved to "${folder}"` : 'Moved out of its folder');
            } },
            { label: 'Duplicate', onClick: () => {
                const all = StorageService.get('apiCollections');
                const pos = all.findIndex(c => c.id === item.id);
                const copy = { ...JSON.parse(JSON.stringify(item)), id: Importers.makeId('col'), name: `${item.name} (copy)` };
                all.splice(pos === -1 ? all.length : pos + 1, 0, copy);
                StorageService.set('apiCollections', all);
                keepFolderOpen(folderOf(item));
                Toast.show('Request duplicated');
            } },
            'separator',
            { label: 'Delete', danger: true, onClick: () => {
                StorageService.set('apiCollections', StorageService.get('apiCollections').filter((c, i) => (item.id ? c.id !== item.id : i !== Number(index))));
                keepFolderOpen(folderOf(item));
                Toast.show(`Deleted "${item.name}"`);
            } }
        ]);
    };

    const openFolderMenu = (btn, folder) => {
        const isNone = folder === 'Uncategorized';
        Menu.toggle(btn, [
            ...(isNone ? [] : [{ label: 'Rename folder', onClick: async () => {
                const name = await Dialog.prompt('Rename folder', folder, 'Folder name', existingFolders());
                if (!name || name === folder) return;
                const all = StorageService.get('apiCollections').map(c => (folderOf(c) === folder ? { ...c, folder: name } : c));
                StorageService.set('apiCollections', all);
                keepFolderOpen(name);
                Toast.show('Folder renamed');
            } }]),
            { label: isNone ? 'Delete these requests' : 'Delete folder', danger: true, onClick: async () => {
                const count = StorageService.get('apiCollections').filter(c => folderOf(c) === folder).length;
                if (!await Dialog.confirm(`Delete "${folder}" and its ${count} request${count === 1 ? '' : 's'}?`, { confirmText: 'Delete' })) return;
                StorageService.set('apiCollections', StorageService.get('apiCollections').filter(c => folderOf(c) !== folder));
                renderCollections();
                Toast.show('Folder deleted');
            } }
        ]);
    };

    document.getElementById('history-search').addEventListener('input', renderHistory);
    document.getElementById('collections-search').addEventListener('input', renderCollections);

    document.getElementById('open-history-btn').addEventListener('click', () => {
        document.getElementById('history-search').value = '';
        renderHistory();
        document.getElementById('history-modal').classList.remove('hidden');
    });

    document.getElementById('open-collections-btn').addEventListener('click', () => {
        document.getElementById('collections-search').value = '';
        renderCollections();
        document.getElementById('collections-modal').classList.remove('hidden');
    });

    document.getElementById('clear-history-btn').addEventListener('click', async () => {
        if (await Dialog.confirm('Clear history?')) {
            StorageService.set('apiHistory', []);
            renderHistory();
            Toast.show("History cleared");
        }
    });

    // ----------------------------------------------------
    // Backup & restore
    // ----------------------------------------------------
    const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
    const renderBackupSummary = () => {
        const profiles = StorageService.getProfilesData().profiles || {};
        const varCount = Object.values(profiles).reduce((sum, vars) => sum + Object.keys(vars || {}).length, 0);
        const rows = [
            ['Environments', `${plural(Object.keys(profiles).length, 'profile')}, ${plural(varCount, 'variable')}`],
            ['Workflows', plural(StorageService.getChains().length, 'workflow')],
            ['Collections', plural(StorageService.get('apiCollections').length, 'saved request')],
            ['History', plural(StorageService.get('apiHistory').length, 'request')]
        ];
        document.getElementById('backup-summary').innerHTML = rows.map(([k, v]) => `<li><span>${k}</span><strong>${v}</strong></li>`).join('');
    };
    document.getElementById('open-backup-btn').addEventListener('click', () => {
        renderBackupSummary();
        document.getElementById('backup-modal').classList.remove('hidden');
    });
    document.getElementById('download-backup-btn').addEventListener('click', () => {
        const date = new Date().toISOString().slice(0, 10);
        const includeSecrets = document.getElementById('backup-include-secrets').checked;
        Exporter.download(JSON.stringify(BackupService.createBackup({ includeSecrets }), null, 2), 'json', `api-client-pro-backup-${date}.json`);
    });
    document.getElementById('restore-backup-btn').addEventListener('click', () => {
        Exporter.importJSON((data) => {
            let result;
            try {
                result = BackupService.restore(data);
            } catch (err) {
                return Toast.show(err.message, 'error');
            }
            updateEnvButtonLabel();
            renderBackupSummary();
            if (result.kind === 'workflow') return Toast.show(`Imported workflow "${result.workflow.name}"`);
            const parts = [
                result.environments && plural(result.environments, 'environment'),
                result.workflows && plural(result.workflows, 'workflow'),
                result.collections && plural(result.collections, 'saved request'),
                result.history && `${result.history} history`
            ].filter(Boolean);
            Toast.show(parts.length ? `Restored ${parts.join(', ')}` : 'Nothing to restore in that file');
        });
    });

    // Populate the request editor from a saved request / history entry / workflow step
    const loadRequestIntoEditor = (data) => {
        document.getElementById('url-input').value = data.url || '';
        followRedirectsInput.checked = data.followRedirects !== false;
        timeoutInput.value = data.timeoutSec || '';
        preScriptInput.value = data.preScript || '';
        testScriptInput.value = data.testScript || '';
        updateScriptsDot();
        updateSettingsIndicator();
        updateVarWarning();
        DOM.setDropdown('method-dropdown', data.method || 'GET');
        
        // Params
        document.getElementById('params-list').innerHTML = '';
        if (Array.isArray(data.rawParams)) {
            data.rawParams.forEach(p => DOM.addRow('params-list', 'Param Key', 'Value', p.key || '', p.value || '', p.enabled !== false, true));
        } else {
            Object.entries(data.params || {}).forEach(([k, v]) => DOM.addRow('params-list', 'Param Key', 'Value', k, v, true, true));
        }

        // Headers
        document.getElementById('headers-list').innerHTML = '';
        if (Array.isArray(data.rawHeaders)) {
            data.rawHeaders.forEach(h => DOM.addRow('headers-list', 'Header Key', 'Value', h.key || '', h.value || '', h.enabled !== false, true));
        } else {
            Object.entries(data.headers || {}).forEach(([k, v]) => DOM.addRow('headers-list', 'Header Key', 'Value', k, v, true, true));
        }
        
        // Body format & contents
        const format = data.bodyFormat || 'json';
        DOM.setDropdown('body-format-dropdown', format);
        updateBodyFormatUI(format);
        document.getElementById('request-body').value = data.body || '';

        // Restore form-data rows
        const fdContainer = document.getElementById('form-data-list');
        fdContainer.innerHTML = '';
        if (Array.isArray(data.rawFormData)) {
            data.rawFormData.forEach(f => {
                const missingFile = f.type === 'file' && !f.value;
                DOM.addFormDataRow('form-data-list', f.key, f.value, f.type || 'text', missingFile ? '' : f.filename, f.contentType, f.enabled !== false);
            });
        }

        // Restore urlencoded rows
        const urlencContainer = document.getElementById('urlencoded-list');
        urlencContainer.innerHTML = '';
        if (Array.isArray(data.rawUrlencoded)) {
            data.rawUrlencoded.forEach(u => {
                DOM.addRow('urlencoded-list', 'Key', 'Value', u.key, u.value, u.enabled !== false, true);
            });
        }

        // Restore binary file
        // History entries don't keep file contents; those files must be chosen again
        if (data.binaryFile && data.binaryFile.base64) {
            binaryFileState = data.binaryFile;
            binaryName.textContent = data.binaryFile.name || 'file.bin';
            const sizeStr = data.binaryFile.size ? (data.binaryFile.size / 1024).toFixed(1) + ' KB' : '';
            binaryMeta.textContent = `${sizeStr} • ${data.binaryFile.type || 'application/octet-stream'}`;
            binaryFileInfo.classList.remove('hidden');
        } else {
            binaryFileState = null;
            binaryFileInfo.classList.add('hidden');
        }

        // Auth
        const authType = data.authType || 'none';
        DOM.setDropdown('auth-type-dropdown', authType);
        renderAuthUI(authType, data);
        updateTabCounts();
    };

    // Load Request into UI
    document.querySelectorAll('.item-list').forEach(list => {
        list.addEventListener('click', (e) => {
            const li = e.target.closest('.list-item');
            if (!li) return;
            const index = li.dataset.index, store = li.dataset.store;
            if (e.target.closest('.item-menu-btn')) {
                e.stopPropagation();
                return openCollectionItemMenu(e.target.closest('.item-menu-btn'), Number(index));
            }
            if (e.target.closest('.drag-handle')) return;
            let items = StorageService.get(store);

            if (e.target.classList.contains('delete-btn')) {
                e.stopPropagation();
                items.splice(index, 1);
                StorageService.set(store, items);
                if (store === 'apiHistory') renderHistory(); else renderCollections();
                return;
            }

            const data = items[index];
            // Collection items stay linked (Save updates them); history entries open as new requests
            openRequest(data, { collectionId: store === 'apiCollections' ? data.id : null });

            li.closest('.modal').classList.add('hidden');
            Toast.show("Request loaded");
        });
    });

    // ----------------------------------------------------
    // {{variables}}: autocomplete + warning for ones the active environment doesn't define
    // ----------------------------------------------------
    const getEnvSuggestions = () => {
        const secrets = StorageService.getSecretKeys();
        return Object.entries(StorageService.getActiveEnv() || {}).map(([name, value]) => ({ name, value: secrets.includes(name) ? '••••••' : value }));
    };
    VarAutocomplete.attach(document.getElementById('request-form'), getEnvSuggestions);
    VarAutocomplete.attach(document.querySelector('.request-config'), getEnvSuggestions);
    VarAutocomplete.attach(document.getElementById('chain-detail-pane'), () => getAvailableVariables(selectedStepId));

    // Every string that is actually sent for the current body format / auth type
    const collectRequestStrings = (state) => {
        const strings = [state.url, ...Object.entries(state.params || {}).flat(), ...Object.entries(state.headers || {}).flat()];
        if (['json', 'xml', 'text'].includes(state.bodyFormat)) strings.push(state.body);
        if (state.bodyFormat === 'urlencoded') (state.rawUrlencoded || []).filter(r => r.enabled !== false).forEach(r => strings.push(r.key, r.value));
        if (state.bodyFormat === 'form-data') (state.rawFormData || []).filter(r => r.enabled !== false && r.type !== 'file').forEach(r => strings.push(r.key, r.value));
        if (state.authType === 'bearer') strings.push(state.authPrefix, state.authToken);
        if (state.authType === 'basic') strings.push(state.authUser, state.authPass);
        if (state.authType === 'apikey') strings.push(state.apiKeyName, state.apiKeyValue);
        return strings;
    };

    const varWarning = document.getElementById('var-warning');
    let varWarningFrame = 0;
    const updateVarWarning = () => {
        cancelAnimationFrame(varWarningFrame);
        varWarningFrame = requestAnimationFrame(() => {
            const missing = StorageService.findUndefinedVars(collectRequestStrings(scrapeCurrentState()));
            varWarning.classList.toggle('hidden', missing.length === 0);
            if (!missing.length) return;
            const names = missing.slice(0, 4).map(n => `<code>{{${DOM.escapeHTML(n)}}}</code>`).join(' ');
            const more = missing.length > 4 ? ` +${missing.length - 4} more` : '';
            varWarning.innerHTML = `<span class="var-warning-text">Not set in <strong>${DOM.escapeHTML(StorageService.getActiveProfileName())}</strong>: ${names}${more}</span><button type="button" class="var-warning-btn">Add to environment</button>`;
        });
    };
    varWarning.addEventListener('click', (e) => {
        if (e.target.closest('.var-warning-btn')) document.getElementById('open-env-btn').click();
    });
    ['input', 'change', 'click'].forEach(type => {
        document.getElementById('request-form').addEventListener(type, updateVarWarning);
        document.querySelector('.request-config').addEventListener(type, updateVarWarning);
    });
    window.addEventListener('envChanged', updateVarWarning);
    window.addEventListener('profileChanged', updateVarWarning);

    // ----------------------------------------------------
    // Request scripts (pre-request + tests)
    // ----------------------------------------------------
    const preScriptInput = document.getElementById('pre-script');
    const testScriptInput = document.getElementById('test-script');
    const updateScriptsDot = () => {
        document.getElementById('scripts-dot').classList.toggle('hidden', !ScriptRunner.hasCode(preScriptInput.value) && !ScriptRunner.hasCode(testScriptInput.value));
    };
    preScriptInput.addEventListener('input', updateScriptsDot);
    testScriptInput.addEventListener('input', updateScriptsDot);
    const SCRIPT_EXAMPLES = {
        'pre-timestamp': `// Runs before the request is sent
api.env.set('timestamp', String(Date.now()));
api.request.headers['X-Request-Id'] = Math.random().toString(36).slice(2);
console.log('Sending to', api.request.url);`,
        'test-status': `api.test('status is 2xx', () => {
  api.expect(api.response.status).toBeLessThan(300);
});

api.test('responds in under 1s', () => {
  api.expect(api.response.time).toBeLessThan(1000);
});

// Save a value for later requests:
// api.env.set('userId', api.response.json().id);`
    };
    document.getElementById('tab-scripts').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-snippet]');
        if (!btn) return;
        const target = btn.dataset.snippet.startsWith('pre') ? preScriptInput : testScriptInput;
        const code = SCRIPT_EXAMPLES[btn.dataset.snippet];
        target.value = target.value.trim() ? `${target.value.replace(/\s+$/, '')}\n\n${code}` : code;
        target.focus();
        updateScriptsDot();
    });

    // Tests tab in the response viewer: shown only when scripts produced output
    const renderTestsTab = (data) => {
        const tabBtn = document.getElementById('resp-tests-tab');
        const tests = data?.tests || [];
        const logs = data?.logs || [];
        const error = data?.error || '';
        const hasOutput = tests.length || logs.length || error;
        tabBtn.classList.toggle('hidden', !hasOutput);
        if (!hasOutput) {
            if (tabBtn.classList.contains('active')) document.querySelector('.resp-tab-btn[data-resp-tab="resp-tab-body"]').click();
            document.getElementById('tests-output').innerHTML = '';
            return;
        }
        const passed = tests.filter(t => t.passed).length;
        const count = document.getElementById('resp-tests-count');
        count.textContent = tests.length ? `${passed}/${tests.length}` : (error ? '!' : String(logs.length));
        count.classList.toggle('is-fail', !!error || passed < tests.length);
        count.classList.toggle('is-pass', !error && tests.length > 0 && passed === tests.length);
        document.getElementById('tests-output').innerHTML = renderScriptResults(tests, logs, error);
    };

    // ----------------------------------------------------
    // Request settings (follow redirects, timeout)
    // ----------------------------------------------------
    const settingsBtn = document.getElementById('req-settings-btn');
    const settingsPanel = document.getElementById('request-settings');
    const followRedirectsInput = document.getElementById('setting-follow-redirects');
    const timeoutInput = document.getElementById('setting-timeout');

    // A dot on the button shows when a setting differs from the default, even with the panel closed
    const updateSettingsIndicator = () => {
        const custom = !followRedirectsInput.checked || Number(timeoutInput.value) > 0;
        document.getElementById('req-settings-dot').classList.toggle('hidden', !custom);
    };
    settingsBtn.addEventListener('click', () => {
        const open = settingsPanel.classList.toggle('hidden') === false;
        settingsBtn.classList.toggle('active', open);
        settingsBtn.setAttribute('aria-expanded', String(open));
    });
    followRedirectsInput.addEventListener('change', updateSettingsIndicator);
    timeoutInput.addEventListener('input', updateSettingsIndicator);
    timeoutInput.addEventListener('change', () => {
        const v = Math.round(Number(timeoutInput.value));
        timeoutInput.value = v > 0 ? Math.min(v, 300) : '';
        updateSettingsIndicator();
    });

    // ----------------------------------------------------
    // State Scraper
    // ----------------------------------------------------
    const scrapeCurrentState = () => {
        const authType = document.getElementById('auth-type-dropdown').querySelector('.dropdown-selected').dataset.value;
        const bodyFormat = document.getElementById('body-format-dropdown').querySelector('.dropdown-selected').dataset.value;
        
        let apiKeyAddTo = 'header';
        const checkedRadio = document.querySelector('input[name="api-key-add-to"]:checked');
        if (checkedRadio) apiKeyAddTo = checkedRadio.value;

        return {
            url: document.getElementById('url-input').value.trim(),
            method: document.getElementById('method-dropdown').querySelector('.dropdown-selected').dataset.value,
            params: DOM.getRowData('params-list'),
            rawParams: DOM.getFullRows('params-list'),
            headers: DOM.getRowData('headers-list'),
            rawHeaders: DOM.getFullRows('headers-list'),
            bodyFormat,
            body: document.getElementById('request-body').value,
            rawFormData: DOM.getFormDataRows('form-data-list'),
            rawUrlencoded: DOM.getFullRows('urlencoded-list'),
            binaryFile: binaryFileState,
            authType,
            authToken: document.getElementById('auth-bearer-token')?.value?.trim(),
            authPrefix: document.getElementById('auth-bearer-prefix')?.value?.trim() || 'Bearer',
            apiKeyName: document.getElementById('auth-api-key-name')?.value?.trim(),
            apiKeyValue: document.getElementById('auth-api-key-val')?.value?.trim(),
            apiKeyAddTo,
            authUser: document.getElementById('auth-basic-user')?.value?.trim(),
            authPass: document.getElementById('auth-basic-pass')?.value?.trim(),
            followRedirects: followRedirectsInput.checked,
            timeoutSec: Number(timeoutInput.value) || null,
            preScript: preScriptInput.value,
            testScript: testScriptInput.value,
            timestamp: Date.now()
        };
    };

    // Save Request to Collections
    document.getElementById('save-btn').addEventListener('click', async () => {
        const collections = StorageService.get('apiCollections');
        const existingFolders = [...new Set(collections.map(c => c.folder).filter(Boolean))];
        let defaultFolder = '', defaultName = '', isUpdate = false;

        if (currentCollectionId) {
            const existing = collections.find(c => c.id === currentCollectionId);
            if (existing) {
                defaultFolder = existing.folder || '';
                defaultName = existing.name || '';
                isUpdate = true;
            } else {
                currentCollectionId = null;
            }
        }

        const result = await Dialog.saveRequestDialog(existingFolders, defaultFolder, defaultName, isUpdate);
        if (!result) return;

        const reqData = scrapeCurrentState();
        reqData.folder = result.folder;
        reqData.name = result.name;

        if (result.action === 'update') {
            const index = collections.findIndex(c => c.id === currentCollectionId);
            if (index > -1) {
                reqData.id = currentCollectionId;
                collections[index] = reqData;
                Toast.show(`Updated "${reqData.name}"`);
            }
        } else {
            reqData.id = StorageService.generateId();
            collections.unshift(reqData);
            currentCollectionId = reqData.id;
            Toast.show("Saved to Collections!");
        }
        StorageService.set('apiCollections', collections);
        scheduleTabSave(0);
    });

    // ----------------------------------------------------
    // Response Output Helpers
    // ----------------------------------------------------
    const getResponseFormat = () => document.querySelector('#response-format-dropdown .dropdown-selected').dataset.value;
    // Text behind the current view (used by Copy / Export)
    let responseText = '';
    let lastResponseUrl = '';
    let previewObjectUrl = null;

    // Show a format as selected without firing the dropdown's change handler
    const showFormatSelected = (value) => {
        const item = document.querySelector(`#response-format-dropdown .dropdown-item[data-value="${value}"]`);
        const selected = document.querySelector('#response-format-dropdown .dropdown-selected');
        if (!item || !selected) return;
        selected.dataset.value = value;
        selected.textContent = item.textContent;
    };

    const getPreviewKind = () => {
        const data = rawResponseData;
        if (data && data._isBinary) {
            const mime = String(data.mimeType || '');
            if (mime.startsWith('image/')) return 'image';
            if (mime.startsWith('audio/')) return 'audio';
            if (mime.startsWith('video/')) return 'video';
            if (mime.includes('application/pdf')) return 'pdf';
            return null;
        }
        const contentType = String(rawResponseHeaders?.['content-type'] || '');
        return typeof data === 'string' && data && /text\/html|application\/xhtml/.test(contentType) ? 'html' : null;
    };

    const dataUriToBlob = (dataUri) => {
        const [meta, b64] = dataUri.split(',');
        const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
        return new Blob([bytes], { type: meta.slice(5).split(';')[0] });
    };

    const renderPreview = (kind, container) => {
        const data = rawResponseData;
        const wrap = document.createElement('div');
        wrap.className = `response-preview preview-${kind}`;
        if (kind === 'image') {
            const img = document.createElement('img');
            img.src = data.dataUri;
            img.alt = 'Response image';
            wrap.appendChild(img);
        } else if (kind === 'audio' || kind === 'video') {
            const media = document.createElement(kind);
            media.controls = true;
            media.src = data.dataUri;
            wrap.appendChild(media);
        } else if (kind === 'pdf') {
            previewObjectUrl = URL.createObjectURL(dataUriToBlob(data.dataUri));
            const frame = document.createElement('iframe');
            frame.src = previewObjectUrl;
            frame.title = 'PDF preview';
            const open = document.createElement('a');
            open.href = previewObjectUrl;
            open.target = '_blank';
            open.rel = 'noopener';
            open.className = 'toolbar-btn preview-open';
            open.textContent = 'Open PDF in new tab';
            wrap.append(frame, open);
        } else if (kind === 'html') {
            // Sandboxed: no scripts, no forms, no access to this app. <base> makes relative images/CSS load.
            const frame = document.createElement('iframe');
            frame.setAttribute('sandbox', '');
            frame.title = 'HTML preview';
            const base = lastResponseUrl ? `<base href="${DOM.escapeHTML(lastResponseUrl)}" target="_blank">` : '';
            frame.srcdoc = base + data;
            wrap.appendChild(frame);
        }
        container.appendChild(wrap);
    };

    // Render the last response in the selected format: text, collapsible tree, or preview
    const renderResponseBody = () => {
        const rich = document.getElementById('response-rich');
        if (previewObjectUrl) { URL.revokeObjectURL(previewObjectUrl); previewObjectUrl = null; }
        rich.replaceChildren();

        const data = rawResponseData;
        const kind = getPreviewKind();
        document.getElementById('format-preview-item').classList.toggle('hidden', !kind);
        let fmt = getResponseFormat();
        if (fmt === 'preview' && !kind) { fmt = 'auto'; showFormatSelected('auto'); }
        // Images, PDFs, audio and video preview automatically; HTML shows its source unless Preview is picked
        if (fmt === 'auto' && kind && kind !== 'html') fmt = 'preview';

        if (fmt === 'preview') {
            renderPreview(kind, rich);
            responseText = kind === 'html' ? data : FormatterService.formatOutput(data, 'text');
            document.getElementById('response-window').dataset.view = 'rich';
        } else if (fmt === 'tree' && data && typeof data === 'object' && !data._isBinary) {
            rich.appendChild(JsonTree.build(data));
            responseText = JSON.stringify(data, null, 2);
            document.getElementById('response-window').dataset.view = 'rich';
        } else {
            const empty = data === '' || data == null;
            setResponseOutput(empty ? '(empty response body)' : FormatterService.formatOutput(data, fmt === 'tree' ? 'auto' : fmt));
        }
        refreshResponseSearch();
    };

    const setResponseOutput = (text) => {
        responseText = text == null ? '' : String(text);
        document.getElementById('response-window').dataset.view = 'code';
        const codeElem = document.getElementById('response-output');
        const gutterElem = document.getElementById('response-gutter');
        const cleanText = text == null ? '' : String(text);
        codeElem.textContent = cleanText;

        const lines = cleanText ? cleanText.split('\n').length : 1;
        let gutterHtml = '';
        for (let i = 1; i <= lines; i++) {
            gutterHtml += `<span>${i}</span>`;
        }
        gutterElem.innerHTML = gutterHtml;
    };

    const renderResponseHeaders = (headers, filterText = '') => {
        const tbody = document.getElementById('response-headers-tbody');
        const emptyMsg = document.getElementById('response-headers-empty');
        const container = document.getElementById('response-headers-container');
        const countBadge = document.getElementById('resp-headers-count');

        if (!headers || typeof headers !== 'object' || Object.keys(headers).length === 0) {
            emptyMsg.classList.remove('hidden');
            container.classList.add('hidden');
            countBadge.textContent = '0';
            tbody.innerHTML = '';
            return;
        }

        const entries = Object.entries(headers).flatMap(([k, v]) => Array.isArray(v) ? v.map(item => [k, item]) : [[k, v]]);
        countBadge.textContent = String(entries.length);
        emptyMsg.classList.add('hidden');
        container.classList.remove('hidden');

        const filtered = entries.filter(([k, v]) => {
            if (!filterText) return true;
            const q = filterText.toLowerCase();
            return k.toLowerCase().includes(q) || String(v).toLowerCase().includes(q);
        });

        if (filtered.length === 0) {
            tbody.innerHTML = `<tr><td colspan="2" class="empty-list">No matching headers</td></tr>`;
            return;
        }

        tbody.innerHTML = filtered.map(([key, val]) => `
            <tr>
                <td class="header-name">${DOM.escapeHTML(key)}</td>
                <td class="header-val">${DOM.escapeHTML(String(val))}</td>
            </tr>
        `).join('');
    };

    // Filter headers on typing
    document.getElementById('headers-filter-input')?.addEventListener('input', (e) => {
        renderResponseHeaders(rawResponseHeaders, e.target.value.trim());
    });

    // Copy Response to Clipboard
    document.getElementById('copy-resp-btn').addEventListener('click', async () => {
        const isHeadersTab = document.querySelector('.resp-tab-btn[data-resp-tab="resp-tab-headers"]')?.classList.contains('active');
        let textToCopy = '';

        if (isHeadersTab) {
            if (!rawResponseHeaders || Object.keys(rawResponseHeaders).length === 0) {
                Toast.show("No response headers to copy", "error");
                return;
            }
            textToCopy = Object.entries(rawResponseHeaders).map(([k, v]) => `${k}: ${v}`).join('\n');
        } else {
            textToCopy = responseText;
            if (document.getElementById('response-window').dataset.state !== 'ready' || !textToCopy) {
                Toast.show("No response body to copy", "error");
                return;
            }
        }

        if (!await DOM.copyText(textToCopy)) return Toast.show('Failed to copy', 'error');
        const copyTextSpan = document.getElementById('copy-resp-text');
        copyTextSpan.textContent = 'Copied!';
        setTimeout(() => { copyTextSpan.textContent = 'Copy'; }, 1500);
        Toast.show(isHeadersTab ? 'Response headers copied' : 'Response body copied');
    });

    // Export Response
    document.getElementById('export-resp-btn').addEventListener('click', () => {
        const isHeadersTab = document.querySelector('.resp-tab-btn[data-resp-tab="resp-tab-headers"]')?.classList.contains('active');
        if (isHeadersTab) {
            if (!rawResponseHeaders || Object.keys(rawResponseHeaders).length === 0) return Toast.show("No headers to export", "error");
            Exporter.download(JSON.stringify(rawResponseHeaders, null, 2), 'json', `headers_${Date.now()}.json`);
        } else {
            if (document.getElementById('response-window').dataset.state !== 'ready') return Toast.show('No response to export', 'error');
            const fmt = getResponseFormat();
            if (rawResponseData?._isBinary) {
                const ext = (String(rawResponseData.mimeType).split('/')[1] || 'bin').split(/[;+]/)[0];
                const a = document.createElement('a');
                a.href = rawResponseData.dataUri;
                a.download = `response_${Date.now()}.${ext}`;
                a.click();
                return;
            }
            if (getPreviewKind() === 'html' && fmt === 'preview') return Exporter.download(responseText, 'text', `response_${Date.now()}.html`);
            Exporter.download(responseText, fmt === 'tree' ? 'json' : fmt);
        }
    });

    // Response Format Selector Change
    document.getElementById('response-format-dropdown').addEventListener('change', () => {
        if (document.getElementById('response-window').dataset.state === 'ready' && rawResponseHeaders) renderResponseBody();
    });

    // ----------------------------------------------------
    // Find in response
    // ----------------------------------------------------
    const searchBar = document.getElementById('response-search');
    const searchInput = document.getElementById('resp-search-input');
    const searchCount = document.getElementById('resp-search-count');
    const searchBtn = document.getElementById('resp-search-btn');
    let searchHits = [];
    let searchIndex = -1;
    let searchTimer = null;

    const focusSearchHit = () => {
        searchHits.forEach(h => h.classList.remove('current'));
        if (searchIndex < 0) return;
        const hit = searchHits[searchIndex];
        hit.classList.add('current');
        for (let d = hit.parentElement.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
        hit.scrollIntoView({ block: 'center', inline: 'nearest' });
        searchCount.textContent = `${searchIndex + 1} / ${searchHits.length}${searchHits.length >= TextFinder.MAX_HITS ? '+' : ''}`;
    };

    const refreshResponseSearch = () => {
        const output = document.getElementById('response-output');
        const rich = document.getElementById('response-rich');
        TextFinder.clear(output);
        searchHits = [];
        searchIndex = -1;
        const query = searchInput.value;
        if (searchBar.classList.contains('hidden') || !query) return (searchCount.textContent = '');
        if (document.getElementById('response-window').dataset.state !== 'ready') return (searchCount.textContent = '');

        let root = output;
        if (document.getElementById('response-window').dataset.view === 'rich') {
            root = rich.querySelector('.json-tree');
            if (!root) return (searchCount.textContent = 'Not in preview');
            JsonTree.buildAll(root);
        }
        searchHits = TextFinder.highlight(root, query);
        if (!searchHits.length) return (searchCount.textContent = 'No matches');
        searchIndex = 0;
        focusSearchHit();
    };

    const stepSearch = (dir) => {
        if (!searchHits.length) return refreshResponseSearch();
        searchIndex = (searchIndex + dir + searchHits.length) % searchHits.length;
        focusSearchHit();
    };

    const closeResponseSearch = () => {
        searchBar.classList.add('hidden');
        searchBtn.classList.remove('active');
        searchBtn.setAttribute('aria-expanded', 'false');
        refreshResponseSearch();
    };

    searchBtn.addEventListener('click', () => {
        if (!searchBar.classList.contains('hidden')) return closeResponseSearch();
        searchBar.classList.remove('hidden');
        searchBtn.classList.add('active');
        searchBtn.setAttribute('aria-expanded', 'true');
        searchInput.focus();
        searchInput.select();
        refreshResponseSearch();
    });
    searchInput.addEventListener('input', () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(refreshResponseSearch, 120);
    });
    searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); stepSearch(e.shiftKey ? -1 : 1); }
        if (e.key === 'Escape') { e.stopPropagation(); closeResponseSearch(); }
    });
    document.getElementById('resp-search-next').addEventListener('click', () => stepSearch(1));
    document.getElementById('resp-search-prev').addEventListener('click', () => stepSearch(-1));
    document.getElementById('resp-search-close').addEventListener('click', closeResponseSearch);

    // Import/Export Collections
    document.getElementById('export-col-btn').addEventListener('click', () => {
        Exporter.download(JSON.stringify(StorageService.get('apiCollections'), null, 2), 'json', `collections_${Date.now()}.json`);
    });

    document.getElementById('import-col-btn').addEventListener('click', () => {
        Exporter.pickFile('.json,.yaml,.yml,application/json,application/yaml,text/yaml', (text) => {
            let data;
            try {
                data = Importers.parseSpecText(text);
            } catch (err) {
                return Toast.show(`Could not read the file: ${err.message}`, 'error');
            }
            const existing = StorageService.get('apiCollections');
            const ids = new Set(existing.map(c => c.id));
            const withFreshIds = (list) => list.map(item => (item.id && !ids.has(item.id) ? item : { ...item, id: Importers.makeId('col') }));

            if (Array.isArray(data)) {
                const valid = data.filter(item => item && typeof item === 'object' && typeof item.url === 'string');
                if (!valid.length) return Toast.show('No requests found in that file', 'error');
                StorageService.set('apiCollections', [...existing, ...withFreshIds(valid)]);
                renderCollections();
                return Toast.show(`Imported ${valid.length} request${valid.length === 1 ? '' : 's'}`);
            }
            if (Importers.isSpec(data)) {
                try {
                    const { title, requests } = Importers.openApiToRequests(data);
                    StorageService.set('apiCollections', [...existing, ...requests]);
                    keepFolderOpen(requests[0].folder);
                    return Toast.show(`Imported ${requests.length} requests from "${title}"`);
                } catch (err) {
                    return Toast.show(err.message, 'error');
                }
            }
            if (data?.format === BackupService.FORMAT) return Toast.show('That is a backup or workflow file. Use Backup in the header.', 'error');
            Toast.show('Not a collection or OpenAPI / Swagger file', 'error');
        });
    });

    // Pasting a cURL command into the URL bar turns it into a request
    document.getElementById('url-input').addEventListener('paste', (e) => {
        const text = e.clipboardData?.getData('text') || '';
        if (!Importers.looksLikeCurl(text)) return;
        e.preventDefault();
        try {
            const request = Importers.parseCurl(text);
            currentCollectionId = null;
            loadRequestIntoEditor(request);
            Toast.show('Imported cURL command');
        } catch (err) {
            Toast.show(`Could not import cURL: ${err.message}`, 'error');
        }
    });

    // Code Snippets Modal
    document.getElementById('code-btn').addEventListener('click', () => Snippets.show(scrapeCurrentState()));

    // ----------------------------------------------------
    // Initialize Defaults
    // ----------------------------------------------------
    updateEnvButtonLabel();
    renderResponseHeaders(null);
    updateBodyFormatUI('json');

    // ----------------------------------------------------
    // Execution Core
    // ----------------------------------------------------
    const sendBtn = document.getElementById('send-btn');
    const responseWindow = document.getElementById('response-window');
    const redirectBadge = document.getElementById('redirect-badge');
    let isSending = false;
    let sendingTabId = null;
    let sendController = null;
    let confirmingSend = false;

    const formatBytes = (bytes) => bytes < 1024 ? `${bytes} B` : (bytes < 1048576 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1048576).toFixed(2)} MB`);

    const saveToHistory = (state) => {
        try {
            const history = StorageService.get('apiHistory');
            // Re-sending the same request replaces the top entry, so history keeps its latest headers/body/settings
            if (history.length && history[0].url === state.url && history[0].method === state.method) history.shift();
            // Don't persist file contents in history: base64 payloads quickly exceed the localStorage quota
            history.unshift({
                ...state,
                binaryFile: state.binaryFile ? { ...state.binaryFile, base64: '' } : null,
                rawFormData: (state.rawFormData || []).map(f => f.type === 'file' ? { ...f, value: '' } : f)
            });
            if (history.length > 50) history.length = 50;
            StorageService.set('apiHistory', history);
        } catch (e) {
            console.warn('Could not save request to history:', e);
        }
    };

    // ---- Response display: every tab keeps its last "outcome" and re-renders it when shown
    const statBadge = document.getElementById('status-badge');
    const timeBadge = document.getElementById('time-badge');
    const sizeBadge = document.getElementById('size-badge');

    const resetResponseBadges = (statusText, cls = 'badge badge-default') => {
        statBadge.textContent = statusText;
        statBadge.className = cls;
        timeBadge.classList.add('hidden');
        sizeBadge.classList.add('hidden');
        redirectBadge.classList.add('hidden');
        document.getElementById('response-rich').replaceChildren();
        rawResponseData = null;
        rawResponseHeaders = null;
        renderResponseHeaders(null);
    };

    const setSendButtonLoading = (loading) => {
        sendBtn.classList.toggle('is-loading', loading);
        sendBtn.title = loading ? 'Cancel request' : 'Send (Enter)';
        sendBtn.setAttribute('aria-label', loading ? 'Cancel request' : 'Send request');
    };

    const showEmptyResponse = () => {
        resetResponseBadges('Ready');
        renderTestsTab(null);
        responseWindow.dataset.state = 'empty';
        refreshResponseSearch();
    };

    const showLoadingResponse = () => {
        resetResponseBadges('Sending…');
        renderTestsTab(null);
        responseWindow.dataset.state = 'loading';
    };

    const renderOutcome = (outcome) => {
        if (!outcome) return showEmptyResponse();
        resetResponseBadges(outcome.kind === 'cancelled' ? 'Cancelled' : 'Error', outcome.kind === 'cancelled' ? 'badge badge-default' : 'badge status-red');
        responseWindow.dataset.state = 'ready';
        renderTestsTab(outcome.tests);
        if (outcome.kind !== 'response') {
            setResponseOutput(outcome.kind === 'cancelled' ? 'Request cancelled.' : outcome.message);
            return refreshResponseSearch();
        }
        const { result, elapsed } = outcome;
        rawResponseData = result.data;
        rawResponseHeaders = result.headers || {};
        lastResponseUrl = result.url || '';
        renderResponseHeaders(rawResponseHeaders);
        timeBadge.textContent = `${elapsed}ms`;
        sizeBadge.textContent = formatBytes(outcome.size);
        timeBadge.classList.remove('hidden');
        sizeBadge.classList.remove('hidden');
        statBadge.textContent = `${result.status} ${result.statusText || ''}`.trim();
        statBadge.className = `badge ${result.status >= 200 && result.status < 300 ? 'status-green' : (result.status < 400 ? 'status-amber' : 'status-red')}`;
        if (result.redirected) {
            redirectBadge.title = `Followed redirects to ${result.url}`;
            redirectBadge.classList.remove('hidden');
        }
        renderResponseBody();
    };

    // Runs scripts + the request and returns an outcome (never throws)
    const performRequest = async (state, signal) => {
        const logs = [];
        const start = Date.now();
        try {
            // Pre-request script can set variables and change the request before it's sent
            let sendState = state;
            if (ScriptRunner.hasCode(state.preScript)) {
                const pre = await ScriptRunner.run(state.preScript, {
                    env: StorageService.getActiveEnv(),
                    request: { method: state.method, url: state.url, headers: { ...state.headers }, params: { ...state.params }, body: state.body }
                });
                logs.push(...pre.logs.map(l => ({ ...l, phase: 'pre' })));
                ScriptRunner.applyEnvChanges(pre.envChanges);
                if (signal.aborted) return { kind: 'cancelled', tests: { logs } };
                if (pre.error) {
                    const error = `Pre-request script error: ${pre.error}`;
                    return { kind: 'error', message: `${error}\n\nThe request was not sent. See the Tests tab.`, tests: { logs, error } };
                }
                if (pre.request) {
                    sendState = {
                        ...state,
                        method: String(pre.request.method || state.method).toUpperCase(),
                        url: String(pre.request.url ?? state.url),
                        headers: pre.request.headers || {},
                        params: pre.request.params || {},
                        body: pre.request.body ?? state.body
                    };
                }
            }

            const result = await ApiService.execute(sendState, { signal });
            const elapsed = Date.now() - start;
            const data = result.data;
            const bodyText = typeof data === 'object' && data !== null ? (data._isBinary ? data.preview : JSON.stringify(data)) : String(data ?? '');
            const size = data?._isBinary ? data.sizeBytes : new Blob([bodyText]).size;

            let tests = { logs };
            if (ScriptRunner.hasCode(state.testScript)) {
                const test = await ScriptRunner.run(state.testScript, {
                    env: StorageService.getActiveEnv(),
                    response: { status: result.status, statusText: result.statusText, headers: result.headers || {}, body: bodyText, time: elapsed }
                });
                logs.push(...test.logs.map(l => ({ ...l, phase: 'test' })));
                ScriptRunner.applyEnvChanges(test.envChanges);
                tests = { tests: test.tests, logs, error: test.error ? `Test script error: ${test.error}` : '' };
            }
            return { kind: 'response', result, elapsed, size, tests };
        } catch (err) {
            if (err.name === 'AbortError') return { kind: 'cancelled', tests: { logs } };
            return { kind: 'error', message: err.message || 'An error occurred', tests: { logs } };
        }
    };

    const sendRequest = async () => {
        if (isSending) {
            if (sendingTabId !== activeTabId) Toast.show('Another tab is still sending. Wait for it or cancel it there.', 'error');
            return;
        }
        const state = scrapeCurrentState();
        if (!state.url) {
            document.getElementById('url-input').focus();
            return Toast.show('Enter a URL to send', 'error');
        }
        if (confirmingSend) return;
        const missing = StorageService.findUndefinedVars(collectRequestStrings(state));
        if (missing.length) {
            confirmingSend = true;
            const ok = await Dialog.confirm(
                `${missing.length === 1 ? '1 variable isn\'t' : `${missing.length} variables aren't`} set in "${StorageService.getActiveProfileName()}"`,
                { detail: `${missing.map(n => `{{${n}}}`).join(', ')} will be sent as literal text.`, confirmText: 'Send anyway', danger: false });
            confirmingSend = false;
            if (!ok) return;
        }
        saveToHistory(state);

        isSending = true;
        sendingTabId = activeTabId;
        sendController = new AbortController();
        setSendButtonLoading(true);
        showLoadingResponse();
        renderTabStrip();
        document.getElementById('response-section').scrollIntoView({ behavior: 'smooth', block: 'start' });

        const outcome = await performRequest(state, sendController.signal);

        const tabId = sendingTabId;
        isSending = false;
        sendingTabId = null;
        sendController = null;
        setSendButtonLoading(false);
        // The tab may have been closed while sending
        if (requestTabs.some(t => t.id === tabId)) tabOutcomes.set(tabId, outcome);
        // If the user switched tabs meanwhile, the result waits in its own tab
        if (tabId === activeTabId) {
            renderOutcome(outcome);
            renderTabStrip();
        } else if (requestTabs.some(t => t.id === tabId)) {
            outcome.unseen = true;
            renderTabStrip();
            const name = requestTabs.find(t => t.id === tabId);
            Toast.show(`Response ready in "${name ? tabTitle(name) : 'another tab'}"`);
        }
    };

    const cancelRequest = () => sendController?.abort();
    document.getElementById('cancel-request-btn').addEventListener('click', cancelRequest);
    // While sending, the Send button becomes Cancel (Enter in the URL bar does nothing, so it can't cancel by accident)
    sendBtn.addEventListener('click', (e) => {
        if (!isSending || sendingTabId !== activeTabId) return;
        e.preventDefault();
        cancelRequest();
    });
    // Enter in a form "clicks" the submit button, so stop it here or it would cancel
    document.getElementById('url-input').addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && isSending && sendingTabId === activeTabId) e.preventDefault();
    });

    // Enter in the URL bar submits the form; Ctrl/Cmd+Enter sends from anywhere outside modals
    document.getElementById('request-form').addEventListener('submit', (e) => {
        e.preventDefault();
        sendRequest();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey)) return;
        if (document.querySelector('.modal:not(.hidden), .custom-dialog-overlay')) return;
        e.preventDefault();
        sendRequest();
    });

    // ----------------------------------------------------
    // Request tabs: each tab keeps its own request, link to a saved request, and last response
    // ----------------------------------------------------
    const TABS_KEY = 'apiTabs';
    let requestTabs = [];      // [{ id, state, collectionId }]
    let activeTabId = null;
    const tabOutcomes = new Map(); // tabId -> last response outcome (kept in memory only)
    let tabSaveTimer = null;

    const newTabId = () => `tab_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    // File contents aren't persisted (they'd overflow storage), same as history
    const withoutFiles = (state) => ({
        ...state,
        binaryFile: state.binaryFile ? { ...state.binaryFile, base64: '' } : null,
        rawFormData: (state.rawFormData || []).map(f => (f.type === 'file' ? { ...f, value: '' } : f))
    });
    const isBlankState = (st) => !st || (!st.url && !Object.keys(st.headers || {}).length && !String(st.body || '').trim()
        && !ScriptRunner.hasCode(st.preScript) && !ScriptRunner.hasCode(st.testScript));

    const tabTitle = (tab) => {
        if (tab.collectionId) {
            const saved = StorageService.get('apiCollections').find(c => c.id === tab.collectionId);
            if (saved?.name) return saved.name;
        }
        const url = tab.state?.url || '';
        if (!url) return 'New request';
        // Show the path (most specific part) rather than the host
        const path = url.replace(/^[a-z]+:\/\/[^/]+/i, '').replace(/^\{\{[^}]+\}\}/, '').split('?')[0];
        return path && path !== '/' ? path : url;
    };

    const persistTabs = () => {
        try {
            localStorage.setItem(TABS_KEY, JSON.stringify({
                activeTabId,
                tabs: requestTabs.map(t => ({ id: t.id, collectionId: t.collectionId || null, state: withoutFiles(t.state || {}) }))
            }));
        } catch (e) {
            console.warn('Could not save tabs:', e);
        }
    };

    const captureActiveTab = () => {
        const tab = requestTabs.find(t => t.id === activeTabId);
        if (!tab) return;
        tab.state = scrapeCurrentState();
        tab.collectionId = currentCollectionId;
    };

    // Debounced: keeps the active tab's saved state in step with edits
    const scheduleTabSave = (delay = 400) => {
        clearTimeout(tabSaveTimer);
        tabSaveTimer = setTimeout(() => {
            captureActiveTab();
            persistTabs();
            renderTabStrip();
        }, delay);
    };

    const renderTabStrip = () => {
        const list = document.getElementById('request-tabs-list');
        list.innerHTML = requestTabs.map(tab => {
            const method = tab.state?.method || 'GET';
            const title = tabTitle(tab);
            const sending = isSending && sendingTabId === tab.id;
            const fresh = tabOutcomes.get(tab.id)?.unseen;
            return `
                <div class="req-tab${tab.id === activeTabId ? ' active' : ''}" role="tab" tabindex="0" aria-selected="${tab.id === activeTabId}" data-tab-id="${tab.id}" title="${DOM.escapeHTML(tab.state?.url || title)}">
                    <span class="req-tab-method ${DOM.getMethodColor(method)}">${DOM.escapeHTML(method === 'DELETE' ? 'DEL' : method === 'OPTIONS' ? 'OPT' : method)}</span>
                    <span class="req-tab-title">${DOM.escapeHTML(title)}</span>
                    ${sending ? '<span class="req-tab-busy" aria-label="Sending"></span>' : (fresh ? '<span class="req-tab-new" aria-label="New response"></span>' : '')}
                    <button type="button" class="req-tab-close" aria-label="Close tab" title="Close tab">×</button>
                </div>`;
        }).join('');
        list.querySelector('.req-tab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };

    const showTab = (tab) => {
        activeTabId = tab.id;
        currentCollectionId = tab.collectionId || null;
        loadRequestIntoEditor(tab.state || Importers.blankRequest());
        const outcome = tabOutcomes.get(tab.id);
        if (outcome) outcome.unseen = false;
        if (isSending && sendingTabId === tab.id) {
            showLoadingResponse();
            setSendButtonLoading(true);
        } else {
            setSendButtonLoading(false);
            renderOutcome(outcome);
        }
        persistTabs();
        renderTabStrip();
    };

    const switchTab = (id) => {
        if (id === activeTabId) return;
        const target = requestTabs.find(t => t.id === id);
        if (!target) return;
        clearTimeout(tabSaveTimer);
        captureActiveTab();
        VarAutocomplete.close();
        showTab(target);
    };

    const createTab = (state = null, collectionId = null) => {
        clearTimeout(tabSaveTimer);
        captureActiveTab();
        const tab = { id: newTabId(), state: state || Importers.blankRequest(), collectionId };
        const index = requestTabs.findIndex(t => t.id === activeTabId);
        requestTabs.splice(index + 1, 0, tab);
        showTab(tab);
        return tab;
    };

    const closeTab = (id) => {
        const index = requestTabs.findIndex(t => t.id === id);
        if (index === -1) return;
        if (isSending && sendingTabId === id) sendController?.abort();
        tabOutcomes.delete(id);
        requestTabs.splice(index, 1);
        if (!requestTabs.length) {
            requestTabs.push({ id: newTabId(), state: Importers.blankRequest(), collectionId: null });
        }
        if (id === activeTabId) {
            showTab(requestTabs[Math.min(index, requestTabs.length - 1)]);
        } else {
            persistTabs();
            renderTabStrip();
        }
    };

    // Open a saved/history/workflow request: reuse its tab, or the current tab if it's empty, else a new tab
    const openRequest = (data, { collectionId = null } = {}) => {
        // As-is: the editor fills in anything missing (adding blank rawHeaders/rawParams would hide headers/params)
        const state = JSON.parse(JSON.stringify(data));
        if (collectionId) {
            const existing = requestTabs.find(t => t.collectionId === collectionId);
            if (existing) {
                switchTab(existing.id);
                return;
            }
        }
        captureActiveTab();
        const active = requestTabs.find(t => t.id === activeTabId);
        if (active && isBlankState(active.state) && !tabOutcomes.has(active.id) && !(isSending && sendingTabId === active.id)) {
            active.state = state;
            active.collectionId = collectionId;
            showTab(active);
        } else {
            createTab(state, collectionId);
        }
    };

    // Strip interactions
    const tabList = document.getElementById('request-tabs-list');
    tabList.addEventListener('click', (e) => {
        const tabEl = e.target.closest('.req-tab');
        if (!tabEl) return;
        if (e.target.closest('.req-tab-close')) return closeTab(tabEl.dataset.tabId);
        switchTab(tabEl.dataset.tabId);
    });
    tabList.addEventListener('auxclick', (e) => {
        const tabEl = e.target.closest('.req-tab');
        if (tabEl && e.button === 1) { e.preventDefault(); closeTab(tabEl.dataset.tabId); }
    });
    tabList.addEventListener('keydown', (e) => {
        const tabEl = e.target.closest('.req-tab');
        if (!tabEl) return;
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); switchTab(tabEl.dataset.tabId); }
        if (e.key === 'Delete') closeTab(tabEl.dataset.tabId);
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            const sib = e.key === 'ArrowRight' ? tabEl.nextElementSibling : tabEl.previousElementSibling;
            sib?.focus();
        }
    });
    document.getElementById('new-tab-btn').addEventListener('click', () => {
        createTab();
        document.getElementById('url-input').focus();
    });
    ['input', 'change', 'click'].forEach(type => {
        document.getElementById('request-form').addEventListener(type, () => scheduleTabSave());
        document.querySelector('.request-config').addEventListener(type, () => scheduleTabSave());
    });
    window.addEventListener('pagehide', () => { captureActiveTab(); persistTabs(); });

    // Restore tabs from the last visit
    (() => {
        let saved = null;
        try { saved = JSON.parse(localStorage.getItem(TABS_KEY) || 'null'); } catch (e) { saved = null; }
        const valid = Array.isArray(saved?.tabs) ? saved.tabs.filter(t => t && t.id && t.state) : [];
        if (valid.length) {
            requestTabs = valid;
            const active = valid.find(t => t.id === saved.activeTabId) || valid[0];
            showTab(active);
        } else {
            const tab = { id: newTabId(), state: scrapeCurrentState(), collectionId: null };
            requestTabs = [tab];
            activeTabId = tab.id;
            persistTabs();
            renderTabStrip();
        }
    })();
});
