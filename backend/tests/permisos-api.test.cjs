const assert = require('node:assert/strict');
const { once } = require('node:events');
const Module = require('node:module');
const { Readable } = require('node:stream');
const { after, before, beforeEach, test } = require('node:test');
const express = require('express');

const perfil = (id, permises = [], role = 'Operativo') => ({ id, nombre: id, role, permises });
const perfiles = {
  dueña: perfil('dueña'),
  invitado: perfil('invitado'),
  ajeno: perfil('ajeno'),
  delegado: perfil('delegado', ['usuarios']),
  recepcion: perfil('recepcion', ['recepcion']),
  exportador: perfil('exportador', ['exportar_archivos']),
  desarrollo: perfil('desarrollo', [], 'Desarrollador'),
};
let datos;
let efectos;
let consultas;

function snapshot(coleccion, id) {
  const registro = datos[coleccion]?.[id];
  return { id, exists: Boolean(registro), data: () => structuredClone(registro) };
}

function collection(nombre, filtros = []) {
  return {
    where: (campo, operador, valor) => collection(nombre, [...filtros, [campo, operador, valor]]),
    orderBy: () => collection(nombre, filtros),
    get: async () => {
      consultas.push(nombre);
      const docs = Object.entries(datos[nombre] ?? {}).filter(([, registro]) =>
        filtros.every(([campo, operador, valor]) => operador === '=='
          ? registro[campo] === valor
          : registro[campo]?.includes(valor))
      ).map(([id]) => snapshot(nombre, id));
      return { docs, empty: docs.length === 0 };
    },
    doc: id => ({
      get: async () => snapshot(nombre, id),
      update: async cambios => {
        efectos.push(`${nombre}:actualizar`);
        Object.assign(datos[nombre][id], cambios);
      },
      collection: sub => collection(`${nombre}/${id}/${sub}`),
    }),
    add: async registro => {
      efectos.push(`${nombre}:agregar`);
      const id = `nuevo-${efectos.length}`;
      (datos[nombre] ??= {})[id] = registro;
      return { id };
    },
  };
}

const db = {
  collection,
  runTransaction: async trabajo => {
    const cambios = [];
    const resultado = await trabajo({
      get: referencia => referencia.get(),
      update: (referencia, payload) => cambios.push(() => referencia.update(payload)),
    });
    for (const aplicar of cambios) await aplicar();
    return resultado;
  },
};

const registrar = (operacion, resultado) => async () => {
  efectos.push(operacion);
  return resultado;
};

function montarApp() {
  const carga = Module._load;
  Module._load = function (id, parent, main) {
    if (id === '../../config/firebase') return db;
    if (id === '../services/sessionService') {
      return { readSession: req => perfiles[req.get('X-Perfil-Prueba')] };
    }
    if (id === '../services/googleDriveService') return {
      getFileStream: async () => {
        efectos.push('drive:leer');
        return Readable.from([Buffer.from('%PDF-simulado')]);
      },
      actualizarNombreArchivo: registrar('drive:renombrar'),
      getOrCreateFolder: registrar('drive:carpeta', 'carpeta-ficticia'),
      uploadFile: registrar('drive:subir', { id: 'drive-ficticio', webViewLink: 'https://example.test/documento' }),
    };
    if (id === '../services/googleSheetsService') return {
      agregarAAgenda: registrar('sheets:agenda'),
      generarReporteArchivos: registrar('sheets:archivos', { count: 1, url: 'https://example.test/reporte' }),
    };
    if (id === '../services/emailService') return { enviarCorreoNotificacion: registrar('correo') };
    if (id === '../services/loggerService') return { log: () => efectos.push('bitácora') };
    if (id === '../models/userModel') return { findById: async id => perfiles[id] };
    if (id === '../models/solicitudModel') return {
      obtenerPorStatus: registrar('solicitud:listar', [{ id: 'solicitud-ficticia' }]),
      agregarSeguimiento: registrar('solicitud:seguimiento', {}),
      marcarComoAgendado: registrar('solicitud:agendar'),
      softDelete: registrar('solicitud:descartar'),
      restaurar: registrar('solicitud:recuperar'),
    };
    return carga.call(this, id, parent, main);
  };

  try {
    const app = express();
    app.use(express.json());
    app.use('/archivos', require('../src/routes/archivoRoutes'));
    app.use('/notificaciones', require('../src/routes/notificacionRoutes'));
    app.use('/solicitudes', require('../src/routes/solicitudesRoutes'));
    return app;
  } finally {
    Module._load = carga;
  }
}

