import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, CalendarDays, Check, CheckCircle2, ChevronDown, Headset, Mail,
  MapPin, Package, PhoneCall, ShieldCheck, Star, Timer, Truck, User, Users, X, Zap
} from 'lucide-react';
import { api } from './api.js';
import { useApp } from './store.jsx';
import { ItemIcon } from './components.jsx';
import { BIG_ITEMS, CITIES, findCityName, EMAIL_RE, FAQ, FLOORS, ROOMS, fmtDate, fmtDateTime, labelOf, todayStr } from './data.js';

const Err = ({ children }) => (children ? <p className="field-err" role="alert">{children}</p> : null);

/* ------------------------------------------------------------------ Accueil */
export function Home() {
  const { booking, patch, patchPlace, user, go } = useApp();
  const [err, setErr] = useState({});
  const email = booking.email || user?.email || '';

  const submit = (e) => {
    e.preventDefault();
    const er = {};
    if (!findCityName(booking.from.city)) er.from = 'Choisissez une ville du Maroc dans la liste';
    if (!findCityName(booking.to.city)) er.to = 'Choisissez une ville du Maroc dans la liste';
    if (!booking.date) er.date = 'Choisissez une date';
    else if (booking.date < todayStr()) er.date = 'La date ne peut pas être passée';
    if (!EMAIL_RE.test(email.trim())) er.email = 'Entrez un e-mail valide';
    setErr(er);
    if (Object.keys(er).length) return;
    patch({ email: email.trim().toLowerCase() });
    go('/biens');
  };

  const row = (icon, label, key, input) => (
    <div className="qf-row">
      <label htmlFor={'qf-' + key}>{icon}<span>{label}</span></label>
      <div>{input}<Err>{err[key]}</Err></div>
    </div>
  );

  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <h1>Déménager <br />sans <em>stress.</em></h1>
          <p className="lead">
            Avec MoveCasa, obtenez un prix immédiat, planifiez votre déménagement et suivez-le en temps réel.
          </p>
          <form className="quick-form card" onSubmit={submit} noValidate>
            {row(<MapPin size={18} />, 'Ville de départ', 'from',
              <input id="qf-from" list="cities" placeholder="Ex : El Jadida" value={booking.from.city} autoComplete="off"
                onChange={(e) => patchPlace('from', { city: e.target.value })} />)}
            {row(<MapPin size={18} />, 'Ville d’arrivée', 'to',
              <input id="qf-to" list="cities" placeholder="Ex : Casablanca" value={booking.to.city} autoComplete="off"
                onChange={(e) => patchPlace('to', { city: e.target.value })} />)}
            {row(<CalendarDays size={18} />, 'Date souhaitée', 'date',
              <input id="qf-date" type="date" min={todayStr()} value={booking.date} onChange={(e) => patch({ date: e.target.value })} />)}
            {row(<Mail size={18} />, 'Votre e-mail', 'email',
              <input id="qf-email" type="email" placeholder="exemple@email.com" value={email} autoComplete="email"
                onChange={(e) => patch({ email: e.target.value })} />)}
            <button type="submit" className="btn btn-orange btn-block"><Zap size={17} /> Obtenir mon prix <ArrowRight size={17} /></button>
          </form>
          <datalist id="cities">{CITIES.map((c) => <option key={c} value={c} />)}</datalist>
        </div>
        <div className="hero-media" role="img" aria-label="Camion MoveCasa devant un immeuble, cartons empilés au premier plan" />
      </section>

      <section className="features" aria-label="Nos engagements">
        <div><Timer size={34} /><p>Prix immédiat<br />en 2 min</p></div>
        <div><ShieldCheck size={34} /><p>Équipe professionnelle<br />et assurée</p></div>
        <div><MapPin size={34} /><p>Suivi en temps réel<br />de votre déménagement</p></div>
        <div><Headset size={34} /><p>Une équipe à votre<br />écoute <b className="orange">7j/7</b></p></div>
      </section>

      <section id="how" className="how">
        <h2>Comment ça marche ?</h2>
        <p className="muted">En 4 étapes simples</p>
        <ol>
          <li><span className="num">1</span><h3>Choisissez ce que vous déménagez</h3><p>Pièces et gros objets</p></li>
          <li><span className="num">2</span><h3>Indiquez vos adresses et la date</h3><p>Départ, arrivée, étage…</p></li>
          <li><span className="num">3</span><h3>Recevez votre prix tout de suite</h3><p>Avec votre équipe et camion</p></li>
          <li><span className="num">4</span><h3>Suivez votre déménagement</h3><p>En temps réel</p></li>
        </ol>
      </section>

      <section className="banner">
        <div className="banner-img" style={{ backgroundImage: 'url(/img/couple.jpg)' }} role="img" aria-label="Couple souriant tenant un carton" />
        <div className="banner-text">
          <h2>Un déménagement<br />simple, rapide et serein !</h2>
          <button type="button" className="btn btn-orange" onClick={() => go('/biens')}>Commencer maintenant <ArrowRight size={16} /></button>
        </div>
        <div className="banner-rate">
          <div className="stars" aria-label="Note de 4,8 sur 5">
            {[0, 1, 2, 3, 4].map((i) => <Star key={i} size={26} fill={i < 4 ? '#ffb400' : 'none'} stroke="#ffb400" />)}
          </div>
          <strong>4,8/5</strong>
          <span>+10 000 clients satisfaits</span>
        </div>
      </section>

      <Faq />
    </>
  );
}

