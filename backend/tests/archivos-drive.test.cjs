const assert = require('node:assert/strict');
const { once } = require('node:events');
const Module = require('node:module');
const { Readable } = require('node:stream');
const { after, before, beforeEach, test } = require('node:test');
const express = require('express');

const folderMime = 'application/vnd.google-apps.folder';
const propietario = { id: 'usuario-ficticio', role: 'Operativo', nombre: 'Prueba' };
const accesoCuenta = { id: 'cuenta-oauth', type: 'user' };
const inicio = () => ({
  superior: { id: 'superior', mimeType: folderMime, parents: [] },
  raiz: { id: 'raiz', mimeType: folderMime, parents: ['superior'] },
  operativos: { id: 'operativos', name: 'Operativo', mimeType: folderMime, parents: ['raiz'] },
});
let objetos;
let permisos;
let datos;
let transacciones;
let numeroId;
let intentos;
let fallo;
let filas;

const error = (code) => Object.assign(new Error('Fallo simulado'), { code });
const pdfs = () => Object.values(objetos).filter(objeto => objeto.mimeType === 'application/pdf');
const registros = () => Object.entries(datos).filter(([key]) => /^archivos\/[^/]+$/.test(key));
const historial = () => Object.keys(datos).filter(key => key.endsWith('/historial/creacion'));
const bitacora = () => Object.keys(datos).filter(key => key.startsWith('bitacora/'));

function ref(path) {
  return {
    path, id: path.split('/').at(-1),
    collection: name => collection(`${path}/${name}`),
    get: async () => ({ exists: Object.hasOwn(datos, path), data: () => structuredClone(datos[path]) }),
  };
}

function collection(path, filtros = []) {
  return {
    doc: id => ref(`${path}/${id}`),
    where(campo, operador, valor) {
      assert.equal(operador, '==');
      return collection(path, [...filtros, [campo, valor]]);
    },
    orderBy: () => ({
      get: async () => {
        const docs = registros().filter(([, data]) => filtros.every(([campo, valor]) => data[campo] === valor))
          .map(([key, data]) => ({ id: key.split('/').at(-1), data: () => structuredClone(data) }));
        return { docs, empty: !docs.length };
      },
    }),
    add: async data => { datos[`${path}/evento-${Object.keys(datos).length}`] = data; },
  };
}

const db = {
  collection,
  runTransaction(trabajo) {
    const siguiente = transacciones.then(async () => {
      const cambios = [];
      const resultado = await trabajo({
        get: referencia => referencia.get(),
        update: (referencia, data) => cambios.push([referencia.path, data, true]),
        set: (referencia, data) => cambios.push([referencia.path, data, false]),
      });
      if (fallo === 'reserva' && cambios.some(([, data]) => data.estado === 'carga_pendiente')) throw error(14);
      const publicando = cambios.some(([, data]) => data.estado === 'activo');
      if (publicando && ['metadatos', 'historial', 'bitacora'].includes(fallo)) {
        assert.ok(cambios.some(([path]) => path.includes('/historial/creacion')));
        assert.ok(cambios.some(([path]) => path.startsWith('bitacora/')));
        throw error(14);
      }
      for (const [path, data, merge] of cambios) datos[path] = merge ? { ...datos[path], ...data } : data;
      if (publicando && fallo === 'confirmacion-firestore') throw error(14);
      return resultado;
    });
    transacciones = siguiente.catch(() => {});
    return siguiente;
  },
};

