const assert = require('node:assert/strict');
const { once } = require('node:events');
const Module = require('node:module');
const { after, before, beforeEach, test } = require('node:test');
const express = require('express');

const representante = { nombre_completo: 'Representante de prueba', telefono: '0000000000' };
const base = {
  uno: { nombre: 'Paciente', apellido_paterno: 'Prueba', fecha_recepcion: '2026-02-03', tipo: 'Queja' },
  dos: { nombre: 'Otro', apellido_paterno: 'Paciente', fecha_recepcion: '2026-03-03', tipo: 'Gestión' },
};
let detalles;
let fallo;
let escrituras;
let reportes;
let bitacora;

function doc(nombre, id) {
  return {
    id,
    async get() {
      if (nombre === 'expedientes_detalle' && fallo === id) {
        throw Object.assign(new Error('Detalle simulado indisponible'), { code: 14 });
      }
      const data = (nombre === 'atendidos' ? base : detalles)[id];
      return { id, exists: data !== undefined, data: () => structuredClone(data) };
    },
    async set(data, options) {
      assert.equal(nombre, 'expedientes_detalle');
      assert.equal(options.merge, true);
      escrituras++;
      for (const [campo, valor] of Object.entries(data)) {
        const anterior = detalles[id]?.[campo];
        const esObjeto = v => v && Object.getPrototypeOf(v) === Object.prototype;
        (detalles[id] ??= {})[campo] = esObjeto(anterior) && esObjeto(valor)
          ? { ...anterior, ...structuredClone(valor) }
          : structuredClone(valor);
      }
    },
    collection() { return { add: async () => { escrituras++; return { id: 'nota-ficticia' }; } }; },
  };
}

const db = {
  collection(nombre) {
    return {
      doc: id => doc(nombre, id),
      orderBy: () => ({ get: async () => ({ docs: await Promise.all(Object.keys(base).map(id => doc(nombre, id).get())) }) }),
    };
  },
  async runTransaction(trabajo) {
    const cambios = [];
    const resultado = await trabajo({
      get: ref => ref.get(),
      set: (ref, data, opciones) => cambios.push(() => ref.set(data, opciones)),
    });
    for (const aplicar of cambios) await aplicar();
    return resultado;
  },
};

function crearApp() {
  const load = Module._load;
  Module._load = function (id, parent, main) {
    if (id === '../../config/firebase') return db;
    if (id === '../middleware/authMiddleware') return {
      verifyToken: (req, _res, next) => { req.user = { id: 'operador-ficticio' }; next(); },
      requirePermission: () => (_req, _res, next) => next(),
    };
    if (id === './googleSheetsService') {
      const exportar = async filas => { reportes.push(filas); return { count: filas.length, url: 'https://example.test/reporte' }; };
      return { generarReporteCompleto: exportar, generarReporteClasico: exportar };
    }
    if (id === '../services/loggerService') return { log: (...args) => bitacora.push(args) };
    return load.call(this, id, parent, main);
  };
  try {
    const app = express();
    app.use(express.json());
    app.use('/atendidos', require('../src/routes/atendidoRoutes'));
    return app;
  } finally {
    Module._load = load;
  }
}

let server;
let url;
before(async () => {
  server = crearApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  url = `http://127.0.0.1:${server.address().port}/atendidos`;
});
after(() => new Promise(resolve => server.close(resolve)));
beforeEach(() => {
  detalles = { uno: { representante: structuredClone(representante), domicilio: 'Domicilio anterior' } };
  fallo = null;
  escrituras = 0;
  reportes = [];
  bitacora = [];
});

async function pedir(ruta, method = 'GET', datos) {
  const response = await fetch(url + ruta, {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(datos !== undefined ? { body: JSON.stringify(datos) } : {}),
  });
  return { status: response.status, body: await response.json() };
}

test('SEG-006 · un campo inválido rechaza toda la escritura, incluso junto a campos válidos', async () => {
  const original = structuredClone(detalles);
  const casos = [
    ['PUT', '/uno/padron', { domicilio: 'Cambio válido', id: 'otro-id' }],
    ['PUT', '/uno/padron', { domicilio: 'Cambio válido', fecha_recepcion: '2026-04-01' }],
    ['PUT', '/uno/padron', { domicilio: 'Cambio válido', datos_docs: {} }],
    ['PUT', '/uno/padron', { tipo_asunto: 'Queja', foraneo: 'sí' }],
    ['PUT', '/uno/padron', { monto_apoyo: '-10' }],
    ['PUT', '/uno/padron', { monto_apoyo: '1e500' }],
    ['PUT', '/uno/padron', { fecha_oficio: '31/02/2026' }],
    ['PUT', '/uno/padron', { observaciones_servicio: 'a'.repeat(16001) }],
    ['PUT', '/uno/padron', [{ domicilio: 'Cambio válido' }]],
    ['PUT', '/uno/padron', {}],
    ['PUT', '/uno/estatus-siremed', { estatus_siremed: 'INVENTADO' }],
    ['POST', '/dos/representante', { domicilio: 'Sin nombre' }],
    ['PUT', '/uno/representante', { nombre_completo: { nombre: 'Incompatible' } }],
    ['PUT', '/uno/representante', { nombre_completo: 'Válido', fecha_recepcion: '2026-04-01' }],
    ['POST', '/uno/datos-docs', { domicilio: { calle: 'Correcta', municipio: { nombre: 'Incorrecto' } } }],
    ['PUT', '/uno/datos-docs', { nombre_usuario: 'Correcto', pretensiones_listadas: ['Correcta', 42] }],
    ['PUT', '/uno/datos-docs', { fecha_hora_inicio: '2026-02-03T25:00' }],
    ['POST', '/uno/seguimientos', { nota: {} }],
    ['POST', '/uno/seguimientos', { nota: '   ' }],
  ];
  for (const [metodo, ruta, body] of casos) {
    const res = await pedir(ruta, metodo, body);
    assert.equal(res.status, 400, ruta);
    assert.equal(res.body.code, 'EXPEDIENTE_INVALIDO', ruta);
  }
  assert.deepEqual(detalles, original);
  assert.equal(escrituras, 0);
  assert.equal(bitacora.length, 0);
});