function Faq() {
  const [open, setOpen] = useState(0);
  return (
    <section id="faq" className="faq">
      <h2>Questions fréquentes</h2>
      {FAQ.map(([q, a], i) => (
        <div key={q} className={'faq-item' + (open === i ? ' open' : '')}>
          <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
            {q}<ChevronDown size={18} />
          </button>
          {open === i && <p>{a}</p>}
        </div>
      ))}
    </section>
  );
}

/* ------------------------------------------------------- Étape 1 : les biens */
export function Select() {
  const { booking, patch, go } = useApp();
  const [tab, setTab] = useState('rooms');
  const [text, setText] = useState('');
  const [customErr, setCustomErr] = useState('');
  const sel = booking.items;
  const custom = booking.custom || [];
  const total = sel.length + custom.length;
  const toggle = (id) => patch({ items: sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id] });
  const iconOf = (id) => BIG_ITEMS.find((b) => b.id === id)?.icon;

  const addCustom = (e) => {
    e.preventDefault();
    const v = text.trim().replace(/\s+/g, ' ');
    if (v.length < 2) return setCustomErr('Décrivez l’objet en quelques mots (2 caractères minimum).');
    if (v.length > 80) return setCustomErr('Description trop longue (80 caractères maximum).');
    if (custom.length >= 10) return setCustomErr('10 objets personnalisés maximum.');
    if (custom.some((c) => c.toLowerCase() === v.toLowerCase())) return setCustomErr('Cet objet est déjà dans la liste.');
    patch({ custom: [...custom, v] });
    setText('');
    setCustomErr('');
  };

  return (
    <div className="flow">
      <div className="split">
        <section className="card pad">
          <h1 className="flow-title">Sélectionnez vos biens</h1>
          <p className="muted">Cliquez sur les pièces et objets à déménager</p>
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'rooms'} className={tab === 'rooms' ? 'on' : ''} onClick={() => setTab('rooms')}>Pièces</button>
            <button role="tab" aria-selected={tab === 'big'} className={tab === 'big' ? 'on' : ''} onClick={() => setTab('big')}>Gros objets</button>
          </div>
          <div className="grid3">
            {(tab === 'rooms' ? ROOMS : BIG_ITEMS).map((it) => {
              const on = sel.includes(it.id);
              return (
                <button key={it.id} type="button" className={'tile' + (on ? ' on' : '')} aria-pressed={on} onClick={() => toggle(it.id)}>
                  <img src={it.img} alt="" loading="lazy" />
                  {on && <span className="badge"><Check size={13} strokeWidth={3} /></span>}
                  <span className="tile-label">{it.label}</span>
                </button>
              );
            })}
          </div>

          <div className="custom">
            <h2>Un objet qui n’est pas dans la liste ?</h2>
            <form onSubmit={addCustom} className="custom-add">
              <input value={text} maxLength={80} placeholder="Ex : aquarium, vélo, 10 cartons de livres…" aria-label="Décrire un objet à déménager"
                onChange={(e) => { setText(e.target.value); setCustomErr(''); }} />
              <button type="submit" className="btn btn-light">Ajouter</button>
            </form>
            <Err>{customErr}</Err>
            <p className="muted small">Chaque objet ajouté est compté pour 1 m³ dans l’estimation. Notre équipe le vérifiera avec vous.</p>
          </div>
        </section>

        <aside className="card pad selection" aria-label="Votre sélection">
          <h2>Votre sélection</h2>
          {total === 0 ? (
            <p className="muted empty">Aucun élément pour l’instant. Cliquez sur une pièce pour l’ajouter.</p>
          ) : (
            <ul>
              {sel.map((id) => (
                <li key={id}>
                  <span className="sel-ico">{iconOf(id) ? <ItemIcon name={iconOf(id)} size={18} /> : <Truck size={18} />}</span>
                  <span>{labelOf(id)}</span>
                  <button type="button" aria-label={`Retirer ${labelOf(id)}`} onClick={() => toggle(id)}><X size={15} /></button>
                </li>
              ))}
              {custom.map((c) => (
                <li key={c}>
                  <span className="sel-ico"><Package size={18} /></span>
                  <span className="custom-label">{c}</span>
                  <button type="button" aria-label={`Retirer ${c}`} onClick={() => patch({ custom: custom.filter((x) => x !== c) })}><X size={15} /></button>
                </li>
              ))}
            </ul>
          )}
          <div className="sel-foot">
            <span>Total : <b>{total} élément{total > 1 ? 's' : ''}</b></span>
            {total > 0 && <button type="button" className="link" onClick={() => patch({ items: [], custom: [] })}>Tout effacer</button>}
          </div>
        </aside>
      </div>
      <div className="actions">
        <button type="button" className="btn btn-light" onClick={() => go('/')}><ArrowLeft size={16} /> Retour</button>
        <button type="button" className="btn btn-orange" disabled={total === 0} onClick={() => go('/infos')}>Continuer <ArrowRight size={16} /></button>
      </div>
    </div>
  );
}

