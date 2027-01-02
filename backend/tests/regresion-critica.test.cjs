const assert = require('node:assert/strict');
const Module = require('node:module');
const { beforeEach, test } = require('node:test');
const { isDeepStrictEqual } = require('node:util');

const representante = {
  nombre_completo: 'Beatriz Prueba',
  domicilio: 'Domicilio ficticio',
  telefono: '0000000000',
  acreditacion: 'Carta de prueba',
};
const expedientes = [
  { id: 'uno', nombre: 'Paciente Uno', fecha_beneficio: '2026-02-15' },
  { id: 'dos', nombre: 'Paciente Dos', fecha_beneficio: '2026-05-15' },
];
const archivos = [
  { id: 'uno', tipoDocumento: 'Recibido', noOficio: 'OF-1', url: 'https://example.test/pdf' },
  { id: 'dos', tipoDocumento: 'Enviado', noOficio: 'OF-2' },
];
const destinos = {
  padron: { hojas: ['1er trimestre', '2do trimestre', '3er trimestre', '4to trimestre'], inicio: 12, columnas: 16 },
  clasico: { hojas: ['Datos'], inicio: 2, columnas: 22 },
  archivos: { hojas: ['MEMORANDUM ENVIADOS', 'CORRESPONDENCIA RECIBIDA', 'CORRESPONDENCIA ENVIADA'], inicio: 9, columnas: 14 },
};
const totalFilas = 20;
let detalle;
let bitacora;
let hojas;
let fallo;

function contenidoInicial({ hojas: nombres, inicio, columnas }) {
  return Object.fromEntries(nombres.map(nombre => [
    nombre,
    Array.from({ length: totalFilas }, (_, fila) => Array.from({ length: columnas + 1 }, (_, col) => {
      if (fila < inicio - 1) return 'Encabezado';
      if (col === columnas) return 'Fuera del reporte';
      return 'Dato anterior';
    })),
  ]));
}

function escribir(libro, rango, valores) {
  const coincidencia = /^'?([^!]+?)'?!A(\d+)/.exec(rango);
  assert.ok(coincidencia, rango);
  const [, nombre, primeraFila] = coincidencia;
  assert.ok(libro[nombre], nombre);
  for (const [i, fila] of valores.entries()) {
    const celdas = libro[nombre][Number(primeraFila) - 1 + i];
    assert.ok(celdas, rango);
    fila.forEach((valor, col) => { celdas[col] = valor; });
  }
}

function comprobarEscritura() {
  if (fallo === 'rechazo') throw new Error('Sheets simulado rechazó la escritura');
  if (fallo === 'cuota') throw Object.assign(new Error('Cuota simulada'), { response: { status: 429 } });
}

const sheets = {
  get: async ({ spreadsheetId }) => {
    const { hojas: nombres, columnas } = destinos[spreadsheetId];
    return { data: { sheets: nombres.map(title => ({
      properties: { title, gridProperties: { rowCount: totalFilas, columnCount: columnas + 1 } },
    })) } };
  },
  values: {
    // Los métodos individuales permiten detectar qué sucedía antes de la corrección.
    clear: async ({ spreadsheetId, range }) => {
      const { inicio, columnas } = destinos[spreadsheetId];
      escribir(hojas[spreadsheetId], range, Array(totalFilas - inicio + 1).fill(Array(columnas).fill('')));
    },
    update: async ({ spreadsheetId, range, resource }) => {
      comprobarEscritura();
      escribir(hojas[spreadsheetId], range, resource.values);
    },
    batchUpdate: async ({ spreadsheetId, requestBody }) => {
      assert.equal(requestBody.valueInputOption, 'USER_ENTERED');
      const staged = structuredClone(hojas[spreadsheetId]);
      for (const { range, values } of requestBody.data) escribir(staged, range, values);
      comprobarEscritura();
      hojas[spreadsheetId] = staged;
      if (fallo === 'respuesta perdida') throw new Error('Respuesta simulada perdida tras guardar');
    },
  },
};

const firestore = {
  collection: nombre => ({ doc: () => ({
    get: async () => ({
      exists: true,
      data: () => structuredClone(nombre === 'atendidos' ? expedientes[0] : detalle),
    }),
    set: async (cambios, options) => {
      assert.equal(nombre, 'expedientes_detalle');
      assert.equal(options.merge, true);
      detalle = { ...detalle, ...structuredClone(cambios) };
    },
  }) }),
};

