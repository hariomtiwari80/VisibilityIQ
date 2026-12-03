const app = document.querySelector('#app');
const logoutButton = document.querySelector('#logout-button');

const state = {
    token: null,
    user: null
};

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[character]);
}

function formatDate(value) {
    if (!value) return 'Date unavailable';

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? 'Date unavailable'
        : date.toLocaleString();
}

function setAuthenticated(authenticated) {
    logoutButton.hidden = !authenticated;
}

async function api(path, options = {}) {
    const headers = new Headers(options.headers || {});

    if (options.body !== undefined) {
        headers.set('Content-Type', 'application/json');
    }

    if (state.token) {
        headers.set('Authorization', `Bearer ${state.token}`);
    }

    const response = await fetch(path, {
        ...options,
        headers,
        credentials: 'same-origin',
        body: options.body === undefined
            ? undefined
            : JSON.stringify(options.body)
    });

    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(payload.message || 'The request could not be completed.');
    }

    return payload;
}

function navigate(view, id) {
    const url = new URL(window.location.href);

    if (view === 'dashboard') {
        url.search = '';
    } else {
        url.searchParams.set('view', view);

        if (id) {
            url.searchParams.set('id', id);
        } else {
            url.searchParams.delete('id');
        }
    }

    window.history.pushState({}, '', url);
    renderRoute();
}

function renderLogin(message = '') {
    setAuthenticated(false);
    app.innerHTML = `
        <section class="card form-card">
            <p class="eyebrow">Welcome back</p>
            <h1 class="page-heading">Sign in to VisibilityIQ</h1>
            <p class="page-subtitle">Review your websites and saved SEO reports.</p>
            <form id="login-form" class="form-grid" novalidate>
                <div class="field">
                    <label for="login-email">Email</label>
                    <input id="login-email" name="email" type="email" autocomplete="email" required>
                </div>
                <div class="field">
                    <label for="login-password">Password</label>
                    <input id="login-password" name="password" type="password" autocomplete="current-password" required>
                </div>
                <div class="field">
                    <label for="login-code">Two-factor code <span class="muted">(if enabled)</span></label>
                    <input id="login-code" name="twoFactorCode" inputmode="numeric" autocomplete="one-time-code">
                </div>
                <button class="button" type="submit">Sign in</button>
                <p id="feedback" class="notice" ${message ? '' : 'hidden'}>${escapeHtml(message)}</p>
            </form>
            <p class="muted">New to VisibilityIQ? <a class="text-link" href="?view=register" data-action="register">Create an account</a></p>
        </section>
    `;
}

function renderRegister(message = '', isError = false) {
    setAuthenticated(false);
    app.innerHTML = `
        <section class="card form-card">
            <p class="eyebrow">Get started</p>
            <h1 class="page-heading">Create your account</h1>
            <p class="page-subtitle">Save websites and revisit their audit reports.</p>
            <form id="register-form" class="form-grid" novalidate>
                <div class="field">
                    <label for="register-name">Name</label>
                    <input id="register-name" name="name" autocomplete="name" minlength="3" maxlength="80" required>
                </div>
                <div class="field">
                    <label for="register-email">Email</label>
                    <input id="register-email" name="email" type="email" autocomplete="email" required>
                </div>
                <div class="field">
                    <label for="register-password">Password</label>
                    <input id="register-password" name="password" type="password" autocomplete="new-password" minlength="6" required>
                </div>
                <button class="button" type="submit">Create account</button>
                <p id="feedback" class="notice ${isError ? 'error' : ''}" ${message ? '' : 'hidden'}>${escapeHtml(message)}</p>
            </form>
            <p class="muted">Already registered? <a class="text-link" href="/" data-action="login">Sign in</a></p>
        </section>
    `;
}

