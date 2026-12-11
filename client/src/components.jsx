import { useEffect } from 'react';
import { Archive, BedDouble, Package, Piano, Refrigerator, Sofa, Table2, Tv, User, WashingMachine, X } from 'lucide-react';
import { useState } from 'react';
import { api } from './api.js';
import { EMAIL_RE } from './data.js';
import { useApp } from './store.jsx';

const ICONS = { Sofa, Refrigerator, Archive, WashingMachine, BedDouble, Table2, Tv, Piano };
export const ItemIcon = ({ name, size = 22 }) => {
  const I = ICONS[name] || Package;
  return <I size={size} aria-hidden="true" />;
};

export function Logo({ onClick }) {
  return (
    <a className="logo" href="#/" onClick={onClick} aria-label="MoveCasa, accueil">
      <svg width="44" height="34" viewBox="0 0 44 34" aria-hidden="true">
        <path d="M3 8 L14 2 L25 8" fill="none" stroke="#1558d6" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
        <rect x="3" y="9" width="23" height="16" rx="2.5" fill="#1558d6" />
        <path d="M26 13h8l6 6v6H26z" fill="#1558d6" />
        <path d="M30 15.5h3.4l3.2 3.5H30z" fill="#fff" />
        <rect x="9" y="13" width="9" height="7" rx="1" fill="#fff" opacity=".9" />
        <circle cx="12" cy="27" r="4.2" fill="#0e2a5e" stroke="#fff" strokeWidth="1.6" />
        <circle cx="34" cy="27" r="4.2" fill="#0e2a5e" stroke="#fff" strokeWidth="1.6" />
      </svg>
      <span>
        <b>Move</b>
        <i>Casa</i>
      </span>
    </a>
  );
}

export function Header() {
  const { go, goSection, route, setModal, user, logout } = useApp();
  const link = (label, action, active) => (
    <button type="button" className={'nav-link' + (active ? ' active' : '')} onClick={action}>
      {label}
    </button>
  );
  return (
    <header className="site-header">
      <div className="header-pill">
        <Logo />
        <nav aria-label="Navigation principale">
          {link('Accueil', () => go('/'), route === '/')}
          {link('Comment ça marche ?', () => goSection('how'))}
          {link('Suivi', () => go('/suivi'), route === '/suivi')}
          {link('FAQ', () => goSection('faq'))}
        </nav>
      </div>
      <div className="header-actions">
        {user ? (
          <>
            <button type="button" className="btn btn-white" onClick={() => go('/compte')} title="Mes déménagements">
              <User size={16} /> {user.name.split(' ')[0]}
            </button>
            <button type="button" className="btn btn-orange btn-sm" onClick={logout}>Se déconnecter</button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-white" onClick={() => setModal('login')}>Se connecter</button>
            <button type="button" className="btn btn-orange btn-sm" onClick={() => setModal('register')}>Créer un compte</button>
          </>
        )}
      </div>
    </header>
  );
}

const Social = ({ label, children }) => (
  <a href="#/" aria-label={label} onClick={(e) => e.preventDefault()}>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{children}</svg>
  </a>
);

export function Footer() {
  const { setModal, goSection } = useApp();
  const l = (label, fn) => (
    <button type="button" className="foot-link" onClick={fn}>{label}</button>
  );
  return (
    <footer className="site-footer">
      <Logo />
      <nav aria-label="Pied de page">
        {l('À propos', () => setModal('about'))}
        {l('FAQ', () => goSection('faq'))}
        {l('Contact', () => setModal('contact'))}
        {l('Mentions légales', () => setModal('legal'))}
      </nav>
      <div className="social">
        <Social label="Facebook"><path d="M13.5 22v-8.2h2.8l.5-3.3h-3.3V8.4c0-1 .5-1.8 1.9-1.8h1.5V3.8c-.3 0-1.3-.2-2.4-.2-2.6 0-4.2 1.5-4.2 4.3v2.6H7.5v3.3h2.8V22z" /></Social>
        <Social label="LinkedIn"><path d="M6.9 8.9H3.6V20h3.3zM5.3 3.5a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8zM20.4 20v-6.1c0-3-1.6-4.4-3.8-4.4-1.8 0-2.6 1-3 1.7V8.9h-3.3V20h3.3v-6.2c0-1.6.9-2.7 2.3-2.7 1.3 0 1.8 1 1.8 2.6V20z" /></Social>
        <Social label="YouTube"><path d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8c.4-1.6.4-4.8.4-4.8s0-3.2-.4-4.8zM10 15V9l5.2 3z" /></Social>
      </div>
    </footer>
  );
}

