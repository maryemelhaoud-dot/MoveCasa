import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setToken } from './api.js';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

const read = (kind, key, fallback) => {
  try {
    const v = (kind === 'local' ? window.localStorage : window.sessionStorage).getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
};
const write = (kind, key, value) => {
  try {
    (kind === 'local' ? window.localStorage : window.sessionStorage).setItem(key, JSON.stringify(value));
  } catch {
    /* stockage indisponible : l'appli fonctionne quand même */
  }
};

const place = () => ({ city: '', address: '', floor: 0, elevator: false });
const emptyBooking = () => ({ from: place(), to: place(), date: '', email: '', items: [], custom: [] });

const parseHash = () => {
  const h = window.location.hash.replace(/^#/, '') || '/';
  return ['/', '/biens', '/infos', '/devis', '/suivi', '/compte'].includes(h) ? h : '/';
};

export function Provider({ children }) {
  const [route, setRoute] = useState(parseHash);
  const [booking, setBooking] = useState(() => ({ ...emptyBooking(), ...read('session', 'mc.booking', {}) }));
  const [quote, setQuote] = useState(() => read('session', 'mc.quote', null));
  const [auth, setAuth] = useState(() => read('local', 'mc.auth', null)); // { token, user }
  const [last, setLast] = useState(() => read('local', 'mc.last', null)); // { reference, email }
  const [modal, setModal] = useState(null); // 'login' | 'register' | 'about' | 'contact' | 'legal'

  useEffect(() => {
    const onHash = () => {
      setRoute(parseHash());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => write('session', 'mc.booking', booking), [booking]);
  useEffect(() => write('session', 'mc.quote', quote), [quote]);
  useEffect(() => write('local', 'mc.auth', auth), [auth]);
  useEffect(() => write('local', 'mc.last', last), [last]);

  const go = useCallback((path) => {
    if (window.location.hash === '#' + path) window.scrollTo({ top: 0 });
    else window.location.hash = path;
  }, []);

  const goSection = useCallback(
    (id) => {
      const scroll = () => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (parseHash() !== '/') {
        go('/');
        setTimeout(scroll, 80);
      } else scroll();
    },
    [go]
  );

  const login = useCallback((token, user) => {
    setToken(token);
    setAuth({ token, user });
  }, []);

  const reset = useCallback(() => {
    setBooking(emptyBooking());
    setQuote(null);
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setAuth(null);
    setLast(null);
    reset();
    window.location.hash = '/';
  }, [reset]);

  // Session expirée détectée par l'API
  useEffect(() => {
    window.addEventListener('mc:logout', logout);
    return () => window.removeEventListener('mc:logout', logout);
  }, [logout]);

  // Au chargement : vérifie que la session enregistrée est toujours valide
  useEffect(() => {
    if (!auth?.token) return;
    api('/auth/me')
      .then((d) => setAuth((a) => (a ? { ...a, user: d.user } : a)))
      .catch(() => {});
    // vérification unique au démarrage
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const patch = useCallback((p) => setBooking((b) => ({ ...b, ...p })), []);
  const patchPlace = useCallback((which, p) => setBooking((b) => ({ ...b, [which]: { ...b[which], ...p } })), []);
  const value = useMemo(
    () => ({ route, go, goSection, booking, patch, patchPlace, reset, quote, setQuote, auth, user: auth?.user || null, login, logout, last, setLast, modal, setModal }),
    [route, go, goSection, booking, patch, patchPlace, reset, quote, auth, login, logout, last, modal]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