function renderDashboard(websites) {
    setAuthenticated(true);
    const firstName = state.user?.name || state.user?.email || 'there';
    const websiteItems = websites.length
        ? websites.map(website => `
            <article class="website-row">
                <div>
                    <h3>${escapeHtml(website.name)}</h3>
                    <p class="muted">${escapeHtml(website.url)}</p>
                    <p class="muted">${website.lastAuditAt ? `Last audit ${escapeHtml(formatDate(website.lastAuditAt))}` : 'No audits yet'}</p>
                </div>
                <div class="button-row">
                    <button class="button button-secondary" data-action="open-website" data-id="${escapeHtml(website._id)}">Open</button>
                    <button class="button" data-action="run-audit" data-id="${escapeHtml(website._id)}">Run audit</button>
                </div>
            </article>
        `).join('')
        : '<div class="empty-state">Add a website to run your first audit.</div>';

    app.innerHTML = `
        <section>
            <p class="eyebrow">Your workspace</p>
            <h1 class="page-heading">Welcome, ${escapeHtml(firstName)}</h1>
            <p class="page-subtitle">Track your websites and run structured SEO checks.</p>
            <div id="notice"></div>
            <div class="layout">
                <section class="card">
                    <h2 class="section-heading">Your websites</h2>
                    <div class="website-list">${websiteItems}</div>
                </section>
                <section class="card">
                    <h2 class="section-heading">Add a website</h2>
                    <form id="website-form" class="form-grid" novalidate>
                        <div class="field">
                            <label for="website-name">Display name</label>
                            <input id="website-name" name="name" maxlength="100" required>
                        </div>
                        <div class="field">
                            <label for="website-url">Website URL</label>
                            <input id="website-url" name="url" type="url" placeholder="https://example.com" required>
                        </div>
                        <button class="button" type="submit">Add website</button>
                    </form>
                </section>
            </div>
        </section>
    `;
}

async function loadDashboard() {
    app.innerHTML = '<div class="loading-card">Loading your websites…</div>';

    try {
        const { websites } = await api('/api/websites');
        renderDashboard(websites || []);
    } catch (error) {
        handlePageError(error);
    }
}

async function loadWebsite(websiteId) {
    app.innerHTML = '<div class="loading-card">Loading website…</div>';

    try {
        const [websiteResponse, auditResponse] = await Promise.all([
            api(`/api/websites/${encodeURIComponent(websiteId)}`),
            api(`/api/websites/${encodeURIComponent(websiteId)}/audits`)
        ]);
        const website = websiteResponse.website;
        const audits = auditResponse.audits || [];

        setAuthenticated(true);
        app.innerHTML = `
            <a class="text-link back-link" href="/" data-action="dashboard">← Dashboard</a>
            <section class="card">
                <p class="eyebrow">Website</p>
                <h1 class="page-heading">${escapeHtml(website.name)}</h1>
                <p class="page-subtitle">${escapeHtml(website.url)}</p>
                <div id="notice"></div>
                <div class="button-row">
                    <button class="button" data-action="run-audit" data-id="${escapeHtml(website._id)}">Run SEO audit</button>
                </div>
            </section>
            <section class="card" style="margin-top:20px">
                <h2 class="section-heading">Previous reports</h2>
                <div class="report-list">
                    ${audits.length ? audits.map(audit => `
                        <article class="report-row">
                            <div>
                                <h3>${escapeHtml(formatDate(audit.createdAt))}</h3>
                                <p class="muted">${escapeHtml(audit.summary?.totalChecks ?? 0)} checks · ${audit.completed ? 'Complete' : 'Partial'}</p>
                            </div>
                            <button class="button button-secondary" data-action="open-report" data-id="${escapeHtml(audit.id)}">View report</button>
                        </article>
                    `).join('') : '<div class="empty-state">No saved reports yet.</div>'}
                </div>
            </section>
        `;
    } catch (error) {
        handlePageError(error);
    }
}

function renderModuleCards(modules) {
    if (!modules?.length) {
        return '<div class="empty-state">No SEO modules were returned.</div>';
    }

    return modules.map(module => {
        const summary = module.summary || {};
        const status = module.status === 'error'
            ? 'Could not complete'
            : `${summary.passed || 0} passed · ${summary.warnings || 0} warnings · ${summary.failed || 0} errors`;

        return `
            <article class="module-card">
                <h3>${escapeHtml(module.name)} <span class="badge ${module.status === 'error' ? 'severity-error' : 'severity-info'}">${module.status === 'error' ? 'Incomplete' : 'Complete'}</span></h3>
                <p class="muted">${escapeHtml(status)}</p>
                ${module.error ? `<p class="muted">${escapeHtml(module.error)}</p>` : ''}
            </article>
        `;
    }).join('');
}

