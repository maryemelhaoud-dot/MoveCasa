import { config, envFile, envFound, isMock } from './config.js';
import { OdooClient } from './odoo.js';
import { MockOdoo } from './mockOdoo.js';
import { createService } from './service.js';
import { createApp } from './app.js';
import { AccountStore, loadSecret } from './auth.js';
import { fileURLToPath } from 'node:url';

const odoo = isMock ? new MockOdoo() : new OdooClient(config.odoo);
const service = createService(odoo, config.stages, { sales: config.sales, partnerLang: config.partnerLang });
const dataDir = fileURLToPath(new URL('../data', import.meta.url));
const accounts = new AccountStore(dataDir);
const secret = await loadSecret(dataDir, config.authSecret);
const app = createApp({ service, accounts, secret, mode: isMock ? 'mock' : 'odoo', corsOrigin: config.corsOrigin });

// Toutes les minutes : confirme les commandes et génère les factures d'après le pipeline CRM
function startSync() {
  if (!config.sales) return;
  const run = () => service.reconcile().then((r) => (r.confirmed || r.invoiced) && console.log('[odoo] synchro :', r)).catch((e) => console.error('[odoo] synchro :', e.message));
  run();
  setInterval(run, 60_000).unref();
}

app.listen(config.port, async () => {
  console.log(`MoveCasa API : http://localhost:${config.port}`);
  if (isMock) {
    console.log(
      envFound
        ? 'Fichier .env trouvé, mais ODOO_URL y est vide : renseignez-le (ex. ODOO_URL=http://localhost:8069).'
        : `Fichier .env INTROUVABLE. Il doit s'appeler exactement ".env" et se trouver ici : ${envFile}`
    );
    startSync();
    console.log('Mode DÉMO : Odoo est simulé en mémoire (renseignez ODOO_URL dans .env pour le connecter).');
    return;
  }
  console.log(`Odoo : ${config.odoo.url} (API ${config.odoo.api}, base "${config.odoo.db}")`);
  try {
    const s = await service.checkSetup();
    console.log(s.ok ? 'Odoo : connexion OK, étapes CRM trouvées.' : `Odoo : étapes CRM manquantes → ${s.missingStages.join(', ')}`);
    if (config.sales) console.log(s.sales.ok ? 'Odoo : module Ventes OK (devis, commande, facture).' : `Odoo : module Ventes inaccessible (${s.sales.error}) → installez l'application Ventes ou mettez ODOO_SALES=off`);
    startSync();
  } catch (e) {
    console.error('Odoo : connexion impossible →', e.message);
  }
});