/* --------------------------------------------------- Étape 2 : les adresses */
function PlaceFields({ which, title, errs }) {
  const { booking, patchPlace } = useApp();
  const p = booking[which];
  return (
    <fieldset className="place">
      <legend>{title}</legend>
      <label>Ville
        <div className="with-icon"><MapPin size={16} />
          <input list="cities2" value={p.city} placeholder={which === 'from' ? 'Ex : El Jadida' : 'Ex : Casablanca'} autoComplete="off"
            onChange={(e) => patchPlace(which, { city: e.target.value })} />
        </div>
        <Err>{errs[which + 'City']}</Err>
      </label>
      <label>Adresse {which === 'from' ? 'de départ' : 'd’arrivée'}
        <div className="with-icon"><MapPin size={16} />
          <input value={p.address} maxLength={200} placeholder="Numéro, rue, code postal" autoComplete="street-address"
            onChange={(e) => patchPlace(which, { address: e.target.value })} />
        </div>
        <Err>{errs[which + 'Address']}</Err>
      </label>
      <label>Étage
        <select value={p.floor} onChange={(e) => patchPlace(which, { floor: Number(e.target.value) })}>
          {FLOORS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
        </select>
      </label>
      <label className="check">
        <input type="checkbox" checked={p.elevator} onChange={(e) => patchPlace(which, { elevator: e.target.checked })} />
        Ascenseur disponible
      </label>
    </fieldset>
  );
}

export function Infos() {
  const { booking, patch, user, go, setQuote, setLast } = useApp();
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const email = booking.email || user?.email || '';
  const count = booking.items.length + (booking.custom || []).length;

  useEffect(() => {
    if (count === 0) go('/biens');
  }, [count, go]);

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    const { from, to } = booking;
    if (!findCityName(from.city)) er.fromCity = 'Choisissez une ville du Maroc dans la liste';
    if (!findCityName(to.city)) er.toCity = 'Choisissez une ville du Maroc dans la liste';
    if (from.address.trim().length < 5) er.fromAddress = 'Adresse trop courte';
    if (to.address.trim().length < 5) er.toAddress = 'Adresse trop courte';
    if (!booking.date) er.date = 'Choisissez une date';
    else if (booking.date < todayStr()) er.date = 'La date ne peut pas être passée';
    if (!EMAIL_RE.test(email.trim())) er.email = 'Entrez un e-mail valide';
    setErrs(er);
    setError('');
    if (Object.keys(er).length) return;

    setBusy(true);
    try {
      const q = await api('/requests', {
        items: booking.items,
        customItems: booking.custom || [],
        from: { ...from, city: findCityName(from.city), address: from.address.trim() },
        to: { ...to, city: findCityName(to.city), address: to.address.trim() },
        date: booking.date,
        email: email.trim().toLowerCase()
      });
      setQuote(q);
      setLast({ reference: q.reference, email: q.email });
      go('/devis');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="flow" onSubmit={submit} noValidate>
      <section className="card pad">
        <h1 className="flow-title">Vos informations</h1>
        <p className="muted">Indiquez vos adresses et la date de votre déménagement</p>
        <div className="two">
          <PlaceFields which="from" title="Départ" errs={errs} />
          <PlaceFields which="to" title="Arrivée" errs={errs} />
        </div>
        <datalist id="cities2">{CITIES.map((c) => <option key={c} value={c} />)}</datalist>
        <div className="two">
          <label>Date souhaitée
            <div className="with-icon"><CalendarDays size={16} />
              <input type="date" min={todayStr()} value={booking.date} onChange={(e) => patch({ date: e.target.value })} />
            </div>
            <Err>{errs.date}</Err>
          </label>
          <label>Votre e-mail
            <div className="with-icon"><Mail size={16} />
              <input type="email" value={email} placeholder="exemple@email.com" autoComplete="email" onChange={(e) => patch({ email: e.target.value })} />
            </div>
            <Err>{errs.email}</Err>
          </label>
        </div>
        {error && <p className="banner-err" role="alert">{error}</p>}
      </section>
      <div className="actions">
        <button type="button" className="btn btn-light" onClick={() => go('/biens')}><ArrowLeft size={16} /> Retour</button>
        <button type="submit" className="btn btn-orange" disabled={busy}>{busy ? 'Calcul en cours…' : <>Obtenir mon devis <ArrowRight size={16} /></>}</button>
      </div>
    </form>
  );
}

/* ---------------------------------------------------------- Étape 3 : devis */
export function Quote() {
  const { quote, go, reset } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!quote) go('/');
  }, [quote, go]);
  if (!quote) return null;

  const confirm = async () => {
    setBusy(true);
    setError('');
    try {
      await api('/requests/confirm', { reference: quote.reference, email: quote.email });
      go('/suivi');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flow narrow">
      <section className="card pad quote">
        <div className="quote-main">
          <h1 className="ok-title"><CheckCircle2 size={34} color="#22b573" /> Votre devis est prêt !</h1>
          <p className="price">{quote.price.toLocaleString('fr-FR')} <small>DH TTC</small></p>
          <ul className="facts">
            <li><Users size={17} /> {quote.movers} déménageurs</li>
            <li><Truck size={17} /> {quote.truck}</li>
            <li><MapPin size={17} /> {quote.from} → {quote.to} · {fmtDate(quote.date)}</li>
          </ul>
          {quote.customCount > 0 && (
            <p className="note">{quote.customCount} objet{quote.customCount > 1 ? 's' : ''} saisi{quote.customCount > 1 ? 's' : ''} à la main compté{quote.customCount > 1 ? 's' : ''} pour 1 m³ chacun : notre équipe vérifiera avec vous avant le jour J.</p>
          )}
          {quote.approximate && <p className="note">La distance est approximative (ville non reconnue) : le prix sera confirmé par notre équipe.</p>}
          <details className="breakdown">
            <summary>Comment ce prix est-il calculé ?</summary>
            <table>
              <tbody>
                {quote.breakdown.map((l) => (
                  <tr key={l.label}><td>{l.label}</td><td>{l.amount.toLocaleString('fr-FR')} DH</td></tr>
                ))}
              </tbody>
              <tfoot><tr><td>Total TTC</td><td>{quote.price.toLocaleString('fr-FR')} DH</td></tr></tfoot>
            </table>
            <p className="muted small">Estimation fondée sur {quote.volume} m³ à transporter et {quote.distanceKm} km. Le prix final est confirmé par notre équipe.</p>
          </details>
          <p className="ref">Référence <b>{quote.reference}</b><br /><span className="muted">Gardez-la avec votre e-mail pour suivre votre déménagement.</span></p>
          {error && <p className="banner-err" role="alert">{error}</p>}
          <button type="button" className="btn btn-orange btn-lg" onClick={confirm} disabled={busy}>
            {busy ? 'Confirmation…' : <>Confirmer mon déménagement <ArrowRight size={16} /></>}
          </button>
          <button type="button" className="link block" onClick={() => go('/infos')}>Modifier ma demande</button>
        </div>
        <div className="quote-img" style={{ backgroundImage: 'url(/img/boxes.jpg)' }} aria-hidden="true" />
      </section>
      <button type="button" className="link center" onClick={() => { reset(); go('/'); }}>Nouvelle demande</button>
    </div>
  );
}

