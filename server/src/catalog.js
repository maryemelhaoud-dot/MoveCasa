// Volumes en m³ (estimations moyennes)
export const rooms = [
  { id: 'salon', label: 'Salon', volume: 5 },
  { id: 'chambre', label: 'Chambre', volume: 6 },
  { id: 'cuisine', label: 'Cuisine', volume: 4 },
  { id: 'sdb', label: 'Salle de bain', volume: 2 },
  { id: 'bureau', label: 'Bureau', volume: 3 },
  { id: 'autre', label: 'Autre', volume: 2 }
];

export const bigItems = [
  { id: 'canape', label: 'Canapé', volume: 2 },
  { id: 'frigo', label: 'Frigo', volume: 1 },
  { id: 'armoire', label: 'Armoire', volume: 3 },
  { id: 'lave-linge', label: 'Lave-linge', volume: 1 },
  { id: 'lit', label: 'Lit double', volume: 2 },
  { id: 'table', label: 'Table à manger', volume: 2 },
  { id: 'tv', label: 'Télévision', volume: 0.5 },
  { id: 'piano', label: 'Piano', volume: 4 }
];

const all = new Map([...rooms, ...bigItems].map((i) => [i.id, i]));
export const findItem = (id) => all.get(id);

// Villes du Maroc acceptées (lat, lng) : sert au calcul de distance ET à la validation des demandes.
// Gardez la même liste dans client/src/data.js (CITIES).
export const cities = [
  ['Casablanca', 33.5731, -7.5898], ['Rabat', 34.0209, -6.8416], ['Marrakech', 31.6295, -7.9811],
  ['Tanger', 35.7595, -5.834], ['Fès', 34.0181, -5.0078], ['Agadir', 30.4278, -9.5981],
  ['Meknès', 33.8935, -5.5473], ['El Jadida', 33.2316, -8.5007], ['Oujda', 34.6814, -1.9086],
  ['Kénitra', 34.261, -6.5802], ['Tétouan', 35.5785, -5.3684], ['Mohammedia', 33.6861, -7.3829],
  ['Safi', 32.2994, -9.2372], ['Béni Mellal', 32.3373, -6.3498], ['Essaouira', 31.5085, -9.7595],
  ['Salé', 34.0531, -6.7985], ['Témara', 33.9287, -6.9066], ['Nador', 35.1681, -2.9335],
  ['Settat', 33.0011, -7.6166], ['Berrechid', 33.2655, -7.5875], ['Khouribga', 32.8811, -6.9063],
  ['Larache', 35.1932, -6.1557], ['Ksar El Kebir', 35.0017, -5.9039], ['Khémisset', 33.8244, -6.0663],
  ['Taza', 34.2133, -4.0103], ['Al Hoceïma', 35.2517, -3.9372], ['Errachidia', 31.9314, -4.4244],
  ['Ouarzazate', 30.9335, -6.937], ['Laâyoune', 27.1253, -13.1625], ['Dakhla', 23.6848, -15.9579],
  ['Taroudant', 30.4703, -8.8769], ['Guelmim', 28.987, -10.0574], ['Chefchaouen', 35.1688, -5.2636],
  ['Ifrane', 33.5228, -5.1106], ['Azrou', 33.4342, -5.2216], ['Sidi Kacem', 34.2214, -5.7078],
  ['Sidi Slimane', 34.2646, -5.9264], ['Benslimane', 33.6166, -7.1306], ['Azemmour', 33.2878, -8.3419],
  ['Oualidia', 32.7333, -9.0333], ['Youssoufia', 32.2467, -8.5306], ['Fkih Ben Salah', 32.5, -6.6906],
  ['Berkane', 34.9217, -2.3197], ['Martil', 35.6167, -5.2744], ['Fnideq', 35.8486, -5.3569]
].map(([name, lat, lng]) => ({ name, lat, lng }));
