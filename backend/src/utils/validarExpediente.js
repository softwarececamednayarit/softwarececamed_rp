const ExpedienteError = require('./expedienteError');

const texto = (max = 250) => valor => typeof valor === 'string' && valor.length <= max ? valor.trim() : undefined;
const textoCorto = texto();
const textoLargo = texto(16000);
const requerido = validar => valor => validar(valor) || undefined;
const textoONumero = (max = 250) => valor =>
  texto(max)(typeof valor === 'number' && Number.isSafeInteger(valor) && valor >= 0 ? String(valor) : valor);
const booleano = valor => typeof valor === 'boolean' ? valor : undefined;
const monto = valor => {
  if (valor === '') return '';
  if (typeof valor === 'string' && /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(valor)) valor = Number(valor);
  return typeof valor === 'number' && Number.isFinite(valor) && valor >= 0 ? valor : undefined;
};

// Conservar la fecha civil, incluida la notación histórica día/mes/año.
const fecha = valor => {
  if (valor === '') return '';
  if (typeof valor !== 'string') return undefined;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
  const local = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valor);
  if (!iso && !local) return undefined;
  const [anio, mes, dia] = iso ? iso.slice(1) : local.slice(1).reverse();
  const canonica = `${anio}-${mes}-${dia}`;
  const parsed = new Date(canonica);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === canonica ? valor : undefined;
};
const fechaHora = valor => {
  if (valor === '') return '';
  const partes = typeof valor === 'string' && /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?Z?$/.exec(valor);
  return partes && fecha(partes[1]) ? valor : undefined;
};
const textos = valor => Array.isArray(valor) && valor.length <= 100 && valor.every(item => texto(2000)(item) !== undefined)
  ? valor.map(item => item.trim()) : undefined;
const camposTexto = (campos, validar = textoCorto) =>
  Object.fromEntries(campos.split(/\s+/).filter(Boolean).map(nombre => [nombre, validar]));

const padron = {
  ...camposTexto(`
    tipo_beneficiario criterio_seleccion tipo_apoyo parentesco estado_civil cargo_ocupacion ocupacion actividad_apoyo
    municipio localidad especialidad motivo_inconformidad submotivo submotivo_catalogo tipo_asunto
    prestador_nombre autoridad_solicitante nombre_solicitante cargo_solicitante sala_medica
    modalidad_conclusion submodalidad_conclusion
  `),
  ...camposTexto('domicilio diagnostico observaciones_servicio motivo_litis resultado_analisis danos_salud', textoLargo),
  ...camposTexto('servicio no_asignado expediente_dga numero_oficio expediente_investigacion', textoONumero()),
  monto_apoyo: monto,
  foraneo: booleano,
  via_telefonica: booleano,
  fecha_oficio: fecha,
  fecha_inicio_proceso: fecha,
};
const representante = {
  ...camposTexto('entidad municipio causa_representacion acreditacion parentezco'),
  nombre_completo: requerido(textoCorto),
  domicilio: texto(1500),
  telefono: textoONumero(50),
  edad: textoONumero(80),
};
const domicilio = {
  ...camposTexto('calle colonia municipio estado'),
  numero_exterior: textoONumero(80),
  numero_interior: textoONumero(80),
};
const documentos = {
  ...camposTexto(`
    consultor_medico consultor_juridico nombre_usuario motivo_queja contra_quien profesion_especialidad
    nombre_oficio medico_nombre prestador_noOficio usuario_colonia usuario_ciudad nombre_testigo
    representanteMed_nombre representanteMed_colonia representanteMed_ciudad medico_colonia_Med medico_ciudad
  `),
  ...camposTexto('hechos_ocurridos pretensiones_generales usuario_manifestacion medico_manifestacion', textoLargo),
  ...camposTexto('usuario_domicilio representanteMed_domicilio medico_domicilio', texto(1500)),
  ...camposTexto('representanteMed_telefono representanteMed_cedula medico_telefono medico_cedula', textoONumero(80)),
  edad: textoONumero(80),
  fecha_hora_inicio: fechaHora,
  fecha_hora_conclusion: fechaHora,
  fecha_hora_audiencia: fechaHora,
  domicilio: valor => validarObjeto(valor, domicilio, 'domicilio'),
  pretensiones_listadas: textos,
  documentacion_recibida: textos,
  clausulas_listadas: textos,
};
const siremed = { estatus_siremed: valor => ['PENDIENTE', 'SUBIDO'].includes(valor) ? valor : undefined };
const seguimiento = { nota: requerido(texto(4000)) };

const invalido = campo => new ExpedienteError(400, 'EXPEDIENTE_INVALIDO', `Revisa el campo ${campo}.`);

function validarObjeto(datos, esquema, padre) {
  if (!datos || Object.getPrototypeOf(datos) !== Object.prototype || !Object.keys(datos).length) {
    throw invalido(padre);
  }
  const entradas = Object.entries(datos).map(([campo, valor]) => {
    if (!Object.hasOwn(esquema, campo)) {
      throw new ExpedienteError(400, 'EXPEDIENTE_INVALIDO', 'El formulario contiene un campo no permitido.');
    }
    const normalizado = esquema[campo](valor);
    if (normalizado === undefined) throw invalido(padre === 'formulario' ? campo : `${padre}.${campo}`);
    return [campo, normalizado];
  });
  return Object.fromEntries(entradas);
}

function validarPadron(datos) {
  // Las versiones anteriores reenviaban el representante junto con Padrón.
  // Su edición se guarda exclusivamente en la ruta de representante.
  if (datos && Object.getPrototypeOf(datos) === Object.prototype && Object.hasOwn(datos, 'representante')) {
    const copia = { ...datos };
    const valor = copia.representante;
    if (typeof valor === 'string') {
      if (textoCorto(valor) === undefined) throw invalido('representante');
    } else {
      validarObjeto(valor, representante, 'representante');
    }
    delete copia.representante;
    return validarObjeto(copia, padron, 'formulario');
  }
  return validarObjeto(datos, padron, 'formulario');
}

function validarRepresentante(datos, alta = false) {
  const limpio = validarObjeto(datos, representante, 'formulario');
  if (alta && !limpio.nombre_completo) throw invalido('nombre_completo');
  return limpio;
}

const camposDetalle = new Set([
  ...Object.keys(padron), 'representante', 'datos_docs', 'estatus_siremed',
  'atendido_link_id', 'fecha_migracion', 'historial_clinico', 'fecha_ultima_actualizacion',
]);

module.exports = {
  validarPadron, validarRepresentante, camposDetalle,
  validarDocumentos: datos => validarObjeto(datos, documentos, 'formulario'),
  validarSiremed: datos => validarObjeto(datos, siremed, 'formulario'),
  validarSeguimiento: datos => validarObjeto(datos, seguimiento, 'formulario'),
};