/* ----------------------------------------------------------- Étape 4 : suivi */
const STEPS = [
  { idx: 1, done: 'Déménagement confirmé', todo: 'Déménagement à confirmer' },
  { idx: 2, done: 'Équipe en route', todo: 'Équipe en route' },
  { idx: 3, done: 'Chargement effectué', todo: 'Chargement prévu' },
  { idx: 4, done: 'Livraison effectuée', todo: 'Livraison prévue' }
];

const bezier = (t, p) => {
  const u = 1 - t;
  const f = (a, b, c, d) => u ** 3 * a + 3 * u * u * t * b + 3 * u * t * t * c + t ** 3 * d;
  return [f(p[0][0], p[1][0], p[2][0], p[3][0]), f(p[0][1], p[1][1], p[2][1], p[3][1])];
};

function RouteMap({ stageIndex }) {
  const P = [[30, 118], [95, 20], [190, 135], [262, 38]];
  const t = [0.04, 0.04, 0.1, 0.35, 0.65, 1][Math.max(-1, Math.min(4, stageIndex)) + 1];
  const [x, y] = bezier(t, P);
  return (
    <svg className="map" viewBox="0 0 300 150" role="img" aria-label="Itinéraire du déménagement">
      <rect width="300" height="150" fill="#e9f0e3" />
      <path d="M0 40 L120 70 L300 30 M40 150 L110 60 L170 0 M200 150 L230 80 L300 100" stroke="#fff" strokeWidth="6" fill="none" />
      <path d="M0 100 L90 120 L300 110" stroke="#fff" strokeWidth="4" fill="none" />
      <path d={`M${P[0]} C${P[1]} ${P[2]} ${P[3]}`} stroke="#1558d6" strokeWidth="4" fill="none" strokeLinecap="round" />
      <circle cx={P[0][0]} cy={P[0][1]} r="7" fill="#1558d6" stroke="#fff" strokeWidth="2.5" />
      <path d={`M${P[3][0]} ${P[3][1] + 4} l-8 -16 a8 8 0 1 1 16 0 z`} fill="#ff7a0d" />
      <circle cx={P[3][0]} cy={P[3][1] - 13} r="3" fill="#fff" />
      <g transform={`translate(${x - 11} ${y - 18})`}>
        <rect width="22" height="14" rx="3" fill="#ff7a0d" stroke="#fff" strokeWidth="1.5" />
        <rect x="14" y="3" width="6" height="5" rx="1" fill="#fff" />
        <circle cx="6" cy="15" r="3" fill="#0e2a5e" /><circle cx="17" cy="15" r="3" fill="#0e2a5e" />
      </g>
    </svg>
  );
}

