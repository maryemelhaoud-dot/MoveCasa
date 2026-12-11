import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { rooms, bigItems, cities } from './catalog.js';
import { AppError } from './service.js';
import { exactCity } from './pricing.js';
import { AccountStore, signToken, verifyToken } from './auth.js';
import { OdooError } from './odoo.js';

const place = z.object({
  city: z
    .string()
    .trim()
    .min(2, 'Ville obligatoire')
    .max(80)
    .refine((v) => exactCity(v), 'Ville non desservie : MoveCasa déménage uniquement au Maroc')
    .transform((v) => exactCity(v).name),
  address: z.string().trim().min(5, 'Adresse trop courte').max(200),
  floor: z.number().int().min(0).max(40),
  elevator: z.boolean()
});

const today = () => new Date().toISOString().slice(0, 10);

const requestSchema = z.object({
  items: z.array(z.string().max(40)).max(40).default([]),
  customItems: z.array(z.string().trim().min(2, 'Description d’objet trop courte').max(80, 'Description d’objet trop longue')).max(10, '10 objets personnalisés maximum').default([]),
  from: place,
  to: place,
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide')
    .refine((d) => !Number.isNaN(Date.parse(d)) && d >= today(), 'La date doit être aujourd’hui ou plus tard')
    .refine((d) => d <= `${new Date().getFullYear() + 2}-12-31`, 'Date trop lointaine'),
  email: z.string().trim().toLowerCase().email('E-mail invalide').max(120),
  name: z.string().trim().max(80).default(''),
  phone: z.string().trim().max(30).default('')
}).refine((d) => d.items.length + d.customItems.length > 0, { message: 'Sélectionnez au moins un élément', path: ['items'] });

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Nom trop court').max(80),
  email: z.string().trim().toLowerCase().email('E-mail invalide').max(120),
  phone: z.string().trim().max(30).default(''),
  password: z.string().min(8, 'Mot de passe : 8 caractères minimum').max(100)
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('E-mail invalide').max(120),
  password: z.string().min(1, 'Mot de passe obligatoire').max(100)
});

const lookupSchema = z.object({
  reference: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^MC-[A-Z0-9]{6}$/, 'Référence invalide (exemple : MC-AB12CD)'),
  email: z.string().trim().toLowerCase().email('E-mail invalide').max(120)
});

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

export function createApp({ service, accounts, secret, mode, corsOrigin }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: { 'upgrade-insecure-requests': null }
      }
    })
  );
  app.use(cors({ origin: corsOrigin }));
  app.use(express.json({ limit: '50kb' }));
  app.use('/api', rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false }));

  // Utilisateur connecté (jeton « Authorization: Bearer … ») ; obligatoire ou facultatif
  const withUser = (required) => async (req, res, next) => {
    try {
      const h = req.headers.authorization || '';
      const payload = h.startsWith('Bearer ') ? verifyToken(h.slice(7), secret) : null;
      req.user = payload ? await accounts.findById(payload.id) : null;
      if (required && !req.user) throw new AppError(401, 'Connexion requise');
      next();
    } catch (e) {
      next(e);
    }
  };
  const authLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 30, standardHeaders: true, legacyHeaders: false });
  const session = (acc) => ({ token: signToken({ id: acc.id }, secret), user: AccountStore.view(acc) });

  app.get('/api/health', (req, res) => res.json({ status: 'ok', mode }));

  app.get('/api/odoo/status', wrap(async (req, res) => res.json({ mode, ...(await service.checkSetup()) })));

  app.get('/api/catalog', (req, res) =>
    res.json({ rooms, bigItems, cities: cities.map((c) => c.name) })
  );

  app.post(
    '/api/auth/register',
    authLimiter,
    wrap(async (req, res) => {
      const data = registerSchema.parse(req.body);
      const acc = await accounts.create(data);
      // Le client existe aussi dans Odoo (contact). Si Odoo est indisponible, l'inscription reste valide.
      try {
        await service.upsertPartner(data);
      } catch (e) {
        console.error('[odoo] contact non créé à l’inscription :', e.message);
      }
      res.status(201).json(session(acc));
    })
  );

  app.post(
    '/api/auth/login',
    authLimiter,
    wrap(async (req, res) => {
      const { email, password } = loginSchema.parse(req.body);
      res.json(session(await accounts.verifyLogin(email, password)));
    })
  );

  app.get('/api/auth/me', withUser(true), (req, res) => res.json({ user: AccountStore.view(req.user) }));

  app.get('/api/my-requests', withUser(true), wrap(async (req, res) => res.json(await service.listByReferences(req.user.requests))));

  app.post(
    '/api/requests',
    withUser(false),
    wrap(async (req, res) => {
      const data = requestSchema.parse(req.body);
      if (req.user) {
        data.name = data.name || req.user.name;
        data.phone = data.phone || req.user.phone;
      }
      const result = await service.createRequest(data);
      if (req.user) await accounts.addRequest(req.user.id, result.reference);
      res.status(201).json(result);
    })
  );

  app.post(
    '/api/requests/confirm',
    wrap(async (req, res) => {
      const { reference, email } = lookupSchema.parse(req.body);
      res.json(await service.confirmRequest(reference, email));
    })
  );

  app.post(
    '/api/tracking',
    withUser(false),
    wrap(async (req, res) => {
      const { reference, email } = lookupSchema.parse(req.body);
      const result = await service.tracking(reference, email);
      if (req.user) await accounts.addRequest(req.user.id, reference); // rattache le dossier au compte
      res.json(result);
    })
  );

  if (mode === 'mock') {
    // Outil de démo : simule le changement d'étape qu'un employé ferait dans Odoo
    app.post(
      '/api/dev/advance',
      wrap(async (req, res) => {
        const reference = String(req.body?.reference || '').toUpperCase();
        const out = await service.advance(reference);
        await service.reconcile();
        res.json(out);
      })
    );
  }

  app.use('/api', (req, res) => res.status(404).json({ error: 'Route inconnue' }));

  // Front compilé (production) : servi par le même serveur
  const dist = fileURLToPath(new URL('../../client/dist', import.meta.url));
  if (existsSync(dist)) {
    app.use(express.static(dist));
    app.get('*', (req, res) => res.sendFile(`${dist}/index.html`));
  } else {
    app.get('*', (req, res) =>
      res
        .status(503)
        .type('html')
        .send('<p style="font-family:sans-serif;padding:2rem">Le site n’est pas encore compilé. Dans le terminal, lancez <code>npm run build</code> puis relancez <code>npm start</code>.</p>')
    );
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof z.ZodError) {
      const first = err.issues[0];
      return res.status(400).json({
        error: first?.message || 'Données invalides',
        field: first?.path?.join('.') || null
      });
    }
    if (err instanceof AppError) return res.status(err.status).json({ error: err.message });
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON invalide' });
    if (err instanceof OdooError) {
      console.error('[odoo]', err.message);
      return res.status(502).json({ error: 'Le service de gestion est momentanément indisponible. Réessayez dans un instant.' });
    }
    console.error('[server]', err);
    res.status(500).json({ error: 'Erreur interne du serveur' });
  });

  return app;
}
