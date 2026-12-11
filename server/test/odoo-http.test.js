import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { MockOdoo } from '../src/mockOdoo.js';
import { OdooClient } from '../src/odoo.js';
import { startApp, sampleRequest } from './helpers.js';

/** Faux serveur Odoo (JSON-2 + JSON-RPC) adossé à MockOdoo : vérifie le format exact des appels HTTP. */
async function fakeOdoo() {
  const store = new MockOdoo();
  const seen = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', async () => {
      const send = (code, obj) => {
        res.writeHead(code, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(obj));
      };
      const body = JSON.parse(raw || '{}');
      seen.push({ url: req.url, auth: req.headers.authorization, db: req.headers['x-odoo-database'], body });
      try {
        const m = req.url.match(/^\/json\/2\/([\w.]+)\/(\w+)$/);
        if (m) {
          if (req.headers.authorization !== 'bearer SECRET') return send(401, { message: 'Invalid apikey' });
          const [, model, method] = m;
          if (method === 'create') return send(200, [await store.create(model, body.vals_list[0])]);
          if (method === 'search_read') return send(200, await store.searchRead(model, body.domain, body.fields, { limit: body.limit }));
          if (method === 'write') return send(200, await store.write(model, body.ids, body.vals));
        }
        if (req.url === '/jsonrpc') {
          const { service, method, args } = body.params;
          if (service === 'common' && method === 'authenticate') {
            return send(200, { jsonrpc: '2.0', id: body.id, result: args[2] === 'SECRET' && args[1] === 'admin' ? 7 : false });
          }
          if (service === 'object' && method === 'execute_kw') {
            const [, uid, key, model, fn, a, kw] = args;
            if (uid !== 7 || key !== 'SECRET') return send(200, { error: { message: 'denied', data: { message: 'Access denied' } } });
            let result;
            if (fn === 'create') result = await store.create(model, a[0]);
            if (fn === 'search_read') result = await store.searchRead(model, a[0], kw.fields, { limit: kw.limit });
            if (fn === 'write') result = await store.write(model, a[0], a[1]);
            return send(200, { jsonrpc: '2.0', id: body.id, result });
          }
        }
        send(404, { message: 'not found' });
      } catch (e) {
        send(500, { message: e.message });
      }
    });
  });
  await new Promise((r) => server.listen(0, r));
  return { url: `http://127.0.0.1:${server.address().port}`, seen, store, close: () => new Promise((r) => server.close(r)) };
}

for (const api of ['json2', 'jsonrpc']) {
  test(`parcours complet via HTTP, mode ${api}`, async () => {
    const odoo = await fakeOdoo();
    const client = new OdooClient({ url: odoo.url, db: 'movecasa', login: 'admin', apiKey: 'SECRET', api });
    const app = await startApp(client, 'odoo');
    try {
      const created = await app.post('/api/requests', sampleRequest());
      assert.equal(created.status, 201, JSON.stringify(created.body));
      const ref = created.body.reference;

      const lead = odoo.store.tables['crm.lead'][0];
      assert.equal(lead.name, `[${ref}] El Jadida → Casablanca`);
      assert.equal(lead.email_from, 'client@example.com');
      assert.equal(lead.expected_revenue, 2500);
      assert.equal(lead.stage_id, 2); // Devis envoyé
      assert.ok(lead.partner_id);
      assert.ok(lead.description.includes('Rue Ibn Khaldoun'));

      const conf = await app.post('/api/requests/confirm', { reference: ref, email: 'client@example.com' });
      assert.equal(conf.status, 200);
      assert.equal(conf.body.stageIndex, 1);
      assert.equal(odoo.store.tables['crm.lead'][0].stage_id, 3); // Confirmé

      // un employé déplace la carte dans Odoo → le site reflète le changement
      odoo.store.tables['crm.lead'][0].stage_id = 4;
      const t = await app.post('/api/tracking', { reference: ref, email: 'client@example.com' });
      assert.equal(t.body.stageIndex, 2);

      if (api === 'json2') {
        assert.ok(odoo.seen.every((s) => s.auth === 'bearer SECRET' && s.db === 'movecasa'));
      }
    } finally {
      await app.close();
      await odoo.close();
    }
  });
}

test('clé API invalide → 502 propre, sans fuite de détails', async () => {
  const odoo = await fakeOdoo();
  const client = new OdooClient({ url: odoo.url, db: 'movecasa', login: 'admin', apiKey: 'MAUVAISE', api: 'json2' });
  const app = await startApp(client, 'odoo');
  try {
    const r = await app.post('/api/requests', sampleRequest());
    assert.equal(r.status, 502);
    assert.ok(!JSON.stringify(r.body).includes('apikey'));
  } finally {
    await app.close();
    await odoo.close();
  }
});

test('étape CRM manquante → 503 explicite', async () => {
  const odoo = await fakeOdoo();
  odoo.store.stages = odoo.store.stages.filter((s) => s.name !== 'Confirmé');
  odoo.store.tables['crm.stage'] = odoo.store.stages;
  const client = new OdooClient({ url: odoo.url, db: 'movecasa', login: 'admin', apiKey: 'SECRET', api: 'json2' });
  const app = await startApp(client, 'odoo');
  try {
    const r = await app.post('/api/requests', sampleRequest());
    assert.equal(r.status, 503);
    assert.ok(r.body.error.includes('Confirmé'));
    assert.equal(odoo.store.tables['crm.lead'].length, 0); // aucun dossier orphelin
  } finally {
    await app.close();
    await odoo.close();
  }
});
