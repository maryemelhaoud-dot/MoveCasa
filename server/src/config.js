import { config as loadEnv } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';

// .env à la racine du projet (movecasa/.env), sinon variables d'environnement du système
export const envFile = fileURLToPath(new URL('../../.env', import.meta.url));
export const envFound = existsSync(envFile);
loadEnv({ path: envFile });

const env = process.env;

export const config = {
  port: Number(env.PORT) || 4000,
  authSecret: env.AUTH_SECRET || '',
  corsOrigin: env.CORS_ORIGIN || 'http://localhost:5173',
  odoo: {
    url: (env.ODOO_URL || '').trim().replace(/\/+$/, ''),
    db: (env.ODOO_DB || '').trim(),
    login: (env.ODOO_LOGIN || '').trim(), // utilisé uniquement en mode jsonrpc
    apiKey: (env.ODOO_API_KEY || '').trim(),
    api: env.ODOO_API === 'jsonrpc' ? 'jsonrpc' : 'json2'
  },
  // Devis, confirmation de commande et facture dans Odoo (module Ventes). ODOO_SALES=off pour rester sur le CRM seul.
  sales: !/^(off|false|0|non)$/i.test(env.ODOO_SALES || ''),
  // Langue des nouveaux clients dans Odoo (ex. fr_FR) : facture en français. La langue doit être installée dans Odoo.
  partnerLang: (env.ODOO_PARTNER_LANG || '').trim(),
  // Noms des étapes du pipeline CRM Odoo (modifiables sans toucher au code)
  stages: {
    quoted: env.STAGE_QUOTED || 'Devis envoyé',
    confirmed: env.STAGE_CONFIRMED || 'Confirmé',
    enRoute: env.STAGE_EN_ROUTE || 'Équipe en route',
    loading: env.STAGE_LOADING || 'Chargement',
    delivered: env.STAGE_DELIVERED || 'Livré'
  }
};

// Sans ODOO_URL, l'application tourne en mode démo (Odoo simulé en mémoire).
export const isMock = !config.odoo.url;
