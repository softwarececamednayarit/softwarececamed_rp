import { expect, test } from '@playwright/test';

const representante = {
  nombre_completo: 'Beatriz Prueba',
  domicilio: 'Domicilio ficticio',
  telefono: '0000000000',
  acreditacion: 'Carta de prueba',
};

const expediente = {
  id: 'prueba',
  nombre: 'Paciente',
  apellido_paterno: 'Sintético',
  fecha_recepcion: '2026-02-15',
  tipo: 'Gestión',
};

async function simularApi(page, baseURL, responder) {
  await page.route(url => url.origin !== baseURL || url.pathname.startsWith('/api/'), async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== baseURL) return route.abort();
    if (url.pathname === '/api/auth/me') {
      return route.fulfill({ json: { user: {
        id: 'operador-prueba',
        nombre: 'Operador de prueba',
        role: 'Operativo',
        permises: ['atendidos', 'padron', 'gestion', 'archivos'],
      } } });
    }
    const response = await responder(url, request);
    return route.fulfill(response ?? { json: { ok: true, success: true, data: [] } });
  });
}

const boton = (page, name) => page.getByRole('button', { name, exact: true });
const texto = (page, value) => page.getByText(value, { exact: true });
const fila = (page) => page.getByRole('row').filter({ hasText: 'Paciente Sintético' });

function contadores(gestiones) {
  return { total: 103, firstYear: 2020, periodTotal: gestiones, gestiones,
    quejas: 0, dictamenes: 0, orientaciones: 0, totalAsesorias: 0,
    asesoriaInmediata: 0, asesoriaGeneral: 0 };
}

test('BUG-001 · el listado sobrevive a contadores pendientes, fallidos y al cambio de periodo', async ({ page, baseURL }) => {
  const pendiente = Promise.withResolvers();
  let responderContadores = () => pendiente.promise;
  const errores = [];
  page.on('pageerror', error => errores.push(error.message));
  await simularApi(page, baseURL, url => {
    if (url.pathname.endsWith('/listado')) {
      return { json: { data: [expediente], count: 1, nextCursor: null } };
    }
    if (url.pathname.endsWith('/contadores')) return responderContadores(url);
  });

  try {
    await page.goto('/atendidos', { waitUntil: 'commit' });
    await expect(page.getByRole('heading', { name: 'Panel de Atendidos' })).toBeVisible({ timeout: 15_000 });
    await expect(fila(page)).toBeVisible();
    await expect(texto(page, 'Cargando contadores…')).toBeVisible();
  } finally {
    pendiente.resolve({ json: contadores(0) });
  }
  await expect(texto(page, 'Total del periodo: 0')).toBeVisible();

  responderContadores = () => ({ status: 503, json: {} });
  await boton(page, 'Sincronizar').click();
  await expect(texto(page, 'No se pudieron cargar los contadores. Usa Sincronizar para reintentar.')).toBeVisible();
  await expect(fila(page)).toBeVisible();
  await expect(texto(page, 'Total del periodo: —')).toBeVisible();

  responderContadores = url => ({ json: contadores(url.searchParams.get('anio') === 'all' ? 7 : 0) });
  await page.getByLabel('Año de recepción').selectOption('all');
  await expect(texto(page, 'Total del periodo: 7')).toBeVisible();
  await expect(fila(page)).toBeVisible();
  await expect(texto(page, '103')).toBeVisible();
  expect(errores).toEqual([]);
});

function simularExpediente(datos, envios = []) {
  let guardado = structuredClone(datos);
  return (url, request) => {
    if (url.pathname.endsWith('/padron/completo')) return { json: { ok: true, data: [guardado] } };
    if (url.pathname.endsWith('/prueba/completo')) return { json: { ok: true, data: guardado } };
    if (url.pathname.endsWith('/prueba/representante')) {
      guardado = { ...guardado, representante: request.postDataJSON() };
      return { json: { representante: guardado.representante } };
    }
    if (url.pathname.endsWith('/prueba/padron')) {
      const payload = request.postDataJSON();
      envios.push(payload);
      // Un servidor antiguo aplica el formulario tal como lo recibe.
      guardado = { ...guardado, ...payload };
      return { json: { success: true } };
    }
  };
}

test('DAT-001 · guardar Padrón tras el alta conserva al representante al volver a consultar', async ({ page, baseURL }) => {
  const envios = [];
  await simularApi(page, baseURL, simularExpediente(expediente, envios));
  await page.goto('/padron');
  await fila(page).getByTitle('Ver Detalle').click();
  await boton(page, 'Representante Legal').click();
  await boton(page, 'Agregar Representante').click();
  for (const [campo, valor] of Object.entries(representante)) {
    await page.locator(`input[name="${campo}"]`).fill(valor);
  }
  await boton(page, 'Guardar').click();
  await expect(texto(page, representante.nombre_completo)).toBeVisible();

  await boton(page, 'Padrón y Clasificación').click();
  await boton(page, 'Editar Datos').click();
  await page.locator('textarea[name="observaciones_servicio"]').fill('Edición de prueba');
  await boton(page, 'Guardar Cambios').click();
  await expect.poll(() => envios.length).toBe(1);
  expect(envios[0]).toHaveProperty('observaciones_servicio', 'Edición de prueba');
  expect(envios[0]).not.toHaveProperty('representante');

  await page.reload();
  await fila(page).getByTitle('Ver Detalle').click();
  await boton(page, 'Representante Legal').click();
  for (const valor of Object.values(representante)) {
    await expect(texto(page, valor)).toBeVisible();
  }
});

for (const [formato, dato, nombre] of [
  ['estructurado', representante, representante.nombre_completo],
  ['histórico', 'Ana Histórica', 'Ana Histórica'],
]) {
  test(`BUG-002 · Padrón muestra el representante ${formato} en ambas pestañas`, async ({ page, baseURL }) => {
    await simularApi(page, baseURL, simularExpediente({ ...expediente, representante: dato }));
    await page.goto('/padron');
    await fila(page).getByTitle('Ver Detalle').click();
    await expect(texto(page, nombre)).toBeVisible();
    await boton(page, 'Representante Legal').click();
    await expect(texto(page, nombre)).toBeVisible();
  });
}

for (const [ruta, finalRutaApi, nombre, iniciar, confirmar] of [
  ['/padron', '/padron/exportar', 'Padrón', 'Generar Reporte Padrón', 'Sí, generar reporte'],
  ['/gestion', '/clasico/exportar', 'Registro Clásico', 'Generar Registro', 'Sí, generar registro'],
  ['/archivos', '/generarReporte', 'Archivos', 'Generar Reporte'],
]) {
  test(`DAT-002 · ${nombre} muestra el error de exportación y permite reintentar`, async ({ page, baseURL }) => {
    const mensaje = `No se pudo confirmar la actualización de ${nombre} en Google Sheets. Consulta la hoja antes de reintentar.`;
    await simularApi(page, baseURL, url => {
      if (!url.pathname.endsWith(finalRutaApi)) return;
      const json = nombre === 'Archivos' ? { success: false, error: mensaje } : { ok: false, message: mensaje };
      return { status: 500, json };
    });
    await page.goto(ruta);
    await boton(page, iniciar).click();
    if (confirmar) await boton(page, confirmar).click();
    await expect(texto(page, mensaje)).toBeVisible();
    await expect(page.getByText(/¡Reporte generado!|¡Éxito!|Reporte generado \(\d+ registros\)/)).toHaveCount(0);
    await expect(boton(page, iniciar)).toBeEnabled();
  });
}
