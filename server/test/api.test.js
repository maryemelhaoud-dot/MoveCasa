import test from 'node:test';
import assert from 'node:assert/strict';
import { MockOdoo } from '../src/mockOdoo.js';
import { computeQuote } from '../src/pricing.js';
import { startApp, sampleRequest } from './helpers.js';

test('prix de référence El Jadida → Casablanca (DH) (5 éléments, ascenseurs)', () => {
  const q = computeQuote({
    itemIds: ['salon', 'chambre', 'cuisine', 'canape', 'frigo'],
    from: { city: 'El Jadida', floor: 2, elevator: true },
    to: { city: 'Casablanca', floor: 3, elevator: true }
  });
  assert.equal(q.movers, 3);
  assert.equal(q.truck, 'Camion 20 m³');
  assert.equal(q.price, 2500);
  assert.equal(q.approximate, false);
});

test('étages sans ascenseur augmentent le prix ; ville inconnue = approximatif', () => {
  const base = { itemIds: ['salon'], from: { city: 'El Jadida', floor: 4, elevator: false }, to: { city: 'Casablanca', floor: 0, elevator: true } };
  const withLift = computeQuote({ ...base, from: { ...base.from, elevator: true } });
  assert.ok(computeQuote(base).price > withLift.price);
  assert.equal(computeQuote({ ...base, to: { city: 'Villeinconnue', floor: 0, elevator: true } }).approximate, true);
});

test('parcours complet en mode démo : devis → confirmation → suivi', async () => {
  const app = await startApp(new MockOdoo());
  try {
    const created = await app.post('/api/requests', sampleRequest());
    assert.equal(created.status, 201);
    assert.match(created.body.reference, /^MC-[A-Z2-9]{6}$/);
    assert.equal(created.body.price, 2500);
    const ref = created.body.reference;

    let t = await app.post('/api/tracking', { reference: ref.toLowerCase(), email: 'client@example.com' });
    assert.equal(t.status, 200);
    assert.equal(t.body.stageIndex, 0);
    assert.equal(t.body.from, 'El Jadida');
    assert.equal(t.body.to, 'Casablanca');

    const bad = await app.post('/api/tracking', { reference: ref, email: 'autre@example.com' });
    assert.equal(bad.status, 404);

    const conf = await app.post('/api/requests/confirm', { reference: ref, email: 'client@example.com' });
    assert.equal(conf.status, 200);
    assert.equal(conf.body.stageIndex, 1);
    // idempotent
    assert.equal((await app.post('/api/requests/confirm', { reference: ref, email: 'client@example.com' })).body.stageIndex, 1);

    await app.post('/api/dev/advance', { reference: ref });
    t = await app.post('/api/tracking', { reference: ref, email: 'client@example.com' });
    assert.equal(t.body.stageIndex, 2);
  } finally {
    await app.close();
  }
});

test('validation des entrées', async () => {
  const app = await startApp(new MockOdoo());
  try {
    const r = sampleRequest();
    assert.equal((await app.post('/api/requests', { ...r, email: 'nope' })).status, 400);
    assert.equal((await app.post('/api/requests', { ...r, items: [] })).status, 400);
    assert.equal((await app.post('/api/requests', { ...r, items: ['inconnu'] })).status, 400);
    assert.equal((await app.post('/api/requests', { ...r, date: '2020-01-01' })).status, 400);
    assert.equal((await app.post('/api/requests', { ...r, from: { ...r.from, floor: -1 } })).status, 400);
    assert.equal((await app.post('/api/tracking', { reference: 'xx', email: r.email })).status, 400);
  } finally {
    await app.close();
  }
});

test('le détail du prix totalise exactement le prix, objets personnalisés compris', async () => {
  const q = computeQuote({
    itemIds: ['salon', 'canape'],
    customCount: 2,
    from: { city: 'Casablanca', floor: 3, elevator: false },
    to: { city: 'Rabat', floor: 1, elevator: false }
  });
  assert.equal(q.breakdown.reduce((s, l) => s + l.amount, 0), q.price);
  assert.equal(q.volume, 9); // 5 + 2 + 2 objets personnalisés à 1 m³
  assert.ok(q.breakdown.some((l) => l.label === 'Étages sans ascenseur'));
  const big = computeQuote({
    itemIds: ['salon', 'chambre', 'cuisine', 'sdb', 'bureau', 'autre', 'armoire', 'piano', 'lit', 'table', 'canape'],
    customCount: 10,
    from: { city: 'El Jadida', floor: 0, elevator: true },
    to: { city: 'Marrakech', floor: 0, elevator: true }
  });
  assert.equal(big.breakdown.reduce((s, l) => s + l.amount, 0), big.price);
});

test('objets personnalisés : acceptés seuls, refusés si trop nombreux ou si rien n’est choisi', async () => {
  const app = await startApp(new MockOdoo());
  try {
    const r = sampleRequest();
    const ok = await app.post('/api/requests', { ...r, items: [], customItems: ['Aquarium', '10 cartons de livres'] });
    assert.equal(ok.status, 201, JSON.stringify(ok.body));
    assert.equal(ok.body.customCount, 2);
    assert.equal((await app.post('/api/requests', { ...r, items: [], customItems: [] })).status, 400);
    assert.equal((await app.post('/api/requests', { ...r, customItems: Array(11).fill('Objet') })).status, 400);
  } finally {
    await app.close();
  }
});