// Inyectar dependencias antes de cargar los controladores evita clientes y credenciales reales.
function cargarControladores() {
  const load = Module._load;
  Module._load = function (id, parent, main) {
    if (id === 'googleapis') {
      return { google: { auth: { GoogleAuth: class {} }, sheets: () => ({ spreadsheets: sheets }) } };
    }
    if (id === '../../config/firebase') return firestore;
    if (id === '../models/archivoModel') return { obtenerTodos: async () => structuredClone(archivos) };
    if (id === '../services/loggerService') return { log: (...args) => bitacora.push(args) };
    if ([
      '../services/atendidoListService', '../services/atendidoMigrationService', '../services/googleDriveService',
      '../models/notificationModel', '../models/userModel',
    ].includes(id)) return {};
    return load.call(this, id, parent, main);
  };
  const env = {
    FIREBASE_CREDENTIALS: '{}',
    GOOGLE_SHEET_PADRON_ID: 'padron',
    GOOGLE_SHEET_CLASICO_ID: 'clasico',
    GOOGLE_SHEET_ARCHIVOS_ID: 'archivos',
  };
  const anterior = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
  Object.assign(process.env, env);
  try {
    const atendido = require('../src/controllers/atendidoController');
    const archivo = require('../src/controllers/archivoController');
    const modelo = require('../src/models/atendidoModel');
    modelo.getFullList = async () => structuredClone(expedientes);
    return { atendido, archivo, modelo, reportes: require('../src/services/googleSheetsService') };
  } finally {
    Module._load = load;
    for (const [key, value] of Object.entries(anterior)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

const { atendido, archivo, modelo, reportes } = cargarControladores();

beforeEach(() => {
  detalle = {};
  bitacora = [];
  fallo = null;
  hojas = Object.fromEntries(Object.entries(destinos).map(([id, destino]) => [id, contenidoInicial(destino)]));
});

async function llamar(controlador, body = {}) {
  const res = {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
  };
  await controlador({ params: { id: 'uno' }, query: {}, body, user: { id: 'prueba' } }, res);
  return res;
}

test('DAT-001 · Padrón conserva al representante incluso al recibir un formulario desactualizado', async () => {
  assert.equal((await llamar(atendido.addRepresentante, representante)).statusCode, 201);
  for (const valor of ['', 'Nombre anterior', { nombre_completo: 'Copia anterior' }]) {
    const res = await llamar(atendido.updateExpedienteDetalle, { ocupacion: 'Docente', representante: valor });
    assert.equal(res.statusCode, 200);
    assert.deepEqual(await modelo.getRepresentante('uno'), representante);
    assert.equal(detalle.ocupacion, 'Docente');
  }
  const cambios = { ...representante, telefono: '1111111111' };
  assert.equal((await llamar(atendido.updateRepresentante, cambios)).statusCode, 200);
  assert.deepEqual(await modelo.getRepresentante('uno'), cambios);
});

test('BUG-002 · Registro Clásico exporta un nombre estructurado, uno histórico y una celda vacía', async () => {
  await reportes.generarReporteClasico([
    { id: 'uno', no_asignado: '1', representante },
    { id: 'dos', no_asignado: '2', representante: 'Ana Histórica' },
    { id: 'tres', no_asignado: '3' },
  ]);
  assert.deepEqual(hojas.clasico.Datos.slice(1, 4).map(fila => fila[10]), ['Beatriz Prueba', 'Ana Histórica', '']);
});

const exportaciones = {
  padron: atendido.exportarExpedientesAPadron,
  clasico: atendido.exportarRegistroClasico,
  archivos: archivo.generarReporteExcel,
};

for (const [nombre, controlador] of Object.entries(exportaciones)) {
  for (const motivo of ['rechazo', 'cuota']) {
    test(`DAT-002 · ${nombre} conserva el reporte anterior ante ${motivo}`, async () => {
      const anterior = structuredClone(hojas[nombre]);
      fallo = motivo;
      const res = await llamar(controlador);
      assert.ok(isDeepStrictEqual(hojas[nombre], anterior), 'El contenido del reporte anterior debe permanecer completo');
      assert.equal(res.statusCode, 500);
      assert.equal(res.body.ok ?? res.body.success, false);
      assert.match(res.body.message ?? res.body.error, /No se pudo confirmar/);
      assert.deepEqual(bitacora, []);
    });
  }
}

test('DAT-002 · repetir una exportación cuya respuesta se perdió no duplica filas', async () => {
  const anterior = structuredClone(hojas.archivos);
  fallo = 'respuesta perdida';
  const perdido = await llamar(archivo.generarReporteExcel);
  assert.equal(perdido.statusCode, 500);
  assert.deepEqual(bitacora, []);
  const publicado = structuredClone(hojas.archivos);
  assert.notDeepEqual(publicado, anterior);
  const recibida = publicado['CORRESPONDENCIA RECIBIDA'];
  assert.equal(recibida[8][10], '=HYPERLINK("https://example.test/pdf", "OFICIO")');
  assert.equal(recibida[8][14], 'Fuera del reporte');
  assert.equal(recibida[9][1], '');

  fallo = null;
  const reintento = await llamar(archivo.generarReporteExcel);
  assert.equal(reintento.statusCode, 200);
  assert.equal(reintento.body.count, 2);
  assert.deepEqual(hojas.archivos, publicado);
  assert.equal(bitacora.length, 1);
});
