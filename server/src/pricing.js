import { cities, findItem } from './catalog.js';

export const normalize = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const cityIndex = cities.map((c) => ({ ...c, key: normalize(c.name) }));

/** Retrouve une ville connue dans un texte libre ("Paris 75001", "lyon"...). */
export function findCity(text) {
  const n = ` ${normalize(text)} `;
  return cityIndex.find((c) => n.includes(` ${c.key} `)) || null;
}

/** Ville marocaine dont le nom correspond exactement (accents/majuscules ignorés), sinon null. */
export const exactCity = (text) => cityIndex.find((c) => c.key === normalize(text)) || null;

export function haversineKm(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

// ---- Règles de prix : tout se règle ici ----
const TRUCKS = [12, 20, 30, 45]; // tailles de camion (m³)
// Tous les montants sont en dirhams (DH)
const BASE = 300; // frais de dossier et de déplacement
const PER_MOVER = 150; // par déménageur
const PER_KM = 3; // par km parcouru
const PER_M3 = 80; // par m³ à transporter
const PER_FLOOR_NO_LIFT = 60; // par étage sans ascenseur, au départ et à l'arrivée
const ROUND_STEP = 50; // le prix est arrondi à 50 DH près
const ROAD_FACTOR = 1.2; // distance routière = distance à vol d'oiseau × 1,2
const CUSTOM_ITEM_M3 = 1; // volume compté pour chaque objet saisi à la main
const MIN_PRICE = 800; // prix minimum (DH)

/**
 * Calcule l'estimation. `from` et `to` : { city, floor, elevator }.
 * Renvoie aussi `breakdown` : le détail ligne par ligne (la somme des lignes = le prix).
 */
export function computeQuote({ itemIds, customCount = 0, from, to }) {
  const volume = itemIds.reduce((sum, id) => sum + (findItem(id)?.volume || 0), 0) + customCount * CUSTOM_ITEM_M3;
  const movers = volume <= 10 ? 2 : volume <= 25 ? 3 : 4;
  const need = volume * 1.1;
  const biggest = TRUCKS[TRUCKS.length - 1];
  const truckSize = TRUCKS.find((t) => t >= need) || biggest;
  const trucks = need > biggest ? Math.ceil(need / biggest) : 1;

  const a = findCity(from.city);
  const b = findCity(to.city);
  let distanceKm;
  let approximate = false;
  if (a && b) {
    distanceKm = a.key === b.key ? 15 : Math.round(haversineKm(a, b) * ROAD_FACTOR);
  } else if (normalize(from.city) === normalize(to.city)) {
    distanceKm = 15;
  } else {
    distanceKm = 60; // ville inconnue : estimation prudente, signalée au client
    approximate = true;
  }

  const floors = (p) => (p.elevator ? 0 : p.floor * PER_FLOOR_NO_LIFT);
  const vol = Math.round(volume * 10) / 10;
  const parts = [
    { label: 'Frais de dossier et de déplacement', amount: BASE },
    { label: `Équipe : ${movers} déménageurs × ${PER_MOVER} DH`, amount: movers * PER_MOVER },
    { label: `Distance : ${distanceKm} km × ${PER_KM} DH`, amount: distanceKm * PER_KM },
    { label: `Volume : ${vol} m³ × ${PER_M3} DH`, amount: volume * PER_M3 }
  ];
  const stairs = floors(from) + floors(to);
  if (stairs > 0) parts.push({ label: 'Étages sans ascenseur', amount: stairs });

  const raw = parts.reduce((s, p) => s + p.amount, 0);
  const rounded = Math.round(raw / ROUND_STEP) * ROUND_STEP;
  const single = Math.max(MIN_PRICE, rounded);

  const breakdown = parts.map((p) => ({ label: p.label, amount: Math.round(p.amount) }));
  const adjust = single - breakdown.reduce((s, l) => s + l.amount, 0);
  if (adjust !== 0) {
    breakdown.push({ label: rounded < MIN_PRICE ? 'Minimum de facturation' : 'Arrondi', amount: adjust });
  }
  if (trucks > 1) breakdown.push({ label: `Camions supplémentaires (×${trucks - 1})`, amount: single * (trucks - 1) });

  return {
    price: single * trucks,
    volume: vol,
    movers,
    truck: trucks > 1 ? `${trucks} camions ${truckSize} m³` : `Camion ${truckSize} m³`,
    distanceKm,
    approximate,
    customCount,
    breakdown
  };
}