let servidor;
let baseURL;
before(async () => {
  servidor = montarApp().listen(0, '127.0.0.1');
  await once(servidor, 'listening');
  baseURL = `http://127.0.0.1:${servidor.address().port}`;
});
after(() => new Promise(resolve => servidor.close(resolve)));
beforeEach(() => {
  efectos = [];
  consultas = [];
  const archivo = { id: 'oficio', propietarioId: 'dueña', permisos: ['invitado', 'General'], driveId: 'ficticio', estado: 'activo', nombreOriginal: 'Oficio.pdf' };
  datos = {
    archivos: {
      oficio: archivo,
      borrado: { ...archivo, id: 'borrado', estado: 'borrado' },
    },
    'archivos/oficio/historial': { nota: { descripcion: 'Historial de prueba' } },
    notificaciones: {
      aviso: { usuarioId: 'invitado', leida: false, mensaje: 'Aviso de prueba' },
      otro: { usuarioId: 'ajeno', leida: false, mensaje: 'Otro aviso de prueba' },
    },
  };
});

async function enviar(identidad, [method, url, cuerpo]) {
  const headers = identidad ? { 'X-Perfil-Prueba': identidad } : {};
  const opciones = { method, headers };
  if (cuerpo instanceof FormData) opciones.body = cuerpo;
  else if (cuerpo) {
    headers['Content-Type'] = 'application/json';
    opciones.body = JSON.stringify(cuerpo);
  }
  const res = await fetch(baseURL + url, opciones);
  const body = res.headers.get('Content-Type')?.startsWith('application/json') ? await res.json() : await res.text();
  return { status: res.status, body };
}

const lectura = [['GET', '/archivos/oficio/pdf'], ['GET', '/archivos/oficio/historial']];
const escritura = [
  ['PUT', '/archivos/oficio', { nombreOriginal: 'Corregido.pdf' }],
  ['POST', '/archivos/oficio/historial', { descripcion: 'Nota de prueba' }],
  ['PATCH', '/archivos/oficio/permisos', { permisos: ['invitado', 'ajeno'] }],
  ['PATCH', '/archivos/oficio/eliminar'],
];
const reporte = ['GET', '/archivos/generarReporte'];
const solicitudes = [
  [['GET', '/solicitudes'], ['solicitud:listar']],
  [['PATCH', '/solicitudes/prueba/seguimiento', { status_llamada: 'contactado' }], ['solicitud:seguimiento', 'bitácora']],
  [['POST', '/solicitudes/prueba/agendar', { datos_completos: { correoElectronico: 'prueba@example.test' } }], ['sheets:agenda', 'solicitud:agendar', 'bitácora', 'correo']],
  [['PATCH', '/solicitudes/prueba/descartar', { motivo: 'Prueba' }], ['solicitud:descartar', 'bitácora']],
  [['PATCH', '/solicitudes/prueba/recuperar'], ['solicitud:recuperar', 'bitácora']],
];

test('las tres APIs rechazan peticiones sin sesión antes de consultar o escribir', async () => {
  for (const operacion of [...lectura, ...escritura, reporte, ['POST', '/archivos/subir'],
    ['GET', '/notificaciones/no-leidas'], ['PATCH', '/notificaciones/aviso/leer'],
    ...solicitudes.map(([op]) => op)]) {
    assert.equal((await enviar(null, operacion)).status, 401, operacion[1]);
  }
  assert.deepEqual(efectos, []);
  assert.deepEqual(consultas, []);
});

test('SEG-001 · PDF e historial se limitan al propietario y al invitado mientras dure el acceso', async () => {
  for (const op of lectura) {
    for (const perfilId of ['ajeno', 'delegado', 'desarrollo', 'exportador']) {
      assert.equal((await enviar(perfilId, op)).status, 403, perfilId);
    }
    for (const perfilId of ['dueña', 'invitado']) {
      const { status, body } = await enviar(perfilId, op);
      assert.equal(status, 200);
      if (op[1].endsWith('/pdf')) assert.equal(body, '%PDF-simulado');
      else assert.equal(body.data[0].descripcion, 'Historial de prueba');
    }
  }
  await enviar('dueña', ['PATCH', '/archivos/oficio/permisos', { permisos: [] }]);
  efectos.length = 0;
  consultas.length = 0;
  for (const op of lectura) assert.equal((await enviar('invitado', op)).status, 403);
  assert.deepEqual(efectos, []);
  assert.deepEqual(consultas, []);
});

