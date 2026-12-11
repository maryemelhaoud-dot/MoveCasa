// Les identifiants doivent correspondre à server/src/catalog.js
export const ROOMS = [
  { id: 'salon', label: 'Salon', img: '/img/salon.jpg' },
  { id: 'chambre', label: 'Chambre', img: '/img/chambre.jpg' },
  { id: 'cuisine', label: 'Cuisine', img: '/img/cuisine.jpg' },
  { id: 'sdb', label: 'Salle de bain', img: '/img/sdb.jpg' },
  { id: 'bureau', label: 'Bureau', img: '/img/bureau.jpg' },
  { id: 'autre', label: 'Autre', img: '/img/autre.jpg' }
];

export const BIG_ITEMS = [
  { id: 'canape', label: 'Canapé', icon: 'Sofa', img: '/img/items/canape.svg' },
  { id: 'frigo', label: 'Frigo', icon: 'Refrigerator', img: '/img/items/frigo.svg' },
  { id: 'armoire', label: 'Armoire', icon: 'Archive', img: '/img/items/armoire.svg' },
  { id: 'lave-linge', label: 'Lave-linge', icon: 'WashingMachine', img: '/img/items/lave-linge.svg' },
  { id: 'lit', label: 'Lit double', icon: 'BedDouble', img: '/img/items/lit.svg' },
  { id: 'table', label: 'Table à manger', icon: 'Table2', img: '/img/items/table.svg' },
  { id: 'tv', label: 'Télévision', icon: 'Tv', img: '/img/items/tv.svg' },
  { id: 'piano', label: 'Piano', icon: 'Piano', img: '/img/items/piano.svg' }
];

export const labelOf = (id) => [...ROOMS, ...BIG_ITEMS].find((i) => i.id === id)?.label || id;

// Villes du Maroc uniquement (même liste que server/src/catalog.js)
export const CITIES = [
  'Casablanca', 'Rabat', 'Marrakech', 'Tanger', 'Fès', 'Agadir', 'Meknès', 'El Jadida',
  'Oujda', 'Kénitra', 'Tétouan', 'Mohammedia', 'Safi', 'Béni Mellal', 'Essaouira', 'Salé',
  'Témara', 'Nador', 'Settat', 'Berrechid', 'Khouribga', 'Larache', 'Ksar El Kebir', 'Khémisset',
  'Taza', 'Al Hoceïma', 'Errachidia', 'Ouarzazate', 'Laâyoune', 'Dakhla', 'Taroudant', 'Guelmim',
  'Chefchaouen', 'Ifrane', 'Azrou', 'Sidi Kacem', 'Sidi Slimane', 'Benslimane', 'Azemmour', 'Oualidia',
  'Youssoufia', 'Fkih Ben Salah', 'Berkane', 'Martil', 'Fnideq'
];

const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// Renvoie le nom officiel de la ville si elle est dans la liste (sans tenir compte des accents/majuscules), sinon null
export const findCityName = (text) => CITIES.find((c) => norm(c) === norm(text)) || null;

export const FLOORS = Array.from({ length: 11 }, (_, i) => ({
  value: i,
  label: i === 0 ? 'Rez-de-chaussée' : i === 1 ? '1er étage' : `${i}e étage`
}));

export const FAQ = [
  ['Comment est calculé le prix ?', 'Le prix dépend du volume à déménager, de la distance entre les deux villes, du nombre de déménageurs nécessaires et des étages sans ascenseur. Vous le voyez tout de suite, sans engagement.'],
  ['Mon devis m’engage-t-il ?', 'Non. Votre déménagement n’est réservé que lorsque vous cliquez sur « Confirmer mon déménagement ».'],
  ['Comment suivre mon déménagement ?', 'Après la confirmation, utilisez votre référence (par exemple MC-AB12CD) et votre e-mail dans l’onglet « Suivi ». L’état se met à jour à chaque étape.'],
  ['Puis-je modifier ma demande ?', 'Oui, avant confirmation, depuis la page du devis. Après confirmation, contactez notre équipe.']
];

export const todayStr = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export const fmtDate = (iso) => {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};

export const fmtDateTime = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} - ${p(d.getHours())}h${p(d.getMinutes())}`;
};

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
