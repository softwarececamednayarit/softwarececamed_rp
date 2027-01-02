const { createHash } = require('node:crypto');
const Archivo = require('../models/archivoModel');
const drive = require('./googleDriveService');

const sha256 = value => createHash('sha256').update(value).digest('hex');
const cargaError = (status, message) => Object.assign(new Error(message), { status });
const cargaNoDisponible = () => cargaError(409, 'La carga ya no está disponible. Revisa el expediente en SACRE.');

async function cargarArchivo(datos, pdf, user) {
  const metadata = Archivo.datosCarga(datos, pdf, sha256(pdf.buffer));
  if (!Object.values(metadata).every(valor => valor === null || typeof valor === 'string' || Number.isFinite(valor))) {
    throw cargaError(400, 'Revisa los datos del oficio antes de subirlo.');
  }
  const id = `carga_${sha256(JSON.stringify([user.id, metadata]))}`;
  let reserva = await Archivo.obtenerPorId(id);
  if (reserva?.estado === 'activo') return { id };
  if (reserva?.estado === 'borrado') throw cargaNoDisponible();

  const politica = await drive.obtenerPolitica();
  if (!reserva || reserva.estado === 'carga_bloqueada') {
    const bloqueadaId = reserva?.driveId;
    if (bloqueadaId) await drive.eliminarArchivoDeCarga(reserva, id);
    const puesto = user.role || 'General';
    const raiz = process.env.DRIVE_MAIN_FOLDER_ID;
    const carpetaId = reserva?.carpetaId ?? await drive.getOrCreateFolder(puesto, raiz, politica, async () =>
      Archivo.reservarCarpeta(sha256(JSON.stringify([raiz, puesto])), await drive.generarId()));

    // El registro debe existir antes de transferir bytes. Se reutiliza el ID aun si una respuesta se pierde.
    reserva = await Archivo.reservarCarga(id, {
      ...metadata,
      driveId: await drive.generarId(),
      carpetaId,
      esCargaPrivada: true,
      estado: 'carga_pendiente',
      propietarioId: user.id,
      propietarioRol: puesto,
      permisos: [user.id],
      fechaRegistroSistema: new Date().toISOString(),
    }, bloqueadaId);
  }

  if (reserva.estado === 'activo') return { id };
  if (reserva.estado !== 'carga_pendiente') throw cargaNoDisponible();
  try {
    await drive.uploadFile(pdf, reserva, id, politica);
  } catch (error) {
    if (error.code !== 'UPLOAD_FOLDER_UNSAFE') throw error;
    if (await Archivo.bloquearCarga(id, reserva.driveId)) {
      await drive.eliminarArchivoDeCarga(reserva, id);
    }
    throw cargaError(409, error.message);
  }
  if (!await Archivo.finalizarCarga(id, reserva.driveId, user)) throw cargaNoDisponible();
  return { id };
}

module.exports = { cargarArchivo };