test('SEG-006 · conserva el representante y los campos originales al guardar un formulario válido', async () => {
  Object.assign(detalles.uno, { id: 'id-antiguo', nombre: 'Nombre antiguo del detalle', fecha_recepcion: '2020-01-01' });
  const res = await pedir('/uno/padron', 'PUT', {
    domicilio: '  Domicilio de prueba  ', monto_apoyo: '30.50', foraneo: false,
    fecha_oficio: '03/02/2026', no_asignado: 7, representante: '',
  });
  assert.equal(res.status, 200);
  assert.equal(escrituras, 1);
  assert.equal(detalles.uno.monto_apoyo, 30.5);
  assert.equal(detalles.uno.no_asignado, '7');
  assert.deepEqual(detalles.uno.representante, representante);
  const completo = (await pedir('/uno/completo')).body.data;
  assert.equal(completo.id, 'uno');
  assert.equal(completo.nombre, 'Paciente');
  assert.equal(completo.fecha_recepcion, '2026-02-03');
  assert.equal(completo.domicilio, 'Domicilio de prueba');
  assert.equal(completo.fecha_oficio, '03/02/2026');
});

test('SEG-006 · representante, documentos, SIREMED y seguimiento aceptan sus formatos válidos', async () => {
  assert.equal((await pedir('/dos/representante', 'POST', representante)).status, 201);
  assert.equal((await pedir('/dos/representante', 'POST', representante)).status, 400);
  assert.equal((await pedir('/dos/representante', 'PUT', { telefono: '1111111111' })).status, 200);
  assert.equal(detalles.dos.representante.nombre_completo, representante.nombre_completo);
  const documentos = {
    nombre_usuario: 'Paciente de prueba', fecha_hora_inicio: '2026-02-03T12:00',
    domicilio: { calle: 'Calle de prueba', numero_exterior: '12-A' },
    pretensiones_listadas: ['Primera', 'Segunda'],
  };
  assert.equal((await pedir('/dos/datos-docs', 'POST', documentos)).status, 201);
  assert.equal((await pedir('/dos/datos-docs', 'POST', documentos)).status, 400);
  assert.equal((await pedir('/dos/datos-docs', 'PUT', { clausulas_listadas: ['Nueva'] })).status, 200);
  assert.deepEqual(detalles.dos.datos_docs.domicilio, documentos.domicilio);
  assert.equal((await pedir('/dos/estatus-siremed', 'PUT', { estatus_siremed: 'SUBIDO' })).status, 200);
  assert.equal((await pedir('/dos/seguimientos', 'POST', { nota: 'Nota válida' })).status, 201);
  assert.equal(escrituras, 6);
});

test('DAT-007 · diferencia un expediente ausente, un detalle inexistente y un detalle vacío', async () => {
  const inexistente = await pedir('/dos/completo');
  assert.equal(inexistente.status, 200);
  assert.equal(inexistente.body.estadoDetalle, 'inexistente');
  assert.equal(inexistente.body.data.nombre, 'Otro');
  assert.equal((await pedir('/dos/representante')).status, 404);
  detalles.dos = {};
  const vacio = await pedir('/dos/completo');
  assert.equal(vacio.status, 200);
  assert.equal(vacio.body.estadoDetalle, 'vacio');
  assert.equal((await pedir('/ausente/completo')).status, 404);
  assert.equal((await pedir('/ausente/datos-docs', 'PUT', { nombre_usuario: 'Prueba' })).status, 404);
  assert.equal(escrituras, 0);
  delete detalles.dos;
  assert.equal((await pedir('/dos/padron', 'PUT', { domicilio: 'Primer detalle' })).status, 200);
  const creado = await pedir('/dos/completo');
  assert.equal(creado.body.estadoDetalle, 'disponible');
  assert.equal(creado.body.data.domicilio, 'Primer detalle');
});

test('DAT-007 · un fallo de detalle interrumpe lectura, guardados y los dos reportes sin efectos parciales', async () => {
  fallo = 'uno';
  for (const [ruta, method, datos] of [
    ['/uno/completo'], ['/uno/representante'], ['/padron/completo'], ['/padron/completo?anio=all'],
    ['/padron/exportar'], ['/clasico/exportar'],
    ['/uno/padron', 'PUT', { domicilio: 'Cambio válido' }],
    ['/uno/representante', 'PUT', { telefono: '1111111111' }],
    ['/uno/datos-docs', 'POST', { nombre_usuario: 'Prueba' }],
  ]) {
    const res = await pedir(ruta, method, datos);
    assert.equal(res.status, 503, ruta);
    assert.equal(res.body.code, 'DETALLE_NO_DISPONIBLE', ruta);
    assert.equal(res.body.data, undefined, ruta);
  }
  assert.deepEqual(reportes, []);
  assert.deepEqual(bitacora, []);
  assert.equal(escrituras, 0);
  fallo = null;
  assert.equal((await pedir('/padron/exportar')).status, 200);
  assert.equal((await pedir('/clasico/exportar')).status, 200);
  assert.deepEqual(reportes.map(filas => filas.length), [2, 2]);
});
