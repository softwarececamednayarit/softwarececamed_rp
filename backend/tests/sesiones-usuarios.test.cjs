const assert = require('node:assert/strict');
const { once } = require('node:events');
const Module = require('node:module');
const { after, before, beforeEach, test } = require('node:test');
const bcrypt = require('bcryptjs');
const express = require('express');

const claveInicial = 'Inicial-ficticia-2026';
const claveTemporal = 'Temporal-ficticia-2026';
const claveDefinitiva = 'Definitiva-ficticia-2026';
const hash = bcrypt.hashSync(claveInicial, 4);
let cuentas;
let lecturas;
let accesos;
let antesDeTransaccion;
let falloDeLectura;

function snapshot(id) {
  const cuenta = cuentas[id];
  return { id, exists: Boolean(cuenta), data: () => structuredClone(cuenta) };
}

const db = {
  collection(nombre) {
    assert.equal(nombre, 'usuarios');
    return {
      doc: id => ({
        get: async () => {
          lecturas++;
          if (falloDeLectura) throw Object.assign(new Error('Firestore simulado'), { code: 14 });
          return snapshot(id);
        },
        update: async cambios => { Object.assign(cuentas[id], cambios); },
      }),
      where: (campo, operador, valor) => ({
        limit: () => ({
          get: async () => {
            assert.equal(operador, '==');
            const ids = Object.keys(cuentas).filter(id => cuentas[id][campo] === valor);
            return { empty: ids.length === 0, docs: ids.map(snapshot) };
          },
        }),
      }),
      get: async () => ({ docs: Object.keys(cuentas).map(snapshot) }),
    };
  },
  runTransaction: async trabajo => {
    antesDeTransaccion?.();
    const cambios = [];
    const resultado = await trabajo({
      get: ref => ref.get(),
      update: (ref, datos) => cambios.push(() => ref.update(datos)),
    });
    for (const aplicar of cambios) await aplicar();
    return resultado;
  },
};