const drive = {
  about: { get: async () => ({ data: { user: { permissionId: 'cuenta-oauth' } } }) },
  permissions: {
    list: async ({ fileId, pageToken }) => {
      if (fallo === 'permisos') throw error(503);
      if (['permiso-posterior', 'permiso-y-limpieza'].includes(fallo) && objetos[fileId]?.mimeType === 'application/pdf') {
        return { data: { permissions: [{ type: 'anyone' }] } };
      }
      const lista = permisos[fileId] ?? [accesoCuenta];
      return pageToken
        ? { data: { permissions: lista.slice(1) } }
        : { data: { permissions: lista.slice(0, 1), nextPageToken: lista.length > 1 ? 'p2' : undefined } };
    },
  },
  files: {
    generateIds: async () => ({ data: { ids: [`reservado-${++numeroId}`] } }),
    list: async () => ({ data: { files: Object.values(objetos).filter(item => item.name === 'Operativo' && item.mimeType === folderMime) } }),
    get: async ({ fileId, alt }) => {
      if (!objetos[fileId]) throw error(404);
      if (fallo === 'respuesta-drive-perdida' && objetos[fileId].mimeType === 'application/pdf') throw error(503);
      return { data: alt === 'media' ? Readable.from([Buffer.from('%PDF-prueba')]) : structuredClone(objetos[fileId]) };
    },
    create: async ({ requestBody, media }) => {
      if (media) {
        intentos.push(requestBody.id);
        assert.ok(registros().some(([, data]) => data.estado === 'carga_pendiente' && data.driveId === requestBody.id));
        if (fallo === 'transferencia') throw error(503);
        for await (const _chunk of media.body) { /* Consumir el flujo como lo haría Drive. */ }
      }
      if (objetos[requestBody.id]) throw error(409);
      objetos[requestBody.id] = { ...requestBody, ...(media && { mimeType: media.mimeType }) };
      if (media && fallo === 'respuesta-drive-perdida') throw error(503);
      return { data: { id: requestBody.id } };
    },
    delete: async ({ fileId }) => {
      assert.equal(objetos[fileId].mimeType, 'application/pdf');
      if (fallo === 'permiso-y-limpieza') throw error(503);
      delete objetos[fileId];
    },
  },
};

function crearApp() {
  const load = Module._load;
  Module._load = function (id, parent, main) {
    if (id === '../../config/firebase') return db;
    if (id === '../middleware/authMiddleware') return {
      verifyToken: (req, _res, next) => { req.user = propietario; next(); },
    };
    if (id === '../models/userModel' || id === '../models/notificationModel') return {};
    if (id === 'googleapis') return { google: {
      auth: { OAuth2: class { setCredentials() {} }, GoogleAuth: class {} },
      drive: () => drive,
      sheets: () => ({ spreadsheets: { values: {
        clear: async () => {},
        update: async ({ resource }) => { filas.push(...resource.values); },
      } } }),
    } };
    return load.call(this, id, parent, main);
  };
  const env = {
    FIREBASE_CREDENTIALS: '{}',
    DRIVE_MAIN_FOLDER_ID: 'raiz',
    DRIVE_UPLOAD_ALLOWED_USERS: 'autorizado@example.test',
    SACRE_PUBLIC_URL: 'https://sacre.example.test',
  };
  const anteriores = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
  Object.assign(process.env, env);
  try {
    const app = express();
    app.use('/archivos', require('../src/routes/archivoRoutes'));
    return app;
  } finally {
    Module._load = load;
    // La carpeta, la lista de usuarios y la URL se consultan en cada operación.
    if (anteriores.FIREBASE_CREDENTIALS === undefined) delete process.env.FIREBASE_CREDENTIALS;
    else process.env.FIREBASE_CREDENTIALS = anteriores.FIREBASE_CREDENTIALS;
  }
}

let server;
let url;
before(async () => {
  server = crearApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  url = `http://127.0.0.1:${server.address().port}/archivos`;
});
after(() => new Promise(resolve => server.close(resolve)));
beforeEach(() => {
  objetos = inicio();
  permisos = {};
  datos = {};
  intentos = [];
  filas = [];
  fallo = null;
  numeroId = 0;
  transacciones = Promise.resolve();
});

async function subir(noOficio = 'OF-1') {
  const form = new FormData();
  form.set('archivo', new Blob(['%PDF-prueba'], { type: 'application/pdf' }), 'Prueba.pdf');
  form.set('noOficio', noOficio);
  form.set('hash', 'hash-no-confiable-del-cliente');
  const res = await fetch(url + '/subir', { method: 'POST', body: form });
  return { status: res.status, body: await res.json() };
}

function comprobarPublicacion(id) {
  assert.equal(pdfs().length, 1);
  assert.equal(registros().length, 1);
  assert.equal(historial().length, 1);
  assert.equal(bitacora().length, 1);
  const registro = datos[`archivos/${id}`];
  assert.equal(registro.estado, 'activo');
  assert.equal(registro.driveId, pdfs()[0].id);
  assert.deepEqual(registro.permisos, [propietario.id]);
  assert.equal(registro.url, undefined);
  assert.match(registro.hash, /^[a-f0-9]{64}$/);
}