test('SEG-001 · solo el propietario modifica un documento activo', async () => {
  for (const [metodo, ruta, body] of [...escritura, ...lectura]) {
    for (const id of ['borrado', 'inexistente']) {
      assert.equal((await enviar('dueña', [metodo, ruta.replace('oficio', id), body])).status, 404);
    }
  }
  for (const id of ['invitado', 'ajeno', 'delegado', 'desarrollo']) {
    for (const op of escritura) assert.equal((await enviar(id, op)).status, 403, id);
  }
  assert.deepEqual(efectos, []);
  for (const op of escritura) assert.equal((await enviar('dueña', op)).status, 200, op[1]);
  assert.equal(datos.archivos.oficio.nombreOriginal, 'Corregido.pdf');
  assert.equal(datos.archivos.oficio.estado, 'borrado');
  assert.ok(efectos.includes('drive:renombrar'));
  assert.ok(efectos.includes('archivos/oficio/historial:agregar'));
  assert.ok(efectos.includes('notificaciones:agregar'));
});

test('SEG-001 · los listados aplican propiedad, acceso compartido y papelera; la carga sigue disponible con sesión', async () => {
  for (const [id, ruta, esperados] of [
    ['dueña', 'mis-archivos', ['oficio']], ['ajeno', 'mis-archivos', []],
    ['invitado', 'compartidos', ['oficio']], ['ajeno', 'compartidos', []],
    ['dueña', 'papelera', ['borrado']], ['invitado', 'papelera', []],
  ]) {
    const res = await enviar(id, ['GET', `/archivos/${ruta}`]);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data.map(archivo => archivo.id), esperados);
  }
  const form = new FormData();
  form.set('archivo', new Blob(['%PDF-simulado'], { type: 'application/pdf' }), 'Prueba.pdf');
  form.set('hash', 'valor-ficticio');
  const subida = await enviar('ajeno', ['POST', '/archivos/subir', form]);
  assert.equal(subida.status, 200);
  assert.equal(datos.archivos[subida.body.id].propietarioId, 'ajeno');
});

test('SEG-001 · el reporte global exige el permiso específico o el perfil Desarrollador', async () => {
  for (const id of ['dueña', 'invitado', 'ajeno', 'recepcion', 'delegado']) {
    assert.equal((await enviar(id, reporte)).status, 403, id);
  }
  assert.deepEqual(consultas, []);
  assert.deepEqual(efectos, []);
  for (const id of ['exportador', 'desarrollo']) assert.equal((await enviar(id, reporte)).status, 200);
  assert.deepEqual(efectos, ['sheets:archivos', 'bitácora', 'sheets:archivos', 'bitácora']);
});

test('SEG-001 · cada destinatario lista y confirma únicamente sus avisos', async () => {
  const avisos = ['GET', '/notificaciones/no-leidas'];
  const leer = ['PATCH', '/notificaciones/aviso/leer'];
  for (const [id, esperados] of [['invitado', ['aviso']], ['ajeno', ['otro']], ['desarrollo', []]]) {
    assert.deepEqual((await enviar(id, avisos)).body.data.map(aviso => aviso.id), esperados);
  }
  for (const id of ['dueña', 'ajeno', 'desarrollo']) {
    assert.equal((await enviar(id, leer)).status, 404, id);
  }
  assert.equal((await enviar('invitado', ['PATCH', '/notificaciones/ausente/leer'])).status, 404);
  assert.deepEqual(efectos, []);
  assert.equal(datos.notificaciones.aviso.leida, false);
  assert.equal((await enviar('invitado', leer)).status, 200);
  assert.equal((await enviar('invitado', leer)).status, 200);
  assert.deepEqual(efectos, ['notificaciones:actualizar']);
  assert.deepEqual((await enviar('invitado', avisos)).body.data, []);
});

test('SEG-002 · las cinco operaciones de Recepción aplican el permiso antes de producir efectos', async () => {
  for (const [op, esperados] of solicitudes) {
    for (const id of ['ajeno', 'delegado', 'exportador']) {
      assert.equal((await enviar(id, op)).status, 403, `${id}: ${op[1]}`);
    }
    assert.deepEqual(efectos, []);
    for (const id of ['recepcion', 'desarrollo']) {
      assert.equal((await enviar(id, op)).status, 200, op[1]);
      assert.deepEqual(efectos.splice(0), esperados);
    }
  }
});