export function Modal({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <button type="button" className="modal-x" onClick={onClose} aria-label="Fermer"><X size={18} /></button>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

function AuthModal({ mode }) {
  const { setModal, login, go } = useApp();
  const isReg = mode === 'register';
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (isReg && f.name.trim().length < 2) return setError('Entrez votre nom');
    if (!EMAIL_RE.test(f.email.trim())) return setError('Entrez un e-mail valide');
    if (isReg && f.password.length < 8) return setError('Le mot de passe doit contenir au moins 8 caractères');
    if (!isReg && !f.password) return setError('Entrez votre mot de passe');
    setBusy(true);
    try {
      const res = await api(isReg ? '/auth/register' : '/auth/login', {
        email: f.email.trim(),
        password: f.password,
        ...(isReg ? { name: f.name.trim(), phone: f.phone.trim() } : {})
      });
      login(res.token, res.user);
      setModal(null);
      if (isReg) go('/compte');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={isReg ? 'Créer un compte' : 'Se connecter'} onClose={() => setModal(null)}>
      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={!isReg} className={!isReg ? 'on' : ''} onClick={() => setModal('login')}>Connexion</button>
        <button type="button" role="tab" aria-selected={isReg} className={isReg ? 'on' : ''} onClick={() => setModal('register')}>Inscription</button>
      </div>
      <p className="muted">
        {isReg
          ? 'Un compte vous permet de retrouver tous vos déménagements au même endroit. Il reste facultatif : vous pouvez aussi commander sans compte.'
          : 'Retrouvez vos déménagements et vos devis.'}
      </p>
      <form onSubmit={submit} className="stack" noValidate>
        {isReg && <label>Nom complet<input value={f.name} onChange={set('name')} maxLength={80} autoComplete="name" /></label>}
        <label>E-mail<input type="email" value={f.email} onChange={set('email')} maxLength={120} autoComplete="email" /></label>
        {isReg && <label>Téléphone (facultatif)<input type="tel" value={f.phone} onChange={set('phone')} maxLength={30} autoComplete="tel" /></label>}
        <label>Mot de passe{isReg && ' (8 caractères minimum)'}
          <input type="password" value={f.password} onChange={set('password')} maxLength={100} autoComplete={isReg ? 'new-password' : 'current-password'} />
        </label>
        {error && <p className="banner-err" role="alert">{error}</p>}
        <button type="submit" className="btn btn-orange btn-block" disabled={busy}>
          {busy ? 'Un instant…' : isReg ? 'Créer mon compte' : 'Me connecter'}
        </button>
      </form>
    </Modal>
  );
}

export function Modals() {
  const { modal, setModal } = useApp();
  if (!modal) return null;
  if (modal === 'login' || modal === 'register') return <AuthModal key="auth" mode={modal} />;
  const texts = {
    about: ['À propos de MoveCasa', 'MoveCasa simplifie le déménagement : vous choisissez ce que vous déplacez, vous recevez un prix immédiat, puis vous suivez chaque étape en ligne. Toute l’organisation (équipes, camions, facturation) est gérée côté entreprise dans Odoo.'],
    contact: ['Nous contacter', 'Écrivez-nous à contact@movecasa.example en rappelant votre référence (par exemple MC-AB12CD). Notre équipe répond 7j/7.'],
    legal: ['Mentions légales', 'Site réalisé dans le cadre d’un projet. Les prix affichés sont des estimations ; seul le devis confirmé fait foi. Vos données (e-mail, adresses) ne servent qu’à traiter votre demande de déménagement.']
  };
  const [title, text] = texts[modal];
  return (
    <Modal title={title} onClose={() => setModal(null)}>
      <p>{text}</p>
    </Modal>
  );
}
