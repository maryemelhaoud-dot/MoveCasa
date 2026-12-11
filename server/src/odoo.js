export class OdooError extends Error {
  constructor(message) {
    super(message);
    this.name = 'OdooError';
  }
}

/**
 * Client Odoo minimal. Deux modes :
 *  - json2    : API externe JSON-2 d'Odoo 19+ (clé API en Bearer)
 *  - jsonrpc  : /jsonrpc (Odoo 14 à 19), authentification login + clé API
 * La clé API reste côté serveur : elle n'est jamais envoyée au navigateur.
 */
export class OdooClient {
  constructor({ url, db, login, apiKey, api }) {
    Object.assign(this, { url, db, login, apiKey, api });
    this.uid = null;
  }

  async #post(path, body, headers = {}) {
    let res;
    try {
      res = await fetch(this.url + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15000)
      });
    } catch (e) {
      throw new OdooError(`Odoo injoignable (${this.url}) : ${e.message}`);
    }
    const text = await res.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {
      /* réponse non JSON */
    }
    if (!res.ok) {
      const msg = data?.message || data?.error?.data?.message || data?.error?.message || text.slice(0, 200);
      throw new OdooError(`Odoo HTTP ${res.status} sur ${path} : ${msg}`);
    }
    return data;
  }

  // ---------- JSON-2 ----------
  async #json2(model, method, params) {
    const headers = { Authorization: `bearer ${this.apiKey}` };
    if (this.db) headers['X-Odoo-Database'] = this.db;
    return this.#post(`/json/2/${model}/${method}`, params, headers);
  }

  // ---------- JSON-RPC ----------
  async #rpc(service, method, args) {
    const data = await this.#post('/jsonrpc', {
      jsonrpc: '2.0',
      method: 'call',
      params: { service, method, args },
      id: Date.now()
    });
    if (data?.error) {
      throw new OdooError(data.error.data?.message || data.error.message || 'Erreur Odoo');
    }
    return data?.result;
  }

  async #authenticate() {
    if (this.uid) return this.uid;
    const uid = await this.#rpc('common', 'authenticate', [this.db, this.login, this.apiKey, {}]);
    if (!uid) throw new OdooError('Authentification Odoo refusée (base, login ou clé API incorrects)');
    this.uid = uid;
    return uid;
  }

  async #exec(model, method, args, kwargs = {}) {
    const uid = await this.#authenticate();
    return this.#rpc('object', 'execute_kw', [this.db, uid, this.apiKey, model, method, args, kwargs]);
  }

  // ---------- API commune ----------
  async create(model, vals, context) {
    if (this.api === 'json2') {
      const params = { vals_list: [vals] };
      if (context) params.context = context;
      const ids = await this.#json2(model, 'create', params);
      return Array.isArray(ids) ? ids[0] : ids;
    }
    return this.#exec(model, 'create', [vals], context ? { context } : {});
  }

  /** Appelle une méthode publique d'un modèle sur des enregistrements (ex. sale.order / action_confirm). */
  async call(model, method, ids, context) {
    if (this.api === 'json2') {
      const params = { ids };
      if (context) params.context = context;
      return this.#json2(model, method, params);
    }
    return this.#exec(model, method, [ids], context ? { context } : {});
  }

  async searchRead(model, domain, fields, { limit = 80, order } = {}) {
    if (this.api === 'json2') {
      const params = { domain, fields, limit };
      if (order) params.order = order;
      return this.#json2(model, 'search_read', params);
    }
    const kwargs = { fields, limit };
    if (order) kwargs.order = order;
    return this.#exec(model, 'search_read', [domain], kwargs);
  }

  async write(model, ids, vals) {
    if (this.api === 'json2') return this.#json2(model, 'write', { ids, vals });
    return this.#exec(model, 'write', [ids, vals]);
  }
}
