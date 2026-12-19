// Mapa del sitio para Google: gestandovalor.com/sitemap.xml
//
// Se arma solo con lo que está publicado: las páginas fijas, cada apartamento
// y cada artículo del blog. Al publicar un apartamento o un artículo nuevo,
// aparece aquí sin tocar nada. Si el servidor de datos no responde, se entregan
// al menos las páginas fijas para que Google nunca reciba un error.

const SITIO = 'https://gestandovalor.com';
const API = 'https://gestandovalor-backend.onrender.com';
const ESPERA_MS = 8000;

const FIJAS = [
    { loc: `${SITIO}/`, prioridad: '1.0' },
    { loc: `${SITIO}/alojamientos`, prioridad: '0.9' },
    { loc: `${SITIO}/blog`, prioridad: '0.8' },
];

// Igual que en blog.html y articulo.html: /blog/2-como-preparar-tu-apartamento
function enlaceLimpio(titulo) {
    const texto = String(titulo || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    // Máximo 60 letras, sin dejar una palabra cortada al final
    // y sin terminar en una palabra de enlace (y, de, para...)
    const corto = texto.length > 60 ? texto.slice(0, 60).replace(/-[^-]*$/, '') : texto;
    return corto.replace(/(-(y|o|a|e|de|del|la|el|los|las|en|un|una|que|para|por|con|su|tu))+$/, '');
}

function escapar(valor) {
    return String(valor)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

async function pedirLista(ruta) {
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), ESPERA_MS);
    try {
        const respuesta = await fetch(`${API}${ruta}`, {
            headers: { accept: 'application/json' },
            signal: control.signal,
        });
        if (!respuesta.ok) return null;
        const datos = await respuesta.json();
        return Array.isArray(datos) ? datos : null;
    } catch (_error) {
        return null;
    } finally {
        clearTimeout(reloj);
    }
}

function armar(propiedades, articulos) {
    const urls = FIJAS.map((p) => ({ ...p }));

    for (const p of propiedades || []) {
        const id = String((p && p.id) ?? '').trim();
        if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) continue;
        urls.push({ loc: `${SITIO}/suite?id=${encodeURIComponent(id)}`, prioridad: '0.8' });
    }

    for (const a of articulos || []) {
        const id = String((a && a.id) ?? '').trim();
        if (!/^\d{1,12}$/.test(id)) continue;
        if (a.estado && a.estado !== 'Publicado') continue;
        const texto = enlaceLimpio(a.titulo);
        const fecha = new Date(a.updatedAt || a.createdAt || '');
        urls.push({
            loc: `${SITIO}/blog/${id}${texto ? `-${texto}` : ''}`,
            prioridad: '0.6',
            fecha: Number.isNaN(fecha.getTime()) ? '' : fecha.toISOString().slice(0, 10),
        });
    }

    const filas = urls.map((u) =>
        [
            '  <url>',
            `    <loc>${escapar(u.loc)}</loc>`,
            u.fecha ? `    <lastmod>${u.fecha}</lastmod>` : '',
            `    <priority>${u.prioridad}</priority>`,
            '  </url>',
        ]
            .filter(Boolean)
            .join('\n'),
    );

    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${filas.join('\n')}\n</urlset>\n`;
}

module.exports = async function sitemap(_req, res) {
    const [propiedades, articulos] = await Promise.all([
        pedirLista('/propiedades/resultados'),
        pedirLista('/blog/resumen'),
    ]);
    const completo = propiedades !== null && articulos !== null;

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    // Completo: se guarda 1 hora en la red de Vercel. Incompleto: solo 1 minuto, para reintentar pronto.
    res.setHeader(
        'Cache-Control',
        completo
            ? 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400'
            : 'public, max-age=0, s-maxage=60',
    );
    res.end(armar(propiedades, articulos));
};

module.exports.armar = armar;
module.exports.enlaceLimpio = enlaceLimpio;
