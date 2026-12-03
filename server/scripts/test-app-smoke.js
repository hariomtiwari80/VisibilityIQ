import assert from 'node:assert/strict';

import app from '../src/app.js';

const server = app.listen(0, '127.0.0.1');

try {
    await new Promise(resolve => server.once('listening', resolve));

    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const healthResponse = await fetch(`${baseUrl}/api/health`);
    const health = await healthResponse.json();

    assert.equal(healthResponse.status, 200);
    assert.equal(health.status, 'ok');

    const pageResponse = await fetch(baseUrl);
    const page = await pageResponse.text();

    assert.equal(pageResponse.status, 200);
    assert.match(page, /VisibilityIQ/);

    const scriptResponse = await fetch(`${baseUrl}/app.js`);
    const clientScript = await scriptResponse.text();
    assert.equal(scriptResponse.status, 200);
    assert.match(clientScript, /run-audit/);

    const protectedResponse = await fetch(`${baseUrl}/api/websites`);
    assert.equal(protectedResponse.status, 401);

    const protectedAuditResponse = await fetch(`${baseUrl}/api/audits/64f000000000000000000001`);
    assert.equal(protectedAuditResponse.status, 401);

    const invalidRegistrationResponse = await fetch(
        `${baseUrl}/api/auth/register`,
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({})
        }
    );
    assert.equal(invalidRegistrationResponse.status, 400);

    console.log('API and frontend smoke tests passed.');
} finally {
    await new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
    });
}
