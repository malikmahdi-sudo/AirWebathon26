// In-app map for reported coordinates: an OpenStreetMap embed, no extra dependency or key.
export function LocationMap({ latitude, longitude }) {
  const lat = Number(latitude), lon = Number(longitude)
  const pad = 0.003
  const bbox = [lon - pad, lat - pad / 2, lon + pad, lat + pad / 2].map(n => n.toFixed(6)).join(',')
  const marker = lat.toFixed(6) + ',' + lon.toFixed(6)
  return <div className="location-map">
    <iframe title="Map of the reported location" loading="lazy" referrerPolicy="no-referrer"
      src={'https://www.openstreetmap.org/export/embed.html?bbox=' + bbox + '&layer=mapnik&marker=' + marker}/>
    <small className="reference">{lat}°, {lon}° · <a className="text-link" target="_blank" rel="noreferrer"
      href={'https://www.openstreetmap.org/?mlat=' + lat + '&mlon=' + lon + '#map=18/' + lat + '/' + lon}>Open larger map ↗</a></small>
  </div>
}
