const { FieldPath } = require('firebase-admin/firestore');
const Atendido = require('../models/atendidoModel');
const db = require('../../config/firebase');

const PAGE_SIZE = 25;
const collection = () => db.collection('atendidos');
const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const currentYear = () => Number(new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'America/Mazatlan' }).format(new Date()));

function receptionRange({ anio = String(currentYear()), fechaInicio, fechaFin }) {
  const invalidYear = anio !== 'all' && !/^[1-9]\d{3}$/.test(anio);
  const invalidDate = [fechaInicio, fechaFin].some(value => value && (
    typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value
  ));
  if (invalidYear || invalidDate) throw Object.assign(new Error('Periodo no valido.'), { status: 400 });

  const lower = [anio === 'all' ? '' : anio + '-01-01', fechaInicio || ''].sort().at(-1);
  const yearEnd = anio === 'all' ? '' : String(Number(anio) + 1) + '-01-01';
  const dateEnd = fechaFin ? fechaFin + '\uf8ff' : '';
  const upper = [yearEnd, dateEnd].filter(Boolean).sort()[0];
  let query = collection();
  if (lower) query = query.where('fecha_recepcion', '>=', lower);
  if (upper) query = query.where('fecha_recepcion', '<', upper);
  return query;
}

const rows = snapshot => snapshot.docs.map(doc => {
  const data = doc.data();
  const fecha = data.fecha_recepcion;
  return { ...data, id: doc.id, fecha_recepcion: typeof fecha?.toDate === 'function' ? fecha.toDate().toISOString() : fecha };
});

async function listPage(filters) {
  const { cursor, orden, nombre, tipo } = filters;
  if (cursor !== undefined && (typeof cursor !== 'string' || !cursor || cursor.includes('/') || cursor === '.' || cursor === '..' || Buffer.byteLength(cursor) > 1500)) {
    throw Object.assign(new Error('Cursor no valido.'), { status: 400 });
  }
  const direction = orden === 'asc' ? 'asc' : 'desc';
  const query = receptionRange(filters).orderBy('fecha_recepcion', direction).orderBy(FieldPath.documentId(), direction);
  const search = normalize(nombre);
  const category = normalize(tipo);

  // Keep the same partial, accent-insensitive matching until there is a search index.
  if (search || category) {
    const matches = rows(await query.get()).filter(item => {
      const text = normalize(`${item.nombre} ${item.apellido_paterno} ${item.apellido_materno} ${item.institucion || ''} ${item.autoridad_responsable || ''}`);
      const itemType = normalize(item.tipo);
      const typeMatches = !category || (category === 'asesoria' ? itemType.includes(category) : itemType === category);
      return text.includes(search) && typeMatches;
    });
    const position = cursor ? matches.findIndex(item => item.id === cursor) : -1;
    if (cursor && position === -1) throw Object.assign(new Error('Actualiza la consulta para continuar.'), { status: 400 });
    const data = matches.slice(position + 1, position + 1 + PAGE_SIZE);
    return { data, count: matches.length, nextCursor: position + 1 + data.length < matches.length ? data.at(-1).id : null };
  }

  let page = query;
  if (cursor) {
    const anchor = await collection().doc(cursor).get();
    if (!anchor.exists || anchor.get('fecha_recepcion') === undefined) {
      throw Object.assign(new Error('Actualiza la consulta para continuar.'), { status: 400 });
    }
    page = page.startAfter(anchor);
  }
  const [snapshot, total] = await Promise.all([page.limit(PAGE_SIZE + 1).get(), query.count().get()]);
  const data = rows(snapshot).slice(0, PAGE_SIZE);
  return { data, count: total.data().count, nextCursor: snapshot.size > PAGE_SIZE ? data.at(-1).id : null };
}

const summaryCache = new Map();
const SUMMARY_TTL_MS = 60_000;

function getSummary({ anio = String(currentYear()), recargar }) {
  const cached = summaryCache.get(anio);
  if (recargar !== '1' && cached?.expiresAt > Date.now()) return cached.request;

  const request = loadSummary(anio);
  if (summaryCache.size >= 16) summaryCache.delete(summaryCache.keys().next().value);
  summaryCache.set(anio, { request, expiresAt: Date.now() + SUMMARY_TTL_MS });
  request.catch(() => {
    if (summaryCache.get(anio)?.request === request) summaryCache.delete(anio);
  });
  return request;
}

async function loadSummary(anio) {
  const historical = collection().orderBy('fecha_recepcion');
  const [snapshot, total, first] = await Promise.all([
    receptionRange({ anio }).orderBy('fecha_recepcion').select('tipo').get(),
    historical.count().get(),
    historical.where('fecha_recepcion', '>=', '0001-01-01').select('fecha_recepcion').limit(1).get(),
  ]);
  const types = snapshot.docs.map(doc => normalize(doc.get('tipo')));
  const count = key => types.filter(type => type.includes(key)).length;
  const totalAsesorias = count('asesoria');
  const asesoriaInmediata = count('inmediata');
  return {
    total: total.data().count,
    periodTotal: snapshot.size,
    firstYear: Number(String(first.docs[0]?.get('fecha_recepcion') || '').slice(0, 4)) || currentYear(),
    quejas: count('queja'),
    gestiones: count('gestion'),
    dictamenes: count('dictamen'),
    orientaciones: count('orientacion'),
    totalAsesorias,
    asesoriaInmediata,
    asesoriaGeneral: totalAsesorias - asesoriaInmediata,
  };
}

async function getScopedFullList(filters) {
  const snapshot = await receptionRange(filters).orderBy('fecha_recepcion', 'desc').get();
  return Promise.all(snapshot.docs.map(async doc => (
    Atendido.mergeData({ ...doc.data(), id: doc.id }, await Atendido.getDetalleById(doc.id))
  )));
}

module.exports = { listPage, getSummary, getScopedFullList };
