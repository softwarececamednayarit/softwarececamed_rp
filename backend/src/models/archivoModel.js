const db = require('../../config/firebase');
const LoggerService = require('../services/loggerService');

const archivoRef = id => db.collection('archivos').doc(id);

const ArchivoModel = {
  datosCarga: (data, file, hash) => {
    return {
      nombreOriginal: file.originalname,
      hash,
      size: file.size,

      // Información del Oficio
      tipoDocumento: data.tipoDocumento || 'Recibido',
      noOficio: data.noOficio || 'S/N',
      fechaDocumento: data.fechaDocumento || null,
      origen: data.origen || '',
      cargoRemitente: data.cargo || '',
      asunto: data.asunto || '',

      // Control de Recepción
      fechaRecibido: data.fechaRecibido || null,
      horaRecibido: data.horaRecibido || null,
      dirigidoA: data.dirigidoA || '',
      quienRecibe: data.quienRecibe || '',
      observaciones: data.observaciones || '',

      // Nuevos atributos con valores por defecto
      estatusActual: data.estatusActual || '',
      porcentajeAvance: data.porcentajeAvance !== undefined ? Number(data.porcentajeAvance) : 0,

    };
  },

  reservarCarpeta: (id, driveId) => db.runTransaction(async tx => {
    const ref = db.collection('carpetas_carga_drive').doc(id);
    const doc = await tx.get(ref);
    if (doc.exists) return doc.data().driveId;
    tx.set(ref, { driveId });
    return driveId;
  }),

  reservarCarga: (id, registro, bloqueadaId) => db.runTransaction(async tx => {
    const ref = archivoRef(id);
    const doc = await tx.get(ref);
    const actual = doc.data();
    if (actual && !(actual.estado === 'carga_bloqueada' && actual.driveId === bloqueadaId)) return actual;
    tx.set(ref, registro);
    return registro;
  }),

  bloquearCarga: (id, driveId) => db.runTransaction(async tx => {
    const ref = archivoRef(id);
    const doc = await tx.get(ref);
    const actual = doc.data();
    if (actual?.driveId !== driveId || actual.estado !== 'carga_pendiente') return false;
    tx.update(ref, { estado: 'carga_bloqueada' });
    return true;
  }),

  finalizarCarga: (id, driveId, user) => db.runTransaction(async tx => {
    const ref = archivoRef(id);
    const actual = (await tx.get(ref)).data();
    if (actual?.driveId !== driveId || !['activo', 'carga_pendiente'].includes(actual.estado)) return false;
    if (actual.estado === 'activo') return true;
    const entrada = LoggerService.crearEntrada(
      user, 'SUBIDA', 'ARCHIVOS',
      `Subió el oficio ${actual.noOficio} al repositorio de ${actual.propietarioRol}`,
      { archivo_id: id, drive_id: driveId, hash: actual.hash }
    );
    tx.update(ref, { estado: 'activo' });
    tx.set(ref.collection('historial').doc('creacion'), {
      accion: 'CREACION',
      descripcion: `Archivo subido al sistema por ${entrada.usuario_nombre}`,
      usuarioId: user.id,
      fecha: entrada.fecha,
    });
    tx.set(db.collection('bitacora').doc(`subida_${id}`), entrada);
    return true;
  }),

  obtenerTodos: async () => {
    const snapshot = await db.collection('archivos').where('estado', '==', 'activo').orderBy('fechaRegistroSistema', 'desc').get();
    if (snapshot.empty) return [];
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  },

  /**
   * Obtiene los archivos filtrados por el ID del usuario (propietario)
   */
  obtenerPorPropietario: async (propietarioId) => {
    try {
      const snapshot = await db.collection('archivos')
        .where('propietarioId', '==', propietarioId)
        .where('estado', '==', 'activo') // Solo los que no están "borrados"
        .orderBy('fechaRegistroSistema', 'desc') 
        .get();

      if (snapshot.empty) return [];

      return snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
    } catch (error) {
      console.error("Error en ArchivoModel.obtenerPorPropietario:", error);
      throw error;
    }
  },

  obtenerPorId: async (id) => {
    const doc = await db.collection('archivos').doc(id).get();
    if (!doc.exists) return null;
    return { id: doc.id, ...doc.data() };
  },

  // Obtiene los archivos marcados como borrados para un usuario
  obtenerBorradosPorPropietario: async (propietarioId) => {
    try {
      const snapshot = await db.collection('archivos')
        .where('propietarioId', '==', propietarioId)
        .where('estado', '==', 'borrado') // Filtramos por estado borrado
        .orderBy('fechaBorrado', 'desc') 
        .get();

      if (snapshot.empty) return [];

      return snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
    } catch (error) {
      console.error("Error en obtenerBorradosPorPropietario:", error);
      throw error;
    }
  },

  actualizar: async (id, data) => {
    await db.collection('archivos').doc(id).update({
      ...data,
      fechaUltimaEdicion: new Date().toISOString()
    });
    return true;
  },

  obtenerCompartidos: async (userId) => {
    try {
      const snapshot = await db.collection('archivos')
        .where('permisos', 'array-contains', userId) // Busca si el ID del usuario está en la lista
        .where('estado', '==', 'activo')
        .get();

      if (snapshot.empty) return [];

      // Filtramos para NO mostrar mis propios archivos en la pestaña de compartidos
      return snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() }))
        .filter(archivo => archivo.propietarioId !== userId); 
    } catch (error) {
      console.error("Error en obtenerCompartidos:", error);
      throw error;
    }
  },

  eliminarLogico: async (id) => {
    await db.collection('archivos').doc(id).update({
      estado: 'borrado',
      fechaBorrado: new Date().toISOString()
    });
    return true;
  },

  /**
   * Agrega un registro al historial de un archivo específico
   */
  agregarHistorial: async (archivoId, accion, descripcion, usuarioId) => {
    const registro = {
      accion, // ej: 'COMPARTIDO', 'REVOCADO', 'ACTUALIZACION_MANUAL'
      descripcion,
      usuarioId,
      fecha: new Date().toISOString()
    };
    await db.collection('archivos').doc(archivoId).collection('historial').add(registro);
    return true;
  },

  /**
   * Obtiene el historial completo de un archivo
   */
  obtenerHistorial: async (archivoId) => {
    const snapshot = await db.collection('archivos')
      .doc(archivoId)
      .collection('historial')
      .orderBy('fecha', 'desc')
      .get();

    if (snapshot.empty) return [];

    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
  }

};

module.exports = ArchivoModel;