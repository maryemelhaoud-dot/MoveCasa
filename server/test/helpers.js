import { createApp } from '../src/app.js';
import { createService } from '../src/service.js';
import { AccountStore } from '../src/auth.js';

export const stageNames = {
  quoted: 'Devis envoyé',
  confirmed: 'Confirmé',
  enRoute: 'Équipe en route',
  loading: 'Chargement',
  delivered: 'Livré'
};

export async function startApp(odoo, mode = 'mock') {
  const service = createService(odoo, stageNames);
  const app = createApp({ service, accounts: new AccountStore(null), secret: 'secret-de-test-0123456789', mode, corsOrigin: '*' });
  const server = await new Promise((r) => {
    const s = app.listen(0, () => r(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, path, body, token) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    return { status: res.status, body: await res.json() };
  };
  const post = (path, body, token) => call('POST', path, body, token);
  const get = (path, token) => call('GET', path, undefined, token);
  return { base, post, get, service, close: () => new Promise((r) => server.close(r)) };
}

export const tomorrow = () => new Date(Date.now() + 86400000).toISOString().slice(0, 10);

export const sampleRequest = () => ({
  items: ['salon', 'chambre', 'cuisine', 'canape', 'frigo'],
  from: { city: 'El Jadida', address: '12 Rue Ibn Khaldoun', floor: 2, elevator: true },
  to: { city: 'Casablanca', address: '45 Boulevard Zerktouni', floor: 3, elevator: true },
  date: tomorrow(),
  email: 'Client@Example.com'
});
