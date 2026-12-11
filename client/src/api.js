let token = null;
try {
  token = JSON.parse(window.localStorage.getItem('mc.auth') || 'null')?.token || null;
} catch {
  /* stockage indisponible */
}
export const setToken = (t) => {
  token = t || null;
};

export async function api(path, body) {
  let res;
  try {
    res = await fetch('/api' + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new Error('Impossible de joindre le serveur. Vérifiez votre connexion et réessayez.');
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* corps vide */
  }
  if (res.status === 401 && token && !path.startsWith('/auth/login')) {
    window.dispatchEvent(new Event('mc:logout')); // session expirée
  }
  if (!res.ok) throw new Error(data?.error || `Erreur ${res.status}`);
  return data;
}