function renderFinding(finding) {
    const severity = ['error', 'warning', 'info'].includes(finding.severity)
        ? finding.severity
        : 'info';

    return `
        <article class="finding severity-${severity}">
            <div class="finding-header">
                <h3>${escapeHtml(finding.title)}</h3>
                <span class="badge severity-${severity}">${escapeHtml(severity)}</span>
            </div>
            <p>${escapeHtml(finding.description || finding.message)}</p>
            ${finding.recommendation ? `<p><strong>Recommendation:</strong> ${escapeHtml(finding.recommendation)}</p>` : ''}
        </article>
    `;
}

function renderFindings(findings) {
    if (!findings.length) {
        return '<div class="empty-state">No findings were returned.</div>';
    }

    return ['error', 'warning', 'info'].map(severity => {
        const group = findings.filter(finding => finding.severity === severity);

        if (group.length === 0) return '';

        const title = severity === 'error'
            ? 'Errors'
            : severity === 'warning'
                ? 'Warnings'
                : 'Informational and passed checks';

        return `
            <section class="finding-group">
                <h3 class="section-heading">${title} <span class="muted">(${group.length})</span></h3>
                <div class="findings-list">${group.map(renderFinding).join('')}</div>
            </section>
        `;
    }).join('');
}

async function loadReport(auditId) {
    app.innerHTML = '<div class="loading-card">Loading saved report…</div>';

    try {
        const { audit } = await api(`/api/audits/${encodeURIComponent(auditId)}`);
        const report = audit.report || {};
        const summary = report.summary || {};
        const website = audit.website || {};
        const findings = report.findings || [];
        const errors = report.moduleErrors || [];

        setAuthenticated(true);
        app.innerHTML = `
            <a class="text-link back-link" href="/" data-action="dashboard">← Dashboard</a>
            <section>
                <p class="eyebrow">Saved SEO audit</p>
                <h1 class="page-heading">${escapeHtml(website.name || 'Website audit')}</h1>
                <p class="page-subtitle">${escapeHtml(website.url || report.page?.finalUrl || '')} · ${escapeHtml(formatDate(audit.createdAt))}</p>
                <div class="stats-grid">
                    <div class="stat"><span class="stat-value">${summary.score == null ? '—' : escapeHtml(summary.score)}</span><span class="stat-label">${escapeHtml(summary.scoreLabel || 'VisibilityIQ audit score')}</span></div>
                    <div class="stat"><span class="stat-value">${escapeHtml(summary.totalChecks || 0)}</span><span class="stat-label">Checks performed</span></div>
                    <div class="stat"><span class="stat-value">${escapeHtml(summary.passed || 0)}</span><span class="stat-label">Passed</span></div>
                    <div class="stat"><span class="stat-value">${escapeHtml(summary.errors || 0)}</span><span class="stat-label">Errors · ${escapeHtml(summary.warnings || 0)} warnings</span></div>
                </div>
                ${errors.length ? `
                    <section class="card" style="margin-bottom:20px">
                        <h2 class="section-heading">Modules that could not be completed</h2>
                        <div class="error-list">${errors.map(error => `<div class="error-item"><strong>${escapeHtml(error.module)}:</strong> ${escapeHtml(error.message)}</div>`).join('')}</div>
                    </section>
                ` : ''}
                <section class="card" style="margin-bottom:20px">
                    <h2 class="section-heading">Module summary</h2>
                    <div class="module-grid">${renderModuleCards(report.modules)}</div>
                </section>
                <section>
                    <h2 class="section-heading">Findings by severity</h2>
                    ${renderFindings(findings)}
                </section>
            </section>
        `;
    } catch (error) {
        handlePageError(error);
    }
}