test('comptes : inscription, connexion, rattachement et isolation des dossiers', async () => {
  const odoo = new MockOdoo();
  const app = await startApp(odoo);
  try {
    const reg = await app.post('/api/auth/register', { name: 'Sara Alami', email: 'Sara@Example.com', phone: '0600000000', password: 'motdepasse1' });
    assert.equal(reg.status, 201, JSON.stringify(reg.body));
    assert.equal(reg.body.user.email, 'sara@example.com');
    assert.ok(!JSON.stringify(reg.body).includes('passwordHash'));
    assert.equal(odoo.tables['res.partner'].length, 1); // contact créé dans Odoo

    assert.equal((await app.post('/api/auth/register', { name: 'Autre', email: 'sara@example.com', password: 'motdepasse1' })).status, 409);
    assert.equal((await app.post('/api/auth/register', { name: 'Court', email: 'x@example.com', password: '123' })).status, 400);
    assert.equal((await app.post('/api/auth/login', { email: 'sara@example.com', password: 'faux-mot-de-passe' })).status, 401);
    assert.equal((await app.post('/api/auth/login', { email: 'inconnu@example.com', password: 'motdepasse1' })).status, 401);

    const login = await app.post('/api/auth/login', { email: 'SARA@example.com', password: 'motdepasse1' });
    assert.equal(login.status, 200);
    const token = login.body.token;
    assert.equal((await app.get('/api/auth/me', token)).body.user.name, 'Sara Alami');
    assert.equal((await app.get('/api/auth/me')).status, 401);
    assert.equal((await app.get('/api/auth/me', token.slice(0, -3) + 'xxx')).status, 401);

    // un dossier créé connecté apparaît dans « Mes déménagements » ; le nom du compte part dans Odoo
    const created = await app.post('/api/requests', sampleRequest(), token);
    assert.equal(created.status, 201);
    assert.equal(odoo.tables['crm.lead'][0].contact_name, 'Sara Alami');
    const mine = await app.get('/api/my-requests', token);
    assert.equal(mine.body.length, 1);
    assert.equal(mine.body[0].reference, created.body.reference);
    assert.equal(mine.body[0].email, 'client@example.com');

    // un invité crée un dossier, une autre personne connectée ne le voit pas
    await app.post('/api/requests', sampleRequest());
    const other = await app.post('/api/auth/register', { name: 'Omar', email: 'omar@example.com', password: 'motdepasse2' });
    assert.equal((await app.get('/api/my-requests', other.body.token)).body.length, 0);

    // le suivi par référence + e-mail rattache le dossier au compte
    const guestRef = odoo.tables['crm.lead'][1].name.match(/MC-[A-Z0-9]{6}/)[0];
    await app.post('/api/tracking', { reference: guestRef, email: 'client@example.com' }, other.body.token);
    assert.equal((await app.get('/api/my-requests', other.body.token)).body.length, 1);
  } finally {
    await app.close();
  }
});

test('suivi correct même si Odoo renvoie l’étape sous forme d’id seul', async () => {
  class IdOnlyOdoo extends MockOdoo {
    async searchRead(model, domain, fields, opts) {
      const rows = await super.searchRead(model, domain, fields, opts);
      return model === 'crm.lead' ? rows.map((r) => ({ ...r, stage_id: r.stage_id ? r.stage_id[0] : r.stage_id })) : rows;
    }
  }
  const app = await startApp(new IdOnlyOdoo());
  try {
    const created = await app.post('/api/requests', sampleRequest());
    const ref = created.body.reference;
    const conf = await app.post('/api/requests/confirm', { reference: ref, email: 'client@example.com' });
    assert.equal(conf.body.stageIndex, 1);
    assert.equal(conf.body.stage, 'Confirmé');
  } finally {
    await app.close();
  }
});

test('villes hors Maroc refusées, accents/majuscules tolérés', async () => {
  const app = await startApp(new MockOdoo());
  try {
    const r = sampleRequest();
    const paris = await app.post('/api/requests', { ...r, from: { ...r.from, city: 'Paris' } });
    assert.equal(paris.status, 400);
    const ok = await app.post('/api/requests', { ...r, to: { ...r.to, city: 'fes' } });
    assert.equal(ok.status, 201, JSON.stringify(ok.body));
    assert.equal(ok.body.to, 'Fès'); // nom normalisé
  } finally {
    await app.close();
  }
});

test('Ventes : devis à la demande, commande à la confirmation, facture à la livraison', async () => {
  const odoo = new MockOdoo();
  const app = await startApp(odoo);
  try {
    const created = await app.post('/api/requests', sampleRequest());
    const { reference, price } = created.body;
    const [order] = odoo.tables['sale.order'];
    assert.equal(order.client_order_ref, reference);
    assert.equal(order.state, 'draft');
    assert.equal(order.amount_total, price); // somme des lignes = prix affiché au client
    assert.ok(order.partner_id);

    await app.post('/api/requests/confirm', { reference, email: 'client@example.com' });
    assert.equal(order.state, 'sale');
    assert.equal(odoo.tables['account.move'].length, 0); // pas de facture avant la livraison

    for (let i = 0; i < 3; i++) await app.post('/api/dev/advance', { reference }); // en route, chargement, livré
    const [invoice] = odoo.tables['account.move'];
    assert.equal(invoice.state, 'posted');
    assert.equal(invoice.amount_total, price);

    await app.service.reconcile(); // idempotent : pas de seconde facture
    assert.equal(odoo.tables['account.move'].length, 1);
  } finally {
    await app.close();
  }
});

test('Ventes : sans module Ventes, la demande est quand même enregistrée dans le CRM', async () => {
  const odoo = new MockOdoo();
  const real = odoo.create.bind(odoo);
  odoo.create = async (model, ...a) => {
    if (model === 'sale.order') throw new Error('Modèle sale.order inconnu');
    return real(model, ...a);
  };
  const app = await startApp(odoo);
  try {
    assert.equal((await app.post('/api/requests', sampleRequest())).status, 201);
    assert.equal(odoo.tables['crm.lead'].length, 1);
  } finally {
    await app.close();
  }
});
