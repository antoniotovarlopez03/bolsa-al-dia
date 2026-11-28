// Mapa de plazas (Leaflet + OpenStreetMap, gratis). Se carga solo al pulsar «Mapa» (lazy).
// Un punto por centro; al tocarlo se ven sus plazas. Verde = obligatoria, naranja = voluntaria.
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { DetallePlaza } from '../datos/tipos';
import { codigoCentro } from '../favoritos';

const PARTICIPACION: Record<string, string> = { O: 'Obligatoria', V: 'Voluntaria' };
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

interface Props {
  filas: DetallePlaza[];
  nombrePuesto: (codigo: string) => string;
  conEspecialidad: boolean;
  favoritos: string[];
}

export default function MapaPlazas({ filas, nombrePuesto, conEspecialidad, favoritos }: Props) {
  const caja = useRef<HTMLDivElement>(null);
  const actual = useRef({ filas, nombrePuesto, conEspecialidad, favoritos });
  actual.current = { filas, nombrePuesto, conEspecialidad, favoritos };
  const clave = filas.map((p) => `${p.id}-${p.puesto}`).join(',') + '|' + favoritos.join(',');

  useEffect(() => {
    if (!caja.current) return;
    const { filas, nombrePuesto, conEspecialidad, favoritos } = actual.current;
    const mapa = L.map(caja.current, { scrollWheelZoom: false }).setView([37.4, -4.6], 7);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
    }).addTo(mapa);

    // Agrupar por centro (mismas coordenadas)
    const grupos = new Map<string, DetallePlaza[]>();
    for (const p of filas) {
      if (p.lat == null || p.lon == null) continue;
      const k = `${p.lat},${p.lon}`;
      grupos.set(k, [...(grupos.get(k) ?? []), p]);
    }
    const puntos: L.LatLngExpression[] = [];
    for (const lista of grupos.values()) {
      const { lat, lon } = lista[0] as Required<DetallePlaza>;
      const total = lista.reduce((s, p) => s + p.n, 0);
      const soloVol = lista.every((p) => p.part === 'V');
      const centro = (lista[0].centro ?? 'Centro').replace(/^\s*\d{8}\s*-\s*/, '');
      const fav = favoritos.includes(codigoCentro(lista[0].centro));
      const lineas = lista
        .map((p) =>
          [
            p.n > 1 ? `${p.n} plazas` : '1 plaza',
            conEspecialidad ? nombrePuesto(p.puesto) : '',
            p.part ? PARTICIPACION[p.part] : '',
            p.tipo ?? '',
            p.obs ? p.obs.toLowerCase() : '',
          ].filter(Boolean).map(esc).join(' · '),
        )
        .map((l) => `<li>${l}</li>`)
        .join('');
      L.circleMarker([lat, lon], {
        radius: Math.min(6 + total * 2, 14),
        color: fav ? '#e0a800' : '#ffffff',
        weight: fav ? 4 : 2,
        fillColor: soloVol ? '#d9822b' : '#007a33',
        fillOpacity: 0.9,
      })
        .bindPopup(`<strong>${fav ? '★ ' : ''}${esc(centro)}</strong><br><small>${esc([lista[0].localidad, lista[0].provincia].filter(Boolean).join(' · '))}</small><ul class="mapa-lista">${lineas}</ul>`, { maxWidth: 240 })
        .addTo(mapa);
      puntos.push([lat, lon]);
    }
    if (puntos.length) mapa.fitBounds(L.latLngBounds(puntos), { padding: [24, 24], maxZoom: 12 });
    return () => {
      mapa.remove();
    };
  }, [clave]);

  const sinSitio = filas.filter((p) => p.lat == null).length;
  return (
    <>
      <div ref={caja} className="mapa-plazas" role="region" aria-label="Mapa de plazas" />
      <p className="nota">
        <span className="punto-mapa" style={{ background: '#007a33' }} /> Obligatoria{' '}
        <span className="punto-mapa" style={{ background: '#d9822b' }} /> Solo voluntarias · Borde amarillo: favorito · Toca un punto para ver el centro.
        {sinSitio > 0 && ` ${sinSitio} sin ubicación (están en la lista).`}
      </p>
    </>
  );
}
