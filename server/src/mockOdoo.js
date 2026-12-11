/**
 * Odoo simulé en mémoire (mode démo / tests). Même interface que OdooClient.
 */
const nowOdoo = () => new Date().toISOString().slice(0, 19).replace('T', ' ');

export class MockOdoo {
  constructor() {
    this.stages = ['Nouveau', 'Devis envoyé', 'Confirmé', 'Équipe en route', 'Chargement', 'Livré'].map(
      (name, i) => ({ id: i + 1, name, sequence: i + 1 })
    );
    this.tables = {
      'crm.stage': this.stages, 'res.partner': [], 'crm.lead': [],
      'product.product': [], 'sale.order': [], 'sale.advance.payment.inv': [], 'account.move': []
    };
    this.seq = {};
  }

  async create(model, vals, context) {
    this.tables[model] ??= [];
    const id = (this.seq[model] = (this.seq[model] || 0) + 1);
    const rec = { id, ...vals };
    if (model === 'sale.order') {
      rec.name = `S${String(id).padStart(5, '0')}`;
      rec.state = 'draft';
      rec.invoice_status = 'no';
      rec.invoice_ids = [];
      rec.amount_total = (vals.order_line || []).reduce((t, [, , l]) => t + (l.price_unit || 0) * (l.product_uom_qty ?? 1), 0);
    }
    if (model === 'sale.advance.payment.inv') rec.context = context || {};
    if (model === 'crm.lead') {
      rec.create_date = nowOdoo();
      rec.date_last_stage_update = nowOdoo();
    }
    this.tables[model].push(rec);
    return id;
  }

  #match(rec, domain) {
    return domain.every(([field, op, value]) => {
      const v = rec[field];
      const s = String(v ?? '').toLowerCase();
      switch (op) {
        case '=': return v === value;
        case '=ilike': return s === String(value).toLowerCase();
        case 'ilike': return s.includes(String(value).toLowerCase());
        case 'in': return value.includes(v);
        default: throw new Error(`Opérateur non géré en mode démo : ${op}`);
      }
    });
  }

  #present(model, rec, fields) {
    const out = { id: rec.id };
    for (const f of fields) {
      if (model === 'crm.lead' && f === 'stage_id') {
        const st = this.stages.find((s) => s.id === rec.stage_id);
        out.stage_id = st ? [st.id, st.name] : false;
      } else {
        out[f] = rec[f] ?? false;
      }
    }
    return out;
  }

  async searchRead(model, domain, fields, { limit = 80 } = {}) {
    let rows = this.tables[model].filter((r) => this.#match(r, domain));
    if (model === 'crm.stage') rows = [...rows].sort((a, b) => a.sequence - b.sequence);
    return rows.slice(0, limit).map((r) => this.#present(model, r, fields));
  }

  async write(model, ids, vals) {
    for (const rec of this.tables[model].filter((r) => ids.includes(r.id))) {
      if (model === 'crm.lead' && 'stage_id' in vals && vals.stage_id !== rec.stage_id) {
        rec.date_last_stage_update = nowOdoo();
      }
      Object.assign(rec, vals);
    }
    return true;
  }

  /** Méthodes Odoo simulées : confirmation du devis, création et validation de la facture. */
  async call(model, method, ids, context) {
    const recs = (this.tables[model] || []).filter((r) => ids.includes(r.id));
    if (model === 'sale.order' && method === 'action_confirm') {
      for (const o of recs) {
        if (o.state === 'draft' || o.state === 'sent') Object.assign(o, { state: 'sale', invoice_status: 'to invoice' });
      }
      return true;
    }
    if (model === 'sale.advance.payment.inv' && method === 'create_invoices') {
      for (const wiz of recs) {
        for (const orderId of wiz.context.active_ids || []) {
          const order = this.tables['sale.order'].find((o) => o.id === orderId);
          if (!order || order.state !== 'sale') throw new Error('Commande non confirmée');
          const moveId = await this.create('account.move', {
            move_type: 'out_invoice', state: 'draft', invoice_origin: order.name, partner_id: order.partner_id,
            amount_total: order.amount_total
          });
          order.invoice_ids = [...order.invoice_ids, moveId];
          order.invoice_status = 'invoiced';
        }
      }
      return true;
    }
    if (model === 'account.move' && method === 'action_post') {
      for (const m of recs) m.state = 'posted';
      return true;
    }
    throw new Error(`Méthode non gérée en mode démo : ${model}.${method}`);
  }
}
