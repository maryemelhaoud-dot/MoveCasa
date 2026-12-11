import { randomInt } from 'node:crypto';
import { findItem } from './catalog.js';
import { computeQuote, normalize } from './pricing.js';

export const STAGE_KEYS = ['quoted', 'confirmed', 'enRoute', 'loading', 'delivered'];

export class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newReference = () => 'MC-' + Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
const toIso = (odooDate) => (odooDate ? String(odooDate).replace(' ', 'T') + 'Z' : null);

export const PRODUCT_NAME = 'Déménagement MoveCasa';

export function createService(odoo, stageNames, { sales = true, partnerLang = '' } = {}) {
  let stageCache = null; // { map, missing, at }
  let productId; // undefined = pas encore cherché, null = indisponible

  async function loadStages() {
    if (stageCache && Date.now() - stageCache.at < 30000) return stageCache;
    const rows = await odoo.searchRead('crm.stage', [], ['name', 'sequence'], { limit: 200, order: 'sequence asc' });
    const byName = new Map(rows.map((r) => [normalize(r.name), r.id]));
    const map = {};
    const missing = [];
    for (const key of STAGE_KEYS) {
      const id = byName.get(normalize(stageNames[key]));
      if (id) map[key] = id;
      else missing.push(stageNames[key]);
    }
    stageCache = { map, missing, byId: new Map(rows.map((r) => [r.id, r.name])), at: missing.length ? 0 : Date.now() };
    return stageCache;
  }

  async function stageId(key) {
    const { map, missing } = await loadStages();
    if (!map[key]) {
      throw new AppError(
        503,
        `Configuration Odoo incomplète : étape(s) CRM manquante(s) → ${missing.join(', ')}`
      );
    }
    return map[key];
  }

  // Toutes les étapes doivent exister dans Odoo avant d'accepter une demande,
  // sinon un dossier pourrait rester bloqué faute d'étape de destination.
  async function assertSetup() {
    const { missing } = await loadStages();
    if (missing.length) {
      throw new AppError(503, `Configuration Odoo incomplète : étape(s) CRM manquante(s) → ${missing.join(', ')}`);
    }
  }

  async function checkSetup() {
    const { missing } = await loadStages();
    let salesOk = false;
    let salesError = null;
    if (sales) {
      try {
        await odoo.searchRead('sale.order', [], ['name'], { limit: 1 });
        salesOk = true;
      } catch (e) {
        salesError = e.message;
      }
    }
    return { ok: missing.length === 0, missingStages: missing, sales: { enabled: sales, ok: salesOk, error: salesError } };
  }

  // ---------- Ventes : devis → commande → facture (module Ventes d'Odoo) ----------
  async function serviceProductId() {
    if (productId !== undefined) return productId;
    try {
      const found = await odoo.searchRead('product.product', [['name', '=', PRODUCT_NAME]], ['id'], { limit: 1 });
      productId = found.length
        ? found[0].id
        : await odoo.create('product.product', { name: PRODUCT_NAME, type: 'service', list_price: 0, sale_ok: true });
    } catch (e) {
      console.error('[odoo] produit de service non disponible (lignes sans article) :', e.message);
      productId = null;
    }
    return productId;
  }

  const placeLine = (title, p) =>
    `${title} : ${esc(p.address)}, ${esc(p.city)} (${p.floor === 0 ? 'rez-de-chaussée' : p.floor + 'e étage'}, ${p.elevator ? 'ascenseur' : 'sans ascenseur'})`;
  const quotationNote = (data) =>
    `<p>Déménagement prévu le ${esc(data.date)}<br/>${placeLine('Départ', data.from)}<br/>${placeLine('Arrivée', data.to)}</p>`;

  // Le champ des taxes d'une ligne s'appelle tax_id (Odoo 14-18) ou tax_ids (Odoo 19) : on essaie les deux,
  // puis sans (Odoo ajouterait alors la taxe par défaut). On retient celui qui marche.
  let taxField; // undefined = à découvrir
  async function createQuotation({ reference, partnerId, leadId, data, quote }) {
    const product = await serviceProductId();
    // Facture plus propre : l'arrondi / minimum de facturation est absorbé par la 1re ligne (le total reste identique)
    const adjust = quote.breakdown.filter((l) => l.label === 'Arrondi' || l.label === 'Minimum de facturation').reduce((t, l) => t + l.amount, 0);
    const billed = quote.breakdown
      .filter((l) => l.label !== 'Arrondi' && l.label !== 'Minimum de facturation')
      .map((l, i) => (i === 0 ? { ...l, amount: l.amount + adjust } : l));
    const lines = (tax) =>
      billed.map((l) => [
        0, 0, {
          ...(product ? { product_id: product } : {}),
          name: l.label, product_uom_qty: 1, price_unit: l.amount,
          ...(tax ? { [tax]: [[6, 0, []]] } : {}) // prix en DH TTC : aucune taxe ajoutée par-dessus
        }
      ]);
    const base = { partner_id: partnerId, client_order_ref: reference, origin: reference, note: quotationNote(data) };
    const taxOptions = taxField === undefined ? ['tax_ids', 'tax_id', null] : [taxField];
    let lastError;
    for (const tax of taxOptions) {
      for (const link of [{ opportunity_id: leadId }, {}]) { // sans le lien CRM si ce champ n'existe pas
        try {
          const id = await odoo.create('sale.order', { ...base, ...link, order_line: lines(tax) });
          taxField = tax;
          return id;
        } catch (e) {
          lastError = e;
        }
      }
    }
    throw lastError;
  }

  const findOrder = async (reference) =>
    (await odoo.searchRead('sale.order', [['client_order_ref', '=', reference]], ['name', 'state', 'invoice_status', 'invoice_ids'], { limit: 1 }))[0] || null;

  async function confirmOrder(reference) {
    const order = await findOrder(reference);
    if (order && (order.state === 'draft' || order.state === 'sent')) {
      await odoo.call('sale.order', 'action_confirm', [order.id]);
      return true;
    }
    return false;
  }

  async function invoiceOrder(reference) {
    const order = await findOrder(reference);
    if (!order || order.state !== 'sale' || order.invoice_status !== 'to invoice') return false;
    const wizard = await odoo.create(
      'sale.advance.payment.inv',
      { advance_payment_method: 'delivered' },
      { active_model: 'sale.order', active_ids: [order.id], active_id: order.id }
    );
    await odoo.call('sale.advance.payment.inv', 'create_invoices', [wizard], {
      active_model: 'sale.order', active_ids: [order.id], active_id: order.id
    });
    const after = await findOrder(reference);
    if (after?.invoice_ids?.length) await odoo.call('account.move', 'action_post', after.invoice_ids); // valide la facture
    return true;
  }

  /**
   * Rattrape l'état des commandes d'après le pipeline CRM (idempotent) :
   * dossier « Confirmé » ou plus → devis confirmé ; « Livré » → facture générée.
   * Couvre aussi les cartes déplacées à la main dans Odoo par l'équipe.
   */
  async function reconcile() {
    if (!sales) return { confirmed: 0, invoiced: 0 };
    const { map } = await loadStages();
    const ids = ['confirmed', 'enRoute', 'loading', 'delivered'].map((k) => map[k]).filter(Boolean);
    if (!ids.length) return { confirmed: 0, invoiced: 0 };
    const domain = [['stage_id', 'in', ids], ['name', 'ilike', '[MC-']];
    const leads = await odoo.searchRead('crm.lead', domain, ['name', 'stage_id'], { limit: 200 });
    let confirmed = 0;
    let invoiced = 0;
    for (const lead of leads) {
      const ref = /^\[(MC-[A-Z0-9]{6})\]/.exec(lead.name)?.[1];
      if (!ref) continue;
      try {
        if (await confirmOrder(ref)) confirmed++;
        if (stageIndex(lead) === 4 && (await invoiceOrder(ref))) invoiced++;
      } catch (e) {
        console.error(`[odoo] synchronisation ${ref} :`, e.message);
      }
    }
    return { confirmed, invoiced };
  }

  async function upsertPartner({ email, name, phone }) {
    const found = await odoo.searchRead('res.partner', [['email', '=ilike', email]], ['id', 'name'], { limit: 1 });
    if (found.length) return found[0].id;
    return odoo.create('res.partner', { name: name || email, email, phone: phone || false, ...(partnerLang ? { lang: partnerLang } : {}) });
  }

  function buildDescription(data, quote, labels, custom) {
    const place = (title, p) =>
      `<li><b>${title} :</b> ${esc(p.address)}, ${esc(p.city)} — ` +
      `${p.floor === 0 ? 'rez-de-chaussée' : p.floor + 'e étage'}, ${p.elevator ? 'ascenseur' : 'sans ascenseur'}</li>`;
    return (
      `<p><b>Demande MoveCasa</b></p><ul>` +
      `<li><b>Date souhaitée :</b> ${esc(data.date)}</li>` +
      place('Départ', data.from) +
      place('Arrivée', data.to) +
      `<li><b>Éléments :</b> ${labels.length ? labels.map(esc).join(', ') : '—'}</li>` +
      (custom.length ? `<li><b>Objets saisis par le client (à vérifier) :</b> ${custom.map(esc).join(' ; ')}</li>` : '') +
      `<li><b>Estimation :</b> ${quote.volume} m³, ${quote.movers} déménageurs, ${esc(quote.truck)}, ` +
      `${quote.distanceKm} km${quote.approximate ? ' (distance approximative)' : ''}</li>` +
      `<li><b>Prix proposé :</b> ${quote.price} DH TTC</li></ul>`
    );
  }

  async function createRequest(data) {
    const items = [...new Set(data.items)];
    const unknown = items.filter((id) => !findItem(id));
    if (unknown.length) throw new AppError(400, `Élément inconnu : ${unknown.join(', ')}`);
    const labels = items.map((id) => findItem(id).label);
    const custom = data.customItems || [];

    await assertSetup();
    const quote = computeQuote({ itemIds: items, customCount: custom.length, from: data.from, to: data.to });
    const reference = newReference();
    const partnerId = await upsertPartner(data);
    const quotedStage = await stageId('quoted');

    const leadId = await odoo.create('crm.lead', {
      name: `[${reference}] ${data.from.city} → ${data.to.city}`,
      type: 'opportunity',
      partner_id: partnerId,
      contact_name: data.name || data.email,
      email_from: data.email,
      phone: data.phone || false,
      expected_revenue: quote.price,
      date_deadline: data.date,
      stage_id: quotedStage,
      description: buildDescription(data, quote, labels, custom)
    });

    // Le devis Odoo est un plus : s'il échoue (module Ventes absent, droits...), l'opportunité CRM reste créée.
    if (sales) {
      try {
        await createQuotation({ reference, partnerId, leadId, data, quote });
      } catch (e) {
        console.error(`[odoo] devis non créé pour ${reference} :`, e.message);
      }
    }

    return { reference, email: data.email, date: data.date, from: data.from.city, to: data.to.city, ...quote };
  }

  async function findLead(reference, email) {
    await loadStages();
    const rows = await odoo.searchRead(
      'crm.lead',
      [['name', 'ilike', `[${reference}]`]],
      ['name', 'email_from', 'stage_id', 'expected_revenue', 'date_deadline', 'date_last_stage_update', 'user_id', 'tag_ids'],
      { limit: 5 }
    );
    const lead = rows.find(
      (r) => r.name.startsWith(`[${reference}]`) && String(r.email_from || '').toLowerCase() === email
    );
    // Même message si la référence n'existe pas ou si l'e-mail ne correspond pas
    if (!lead) throw new AppError(404, 'Aucun déménagement trouvé avec cette référence et cet e-mail.');
    return lead;
  }

  // Odoo renvoie normalement [id, nom] ; on accepte aussi un id seul
  const stageName = (lead) =>
    Array.isArray(lead.stage_id) ? lead.stage_id[1] : stageCache?.byId?.get(lead.stage_id) || '';

  const stageIndex = (lead) => {
    const name = stageName(lead);
    return STAGE_KEYS.findIndex((k) => normalize(stageNames[k]) === normalize(name));
  };

  function present(lead, reference) {
    const route = lead.name.replace(/^\[[^\]]+\]\s*/, '');
    const [from, to] = route.split(' → ');
    return {
      reference,
      email: lead.email_from || '',
      from: from || '',
      to: to || '',
      date: lead.date_deadline || null,
      price: lead.expected_revenue || 0,
      stage: stageName(lead) || null,
      stageIndex: stageIndex(lead), // 0 = devis, 1 = confirmé, ... 4 = livré, -1 = autre étape Odoo
      updatedAt: toIso(lead.date_last_stage_update)
    };
  }

  async function confirmRequest(reference, email) {
    const lead = await findLead(reference, email);
    if (stageIndex(lead) < 1) {
      await odoo.write('crm.lead', [lead.id], { stage_id: await stageId('confirmed') });
    }
    if (sales) {
      try {
        await confirmOrder(reference);
      } catch (e) {
        console.error(`[odoo] commande non confirmée pour ${reference} :`, e.message);
      }
    }
    return tracking(reference, email);
  }

  /**
   * Équipe affectée (affichée au client dès « Équipe en route ») :
   * - chef d'équipe = le « Salesperson » de la carte CRM (nom + téléphone de son profil)
   * - camion = les étiquettes (Tags) de la carte, ex. « Camion 20 m³ - 12345-A-6 »
   * Le compte administrateur par défaut n'est jamais affiché.
   */
  async function teamOf(lead) {
    try {
      const uid = Array.isArray(lead.user_id) ? lead.user_id[0] : lead.user_id;
      let chief = null;
      if (uid) {
        let users;
        try {
          users = await odoo.searchRead('res.users', [['id', '=', uid]], ['name', 'phone'], { limit: 1 });
        } catch {
          users = await odoo.searchRead('res.users', [['id', '=', uid]], ['name'], { limit: 1 });
        }
        const u = users[0];
        if (u && !/^(admin|administrator|administrateur)$/i.test(String(u.name).trim())) {
          chief = { name: u.name, phone: u.phone || '' };
        }
      }
      const tagIds = Array.isArray(lead.tag_ids) ? lead.tag_ids : [];
      const tags = tagIds.length ? await odoo.searchRead('crm.tag', [['id', 'in', tagIds]], ['name'], { limit: 10 }) : [];
      const truck = tags.map((t) => t.name).join(', ');
      return chief || truck ? { chief, truck } : null;
    } catch (e) {
      console.error('[odoo] équipe non lue :', e.message);
      return null;
    }
  }

  async function tracking(reference, email) {
    const lead = await findLead(reference, email);
    const out = present(lead, reference);
    if (out.stageIndex >= 2) out.team = await teamOf(lead);
    return out;
  }

  // Liste (pour un compte connecté) des dossiers dont il possède la référence
  async function listByReferences(refs) {
    await loadStages();
    const rows = await Promise.all(
      refs.slice(0, 20).map(async (ref) => {
        const found = await odoo.searchRead(
          'crm.lead',
          [['name', 'ilike', `[${ref}]`]],
          ['name', 'email_from', 'stage_id', 'expected_revenue', 'date_deadline', 'date_last_stage_update'],
          { limit: 5 }
        );
        const lead = found.find((r) => r.name.startsWith(`[${ref}]`));
        return lead ? present(lead, ref) : null;
      })
    );
    return rows.filter(Boolean);
  }

  // Mode démo uniquement : fait avancer le dossier d'une étape
  async function advance(reference) {
    await loadStages();
    const rows = await odoo.searchRead('crm.lead', [['name', 'ilike', `[${reference}]`]], ['name', 'stage_id', 'email_from'], { limit: 1 });
    if (!rows.length) throw new AppError(404, 'Dossier introuvable');
    const next = Math.min(Math.max(stageIndex(rows[0]), 0) + 1, STAGE_KEYS.length - 1);
    await odoo.write('crm.lead', [rows[0].id], { stage_id: await stageId(STAGE_KEYS[next]) });
    return { reference, stageIndex: next };
  }

  return { createRequest, confirmRequest, tracking, checkSetup, advance, listByReferences, upsertPartner, reconcile };
}