test('SEG-005 · solo admite cuentas individuales autorizadas y abre el PDF desde SACRE', async () => {
  permisos.operativos = [accesoCuenta, { type: 'user', emailAddress: 'autorizado@example.test' }];
  const res = await subir();
  assert.equal(res.status, 200);
  comprobarPublicacion(res.body.id);
  const pdf = await fetch(`${url}/${res.body.id}/pdf`);
  assert.equal(pdf.status, 200);
  assert.equal(await pdf.text(), '%PDF-prueba');
  datos['archivos/historico'] = { estado: 'activo', tipoDocumento: 'Recibido', url: 'https://drive.example.test/historico' };
  const reporte = await fetch(url + '/generarReporte');
  assert.equal(reporte.status, 200);
  assert.ok(filas.some(fila => fila[10] === `=HYPERLINK("https://sacre.example.test/archivos?pdf=${res.body.id}", "OFICIO")`));
  assert.ok(filas.some(fila => fila[10] === '=HYPERLINK("https://drive.example.test/historico", "OFICIO")'));
});

test('SEG-005 · bloquea acceso público heredado, dominios, grupos y correos sin autorización', async () => {
  for (const [lugar, permiso] of [
    ['superior', { type: 'anyone' }],
    ['raiz', { type: 'domain' }],
    ['operativos', { type: 'group', emailAddress: 'autorizado@example.test' }],
    ['operativos', { type: 'user', emailAddress: 'externo@example.test' }],
  ]) {
    permisos = { [lugar]: [accesoCuenta, permiso] };
    assert.equal((await subir()).status, 409, permiso.type);
    assert.equal(pdfs().length, 0);
    assert.equal(intentos.length, 0);
  }
  fallo = 'permisos';
  assert.equal((await subir()).status, 503);
  assert.equal(intentos.length, 0);
});

test('SEG-005 · retira un PDF nuevo si sus permisos efectivos resultan inseguros', async () => {
  fallo = 'permiso-posterior';
  assert.equal((await subir()).status, 409);
  assert.equal(pdfs().length, 0);
  assert.equal(registros()[0][1].estado, 'carga_bloqueada');
  assert.equal(historial().length, 0);
  fallo = null;
  const res = await subir();
  assert.equal(res.status, 200);
  comprobarPublicacion(res.body.id);
  assert.equal(new Set(intentos).size, 2);
});

for (const etapa of ['reserva', 'transferencia', 'respuesta-drive-perdida', 'metadatos', 'historial', 'bitacora', 'confirmacion-firestore']) {
  test(`DAT-008 · el reintento tras ${etapa} no duplica ni pierde la referencia del PDF`, async () => {
    fallo = etapa;
    assert.equal((await subir()).status, 503);
    for (const pdf of pdfs()) assert.ok(registros().some(([, registro]) => registro.driveId === pdf.id));
    if (etapa === 'reserva') {
      assert.equal(intentos.length, 0);
      assert.equal(registros().length, 0);
    } else if (etapa !== 'confirmacion-firestore') {
      assert.equal(registros()[0][1].estado, 'carga_pendiente');
      assert.equal(historial().length, 0);
      assert.equal(bitacora().length, 0);
      const lista = await (await fetch(url + '/mis-archivos')).json();
      assert.equal(lista.success, true);
      assert.equal(lista.count, 0);
    }
    fallo = null;
    const res = await subir();
    assert.equal(res.status, 200);
    assert.deepEqual(await subir(), res);
    comprobarPublicacion(res.body.id);
    assert.equal(new Set(intentos).size, 1);
  });
}

test('DAT-008 · dos cargas simultáneas comparten carpeta, PDF, registro e historial', async () => {
  delete objetos.operativos;
  const [primera, segunda] = await Promise.all([subir(), subir()]);
  assert.equal(primera.status, 200);
  assert.deepEqual(segunda, primera);
  assert.equal(Object.values(objetos).filter(item => item.name === 'Operativo').length, 1);
  comprobarPublicacion(primera.body.id);
  assert.equal(new Set(intentos).size, 1);
});

test('SEG-005 y DAT-008 · si falla el retiro por privacidad, el reintento limpia el PDF bloqueado antes de reemplazarlo', async () => {
  fallo = 'permiso-y-limpieza';
  assert.equal((await subir()).status, 503);
  const anterior = pdfs()[0].id;
  assert.equal(registros()[0][1].driveId, anterior);
  assert.equal(registros()[0][1].estado, 'carga_bloqueada');
  assert.equal(historial().length, 0);
  fallo = null;
  const res = await subir();
  assert.equal(res.status, 200);
  comprobarPublicacion(res.body.id);
  assert.equal(objetos[anterior], undefined);
});