function handlePageError(error) {
    if (/authentication|access token/i.test(error.message)) {
        state.token = null;
        state.user = null;
        renderLogin('Your session expired. Please sign in again.');
        return;
    }

    app.innerHTML = `
        <section class="card">
            <h1 class="page-heading">We couldn’t load this page</h1>
            <p class="page-subtitle">${escapeHtml(error.message)}</p>
            <div class="button-row"><button class="button" data-action="dashboard">Back to dashboard</button></div>
        </section>
    `;
}

function renderRoute() {
    const query = new URLSearchParams(window.location.search);
    const view = query.get('view');
    const id = query.get('id');

    if (!state.token) {
        if (view === 'register') {
            renderRegister();
        } else {
            renderLogin();
        }

        return;
    }

    if (view === 'website' && id) {
        loadWebsite(id);
    } else if (view === 'report' && id) {
        loadReport(id);
    } else {
        loadDashboard();
    }
}

app.addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.target;
    const button = form.querySelector('button[type="submit"]');

    if (button) button.disabled = true;

    try {
        if (form.id === 'login-form') {
            const formData = new FormData(form);
            const result = await api('/api/auth/login', {
                method: 'POST',
                body: {
                    email: formData.get('email'),
                    password: formData.get('password'),
                    twoFactorCode: formData.get('twoFactorCode') || undefined
                }
            });

            state.token = result.accessToken;
            state.user = result.user;
            window.history.pushState({}, '', '/');
            await loadDashboard();
        } else if (form.id === 'register-form') {
            const formData = new FormData(form);
            const result = await api('/api/auth/register', {
                method: 'POST',
                body: {
                    name: formData.get('name'),
                    email: formData.get('email'),
                    password: formData.get('password')
                }
            });

            window.history.pushState({}, '', '/');
            renderLogin(result.message || 'Check your email to verify your account.');
        } else if (form.id === 'website-form') {
            const formData = new FormData(form);
            await api('/api/websites', {
                method: 'POST',
                body: {
                    name: formData.get('name'),
                    url: formData.get('url')
                }
            });

            await loadDashboard();
        }
    } catch (error) {
        const feedback = document.querySelector('#feedback') || document.querySelector('#notice');

        if (feedback) {
            feedback.hidden = false;
            feedback.textContent = error.message;
            feedback.classList.add('error');
        } else {
            handlePageError(error);
        }
    } finally {
        if (button?.isConnected) button.disabled = false;
    }
});

app.addEventListener('click', async event => {
    const actionElement = event.target.closest('[data-action]');

    if (!actionElement) return;

    const { action, id } = actionElement.dataset;

    if (action === 'register') {
        event.preventDefault();
        window.history.pushState({}, '', '?view=register');
        renderRegister();
    } else if (action === 'login') {
        event.preventDefault();
        window.history.pushState({}, '', '/');
        renderLogin();
    } else if (action === 'dashboard') {
        event.preventDefault();
        navigate('dashboard');
    } else if (action === 'open-website') {
        navigate('website', id);
    } else if (action === 'open-report') {
        navigate('report', id);
    } else if (action === 'run-audit') {
        actionElement.disabled = true;
        actionElement.textContent = 'Auditing…';

        try {
            const { audit } = await api(`/api/websites/${encodeURIComponent(id)}/audit`, {
                method: 'POST'
            });

            navigate('report', audit.id);
        } catch (error) {
            const notice = document.querySelector('#notice');

            if (notice) {
                notice.className = 'notice error';
                notice.textContent = error.message;
            } else {
                handlePageError(error);
            }
        } finally {
            if (actionElement.isConnected) {
                actionElement.disabled = false;
                actionElement.textContent = 'Run audit';
            }
        }
    }
});

logoutButton.addEventListener('click', async () => {
    try {
        await api('/api/auth/logout', { method: 'POST' });
    } catch {
        // Clear local state even if the refresh cookie is already invalid.
    }

    state.token = null;
    state.user = null;
    window.history.pushState({}, '', '/');
    renderLogin('You have been logged out.');
});

window.addEventListener('popstate', renderRoute);

async function startApp() {
    try {
        const result = await api('/api/auth/refresh', { method: 'POST' });
        state.token = result.accessToken;
        state.user = result.user;
    } catch {
        state.token = null;
        state.user = null;
    }

    renderRoute();
}

startApp();