function crearApp() {
  const load = Module._load;
  const secret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'clave-local-exclusiva-de-la-prueba';
  Module._load = function (id, parent, main) {
    if (id === '../../config/firebase') return db;
    if (id === '../services/loggerService') return { log() {} };
    return load.call(this, id, parent, main);
  };
  try {
    const auth = require('../src/routes/authRoutes');
    const { verifyToken, requirePermission } = require('../src/middleware/authMiddleware');
    const app = express();
    app.use(express.json());
    app.use('/api/auth', auth);
    app.get('/api/prueba/recepcion', verifyToken, verifyToken, requirePermission('recepcion'), (req, res) => {
      accesos++;
      res.json({ id: req.user.id, role: req.user.role });
    });
    app.post('/api/prueba/archivo', verifyToken, (_req, res) => {
      accesos++;
      res.sendStatus(204);
    });
    return app;
  } finally {
    Module._load = load;
    if (secret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = secret;
  }
}

let server;
let url;
before(async () => {
  server = crearApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  url = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => new Promise(resolve => server.close(resolve)));
beforeEach(() => {
  cuentas = {
    operador: { email: 'operador@example.test', nombre: 'Operador', role: 'Operativo', permises: ['recepcion'], activo: true, password: hash },
    admin: { email: 'admin@example.test', nombre: 'Administración', role: 'Desarrollador', permises: [], activo: true, password: hash },
  };
  accesos = 0;
  lecturas = 0;
  antesDeTransaccion = null;
  falloDeLectura = false;
});

async function pedir(ruta, { cookie, method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(url + ruta, { method, headers, body: body && JSON.stringify(body) });
  const data = res.status === 204 ? null : await res.json();
  const setCookie = res.headers.get('set-cookie');
  return { status: res.status, data, setCookie, cookie: setCookie?.split(';')[0] };
}

async function iniciar(id = 'operador', password = claveInicial) {
  return pedir('/auth/login', { method: 'POST', body: { email: cuentas[id].email, password } });
}

function cambiar(cookie, currentPassword = claveTemporal, newPassword = claveDefinitiva) {
  return pedir('/auth/change-password', { cookie, method: 'POST', body: { currentPassword, newPassword } });
}

test('SEG-003 · desactivar invalida la cookie y reactivar no restaura la sesión anterior', async () => {
  const { cookie, setCookie } = await iniciar();
  assert.match(setCookie, /HttpOnly/i);
  assert.equal((await pedir('/prueba/recepcion', { cookie })).status, 200);
  const admin = (await iniciar('admin')).cookie;
  const ruta = '/auth/users/operador/status';
  assert.equal((await pedir(ruta, { cookie: admin, method: 'PATCH', body: { activo: false } })).status, 200);
  const revocada = await pedir('/prueba/recepcion', { cookie });
  assert.equal(revocada.status, 401);
  assert.equal(revocada.data.code, 'SESSION_REQUIRED');
  assert.equal(revocada.cookie, 'cecamed_session=');
  assert.equal((await iniciar()).status, 403);
  assert.equal((await pedir(ruta, { cookie: admin, method: 'PATCH', body: { activo: true } })).status, 200);
  assert.equal((await pedir('/auth/me', { cookie })).status, 401);
  assert.equal((await iniciar()).status, 200);
  assert.equal(accesos, 1);
});

test('SEG-003 · la misma sesión aplica permisos y rol vigentes y lee la cuenta una vez por petición', async () => {
  const { cookie } = await iniciar();
  assert.equal((await pedir('/prueba/recepcion', { cookie })).status, 200);
  const admin = (await iniciar('admin')).cookie;
  const editar = (role, permises) => pedir('/auth/users/operador', {
    cookie: admin, method: 'PUT',
    body: { email: cuentas.operador.email, nombre: 'Operador', role, permises },
  });
  assert.equal((await editar('Operativo', [])).status, 200);
  const denegada = await pedir('/prueba/recepcion', { cookie });
  assert.equal(denegada.status, 403);
  assert.equal(denegada.data.code, 'PERMISSION_REQUIRED');
  assert.deepEqual((await pedir('/auth/me', { cookie })).data.user.permises, []);
  assert.equal((await editar('Desarrollador', [])).status, 200);
  lecturas = 0;
  assert.equal((await pedir('/prueba/recepcion', { cookie })).data.role, 'Desarrollador');
  assert.equal(lecturas, 1);
  assert.equal((await editar('Operativo', [])).status, 200);
  assert.equal((await pedir('/prueba/recepcion', { cookie })).status, 403);
  assert.equal(accesos, 2);
});

test('SEG-004 · el reset revoca la sesión y la contraseña temporal solo permite completar el cambio', async () => {
  const anterior = (await iniciar()).cookie;
  const admin = (await iniciar('admin')).cookie;
  assert.equal((await pedir('/auth/users/operador/reset-password', {
    cookie: admin, method: 'PATCH', body: { newPassword: claveTemporal, requireChange: true },
  })).status, 200);
  assert.equal((await pedir('/auth/me', { cookie: anterior })).status, 401);
  assert.equal((await iniciar()).status, 401);
  const temporal = (await iniciar('operador', claveTemporal)).cookie;
  const perfil = (await pedir('/auth/me', { cookie: temporal })).data.user;
  assert.equal(perfil.mustChangePassword, true);
  assert.equal('password' in perfil, false);
  assert.equal('sessionVersion' in perfil, false);
  for (const [ruta, method] of [['/prueba/recepcion', 'GET'], ['/prueba/archivo', 'POST'], ['/auth/directory', 'GET']]) {
    const bloqueada = await pedir(ruta, { cookie: temporal, method });
    assert.equal(bloqueada.status, 403);
    assert.equal(bloqueada.data.code, 'PASSWORD_CHANGE_REQUIRED');
  }
  assert.equal((await cambiar(temporal, 'Incorrecta-ficticia')).status, 401);
  assert.equal((await cambiar(temporal, claveTemporal, claveTemporal)).status, 400);
  assert.equal((await pedir('/auth/me', { cookie: temporal })).data.user.mustChangePassword, true);
  const actualizada = await cambiar(temporal);
  assert.equal(actualizada.status, 200);
  assert.equal(actualizada.data.user.mustChangePassword, false);
  assert.equal((await pedir('/auth/me', { cookie: temporal })).status, 401);
  assert.equal((await pedir('/prueba/recepcion', { cookie: actualizada.cookie })).status, 200);
  assert.equal((await iniciar('operador', claveTemporal)).status, 401);
  assert.equal((await iniciar('operador', claveDefinitiva)).status, 200);
  assert.equal(accesos, 1);
});

test('SEG-004 · una cuenta que ya requiere cambio puede cerrar sesión, incluso como Desarrollador', async () => {
  cuentas.admin.mustChangePassword = true;
  const { cookie } = await iniciar('admin');
  assert.equal((await pedir('/auth/users', { cookie })).data.code, 'PASSWORD_CHANGE_REQUIRED');
  const salida = await pedir('/auth/logout', { cookie, method: 'POST' });
  assert.equal(salida.status, 204);
  assert.equal(salida.cookie, 'cecamed_session=');
  assert.equal(accesos, 0);
});

test('SEG-003 · un cambio concurrente de la cuenta impide reemplazar la contraseña desde una sesión ya revocada', async () => {
  const { cookie } = await iniciar();
  antesDeTransaccion = () => { cuentas.operador.sessionVersion = 'nueva-version-de-prueba'; };
  const res = await cambiar(cookie, claveInicial);
  assert.equal(res.status, 401);
  assert.equal(res.data.code, 'SESSION_REQUIRED');
  assert.equal(cuentas.operador.password, hash);
});

test('SEG-003 · si Firestore no responde, la API no concede acceso ni elimina la cookie', async () => {
  const { cookie } = await iniciar();
  falloDeLectura = true;
  const res = await pedir('/prueba/recepcion', { cookie });
  assert.equal(res.status, 503);
  assert.equal(res.cookie, undefined);
  assert.equal(accesos, 0);
});