export function Tracking() {
  const { last, setLast, go, setModal } = useApp();
  const [form, setForm] = useState({ reference: last?.reference || '', email: last?.email || '' });
  const [data, setData] = useState(null);
  const [creds, setCreds] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const credsRef = useRef(null);
  credsRef.current = creds;

  const load = useCallback(async (reference, email, silent = false) => {
    if (!silent) { setLoading(true); setError(''); }
    try {
      const d = await api('/tracking', { reference: reference.trim().toUpperCase(), email: email.trim().toLowerCase() });
      setData(d);
      setCreds({ reference: d.reference, email: email.trim().toLowerCase() });
      setLast({ reference: d.reference, email: email.trim().toLowerCase() });
    } catch (e) {
      if (!silent) { setData(null); setError(e.message); }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [setLast]);

  useEffect(() => {
    if (last?.reference && last?.email) load(last.reference, last.email);
    // chargement initial uniquement
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!creds) return undefined;
    const id = setInterval(() => {
      if (document.visibilityState === 'visible' && credsRef.current) load(credsRef.current.reference, credsRef.current.email, true);
    }, 20000);
    return () => clearInterval(id);
  }, [creds, load]);

  if (!data) {
    return (
      <div className="flow narrow">
        <form className="card pad" onSubmit={(e) => { e.preventDefault(); load(form.reference, form.email); }}>
          <h1 className="flow-title">Suivre mon déménagement</h1>
          <p className="muted">Entrez la référence reçue avec votre devis et l’e-mail utilisé.</p>
          <div className="stack">
            <label>Référence
              <input value={form.reference} placeholder="MC-AB12CD" maxLength={12} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
            </label>
            <label>E-mail
              <input type="email" value={form.email} placeholder="exemple@email.com" onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </label>
          </div>
          {error && <p className="banner-err" role="alert">{error}</p>}
          <div className="actions"><span /><button type="submit" className="btn btn-orange" disabled={loading}>{loading ? 'Recherche…' : <>Suivre <ArrowRight size={16} /></>}</button></div>
        </form>
      </div>
    );
  }

  return (
    <div className="flow narrow">
      <section className="card pad track">
        <div className="track-grid">
          <div>
            <h1 className="flow-title">Suivez votre déménagement</h1>
            <p className="muted">En temps réel, à chaque étape</p>
            <p className="ref-line">{data.from} → {data.to} · {fmtDate(data.date)} · <b>{data.reference}</b></p>
            {data.stageIndex === 0 && (
              <p className="note">Votre devis n’est pas encore confirmé.{' '}
                <button type="button" className="link" onClick={() => go('/devis')}>Revoir mon devis</button></p>
            )}
            {data.stageIndex === -1 && data.stage && <p className="note">Étape en cours : {data.stage}</p>}
            <ol className="timeline">
              {STEPS.map((s) => {
                const reached = data.stageIndex >= s.idx;
                const sub = reached
                  ? (data.stageIndex === s.idx ? fmtDateTime(data.updatedAt) : 'Terminé')
                  : (s.idx >= 3 ? `Prévu le ${fmtDate(data.date)}` : 'En attente');
                return (
                  <li key={s.idx} className={reached ? 'reached' : ''}>
                    <span className="dot">{reached ? <Check size={14} strokeWidth={3} /> : null}</span>
                    <div><b>{reached ? s.done : s.todo}</b><small>{sub}</small></div>
                  </li>
                );
              })}
            </ol>
            {data.team && (
              <div className="team-card">
                <b>Votre équipe</b>
                {data.team.chief && (
                  <p><User size={16} /> {data.team.chief.name}
                    {data.team.chief.phone && <> · <a href={`tel:${data.team.chief.phone.replace(/\s+/g, '')}`}>{data.team.chief.phone}</a></>}
                  </p>
                )}
                {data.team.truck && <p><Truck size={16} /> {data.team.truck}</p>}
              </div>
            )}
          </div>
          <RouteMap stageIndex={data.stageIndex} />
        </div>
        <div className="help">
          <PhoneCall size={26} color="#1558d6" />
          <div><b>Une question ?</b><br /><small>Notre équipe est là pour vous aider !</small></div>
          <button type="button" className="btn btn-white" onClick={() => setModal('contact')}>Nous contacter</button>
        </div>
      </section>
      <button type="button" className="link center" onClick={() => { setData(null); setCreds(null); setForm({ reference: '', email: last?.email || '' }); }}>
        Suivre un autre déménagement
      </button>
    </div>
  );
}

/* ------------------------------------------------------------- Mon compte */
export function Account() {
  const { user, go, setLast, logout } = useApp();
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) { go('/'); return undefined; }
    let alive = true;
    api('/my-requests')
      .then((d) => alive && setItems(d))
      .catch((e) => alive && setError(e.message));
    return () => { alive = false; };
  }, [user, go]);

  if (!user) return null;
  const follow = (r) => { setLast({ reference: r.reference, email: r.email }); go('/suivi'); };

  return (
    <div className="flow narrow">
      <section className="card pad">
        <div className="acct-head">
          <span className="avatar"><User size={22} /></span>
          <div>
            <h1 className="flow-title">{user.name}</h1>
            <p className="muted">{user.email}{user.phone ? ` · ${user.phone}` : ''}</p>
          </div>
          <button type="button" className="btn btn-light" onClick={logout}>Se déconnecter</button>
        </div>
      </section>

      <section className="card pad acct-list">
        <h2>Mes déménagements</h2>
        {error && <p className="banner-err" role="alert">{error}</p>}
        {!error && items === null && <p className="muted">Chargement…</p>}
        {items && items.length === 0 && (
          <div className="empty-box">
            <p>Vous n’avez pas encore de déménagement.</p>
            <button type="button" className="btn btn-orange" onClick={() => go('/')}>Obtenir mon prix <ArrowRight size={16} /></button>
          </div>
        )}
        {items && items.length > 0 && (
          <ul>
            {items.map((r) => (
              <li key={r.reference}>
                <div>
                  <b>{r.from} → {r.to}</b>
                  <small>{fmtDate(r.date)} · {r.reference} · {r.price.toLocaleString('fr-FR')} DH</small>
                </div>
                <span className={'status s' + Math.max(r.stageIndex, 0)}>{r.stage || 'En cours'}</span>
                <button type="button" className="btn btn-light btn-sm" onClick={() => follow(r)}>Suivre</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
