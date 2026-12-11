import { promises as fs } from 'node:fs';
import path from 'node:path';
import { createHmac, randomBytes, randomUUID, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { AppError } from './service.js';

const scrypt = promisify(scryptCb);
const b64 = (buf) => Buffer.from(buf).toString('base64url');

/* ---------- Secret de signature des sessions ---------- */
export async function loadSecret(dir, fromEnv) {
  if (fromEnv && fromEnv.length >= 16) return fromEnv;
  const file = path.join(dir, 'secret.key');
  try {
    return (await fs.readFile(file, 'utf8')).trim();
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  const secret = randomBytes(32).toString('hex');
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(file, secret, { mode: 0o600 });
  return secret;
}

/* ---------- Jetons de session (HMAC-SHA256, 30 jours) ---------- */
export function signToken(payload, secret, ttlSec = 30 * 24 * 3600) {
  const body = b64(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec }));
  const sig = b64(createHmac('sha256', secret).update(body).digest());
  return `${body}.${sig}`;
}

export function verifyToken(token, secret) {
  const [body, sig] = String(token).split('.');
  if (!body || !sig) return null;
  const expected = createHmac('sha256', secret).update(body).digest();
  const given = Buffer.from(sig, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    return p.exp > Date.now() / 1000 ? p : null;
  } catch {
    return null;
  }
}

/* ---------- Mots de passe (scrypt + sel aléatoire) ---------- */
async function hashPassword(pw) {
  const salt = randomBytes(16);
  const hash = await scrypt(pw, salt, 64);
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
}

async function checkPassword(pw, stored) {
  const [s, h] = stored.split(':');
  const hash = await scrypt(pw, Buffer.from(s, 'hex'), 64);
  const expected = Buffer.from(h, 'hex');
  return hash.length === expected.length && timingSafeEqual(hash, expected);
}

let dummy = null; // évite de révéler par le temps de réponse qu'un e-mail n'existe pas
const dummyHash = () => (dummy ??= hashPassword('mot-de-passe-factice'));

/**
 * Comptes clients, enregistrés dans server/data/accounts.json.
 * Avec dir = null : en mémoire seulement (tests).
 * Un compte garde la liste de ses références de déménagement (jamais déduite de l'e-mail,
 * car l'e-mail n'est pas vérifié à l'inscription).
 */
export class AccountStore {
  constructor(dir = null) {
    this.dir = dir;
    this.file = dir ? path.join(dir, 'accounts.json') : null;
    this.accounts = dir ? null : [];
    this.queue = Promise.resolve();
  }

  async #load() {
    if (this.accounts) return;
    try {
      this.accounts = JSON.parse(await fs.readFile(this.file, 'utf8'));
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
      this.accounts = [];
    }
  }

  async #save() {
    if (!this.file) return;
    await fs.mkdir(this.dir, { recursive: true });
    const tmp = this.file + '.tmp';
    await fs.writeFile(tmp, JSON.stringify(this.accounts, null, 2));
    await fs.rename(tmp, this.file);
  }

  #locked(fn) {
    const run = this.queue.then(async () => {
      await this.#load();
      return fn();
    });
    this.queue = run.catch(() => {});
    return run;
  }

  static view(a) {
    return { id: a.id, name: a.name, email: a.email, phone: a.phone || '' };
  }

  async create({ name, email, phone, password }) {
    const passwordHash = await hashPassword(password);
    return this.#locked(async () => {
      if (this.accounts.some((a) => a.email === email)) {
        throw new AppError(409, 'Un compte existe déjà avec cet e-mail. Connectez-vous.');
      }
      const acc = { id: randomUUID(), name, email, phone: phone || '', passwordHash, requests: [], createdAt: new Date().toISOString() };
      this.accounts.push(acc);
      await this.#save();
      return acc;
    });
  }

  async verifyLogin(email, password) {
    const acc = await this.#locked(() => this.accounts.find((a) => a.email === email) || null);
    const ok = await checkPassword(password, acc ? acc.passwordHash : await dummyHash());
    if (!acc || !ok) throw new AppError(401, 'E-mail ou mot de passe incorrect.');
    return acc;
  }

  findById(id) {
    return this.#locked(() => this.accounts.find((a) => a.id === id) || null);
  }

  addRequest(id, reference) {
    return this.#locked(async () => {
      const acc = this.accounts.find((a) => a.id === id);
      if (!acc) return;
      acc.requests = [reference, ...acc.requests.filter((r) => r !== reference)].slice(0, 50);
      await this.#save();
    });
  }
}
