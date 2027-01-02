const { google } = require('googleapis');
const { Readable } = require('stream');

/**
 * CONFIGURACIÓN DE AUTENTICACIÓN (OAuth2)
 * Usamos el ID de Cliente, el Secreto y el Refresh Token para actuar en nombre
 * de la cuenta institucional del CECAMED.
 */
const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  'https://developers.google.com/oauthplayground'
);

oauth2Client.setCredentials({
  refresh_token: process.env.GOOGLE_REFRESH_TOKEN
});

const drive = google.drive({ version: 'v3', auth: oauth2Client });

const FOLDER_MIME = 'application/vnd.google-apps.folder';
const camposCarga = 'id,mimeType,parents,trashed,appProperties';
const estadoHttp = error => error.response?.status ?? error.code;
const stringQuery = value => String(value).replaceAll('\\', '\\\\').replaceAll("'", "\\'");

function carpetaInsegura() {
  return Object.assign(new Error('Drive tiene acceso público o compartido con destinatarios no autorizados.'), {
    code: 'UPLOAD_FOLDER_UNSAFE',
  });
}

async function obtenerPolitica() {
  const { data } = await drive.about.get({ fields: 'user(permissionId)' });
  if (!data.user?.permissionId) throw new Error('No se pudo identificar la cuenta institucional de Drive.');
  const correos = (process.env.DRIVE_UPLOAD_ALLOWED_USERS || '').split(',').map(email => email.trim().toLowerCase()).filter(Boolean);
  return { cuentaId: data.user.permissionId, correos: new Set(correos) };
}

async function verificarPermisos(fileId, politica) {
  let pageToken;
  do {
    const { data } = await drive.permissions.list({
      fileId, supportsAllDrives: true,
      fields: 'nextPageToken,permissions(id,type,emailAddress,deleted)',
      pageToken,
    });
    if (!Array.isArray(data.permissions)) throw new Error('No se pudieron verificar los permisos de Drive.');
    for (const permiso of data.permissions) {
      if (permiso.deleted) continue;
      const correo = permiso.emailAddress?.trim().toLowerCase();
      if (permiso.type !== 'user' || (permiso.id !== politica.cuentaId && !politica.correos.has(correo))) {
        throw carpetaInsegura();
      }
    }
    pageToken = data.nextPageToken;
  } while (pageToken);
}

async function verificarCarpeta(folderId, politica) {
  const visitadas = new Set();
  const pendientes = [folderId];
  while (pendientes.length) {
    const id = pendientes.pop();
    if (visitadas.has(id)) continue;
    visitadas.add(id);
    const { data } = await drive.files.get({
      fileId: id, supportsAllDrives: true, fields: 'id,parents,mimeType,trashed',
    });
    if (!data.id || data.trashed || data.mimeType !== FOLDER_MIME) throw carpetaInsegura();
    await verificarPermisos(id, politica);
    pendientes.push(...(data.parents || []));
  }
}

const findFolder = async (folderName, parentId) => {
  const { data } = await drive.files.list({
    q: `name = '${stringQuery(folderName)}' and '${stringQuery(parentId)}' in parents and mimeType = '${FOLDER_MIME}' and trashed = false`,
    fields: 'files(id)',
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
  });
  return data.files[0] || null;
};

async function generarId() {
  const { data } = await drive.files.generateIds({ count: 1, space: 'drive', type: 'files' });
  if (!data.ids?.[0]) throw new Error('Drive no devolvió un identificador para la carga.');
  return data.ids[0];
}

async function getOrCreateFolder(folderName, parentId, politica, reservarId) {
  if (!parentId) throw new Error('La carpeta institucional de Drive no está configurada.');
  await verificarCarpeta(parentId, politica);
  const folder = await findFolder(folderName, parentId);
  if (folder) return folder.id;
  const id = await reservarId();
  try {
    await drive.files.create({
      requestBody: { id, name: folderName, mimeType: FOLDER_MIME, parents: [parentId] },
      fields: 'id',
    });
  } catch (error) {
    if (Number(estadoHttp(error)) !== 409) throw error;
  }
  return id;
}

async function buscarArchivoDeCarga(fileId, idCarga, folderId) {
  let data;
  try {
    ({ data } = await drive.files.get({ fileId, supportsAllDrives: true, fields: camposCarga }));
  } catch (error) {
    if (Number(estadoHttp(error)) === 404) return null;
    throw error;
  }
  if (data.id !== fileId || data.appProperties?.cargaSacre !== idCarga ||
      data.mimeType !== 'application/pdf' || !data.parents?.includes(folderId)) {
    throw new Error('El archivo reservado en Drive no coincide con esta carga.');
  }
  if (data.trashed) throw new Error('El archivo de la carga está en la papelera de Drive.');
  return data;
}

async function uploadFile(file, { driveId, carpetaId }, idCarga, politica) {
  const existente = await buscarArchivoDeCarga(driveId, idCarga, carpetaId);
  if (!existente) {
    await verificarCarpeta(carpetaId, politica);
    try {
      await drive.files.create({
        requestBody: { id: driveId, name: file.originalname, parents: [carpetaId], appProperties: { cargaSacre: idCarga } },
        media: { mimeType: 'application/pdf', body: Readable.from([file.buffer]) },
        supportsAllDrives: true,
        fields: 'id',
      });
    } catch (error) {
      if (!await buscarArchivoDeCarga(driveId, idCarga, carpetaId)) throw error;
    }
  }
  // Verificar tanto permisos efectivos como ascendencia antes de publicar el registro.
  await verificarCarpeta(carpetaId, politica);
  await verificarPermisos(driveId, politica);
}

async function eliminarArchivoDeCarga({ driveId, carpetaId }, idCarga) {
  if (!await buscarArchivoDeCarga(driveId, idCarga, carpetaId)) return;
  try {
    await drive.files.delete({ fileId: driveId, supportsAllDrives: true });
  } catch (error) {
    if (Number(estadoHttp(error)) !== 404) throw error;
  }
}

/**
 * OBTENER STREAM DEL ARCHIVO
 */
const getFileStream = async (fileId) => {
  try {
    const response = await drive.files.get(
      { fileId: fileId, alt: 'media' },
      { responseType: 'stream' }
    );
    return response.data;
  } catch (error) {
    console.error('Error al obtener el stream del archivo:', error);
    throw error;
  }
};

/**
 * Actualiza el nombre de un archivo en Google Drive
 */
const actualizarNombreArchivo = async (fileId, nuevoNombre) => {
  try {
    const response = await drive.files.update({
      fileId: fileId,
      resource: { name: nuevoNombre },
    });
    return response.data;
  } catch (error) {
    console.error('Error al renombrar en Drive:', error);
    throw error;
  }
};

module.exports = {
  obtenerPolitica,
  getOrCreateFolder,
  generarId,
  uploadFile,
  eliminarArchivoDeCarga,
  getFileStream,
  actualizarNombreArchivo,
};
