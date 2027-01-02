const db = require('../../config/firebase');
const ExpedienteError = require('../utils/expedienteError');
const { camposDetalle } = require('../utils/validarExpediente');

/**
 * Modelo `AtendidoModel` - capa sobre Firestore para `atendidos` y
 * `expedientes_detalle`. Métodos para listar, filtrar, buscar, unir
 * y eliminar expedientes. Comentarios breves en español.
 */
class AtendidoModel {
  // Obtener todos: devuelve array de {id, ...}
  static async getAll() {
    try {
      const snapshot = await db.collection('atendidos')
        .orderBy('fecha_recepcion', 'desc')
        .get();
      
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch (error) {
      throw new Error('Error en AtendidoModel.getAll: ' + error.message);
    }
  }

  // Filtrar por fecha/tipo y ordenar por fecha_recepcion
  static async getFiltered({ fechaInicio, fechaFin, tipo }) {
    try {
      let query = db.collection('atendidos');

      if (fechaInicio && fechaFin) {
        query = query.where('fecha_recepcion', '>=', fechaInicio)
                     .where('fecha_recepcion', '<=', fechaFin);
      }

      if (tipo) {
        query = query.where('tipo', '==', tipo);
      }

      // IMPORTANTE: Siempre ordenar para que el Frontend no tenga que hacerlo
      query = query.orderBy('fecha_recepcion', 'desc');

      const snapshot = await query.get();
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch (error) {
      throw new Error('Error en AtendidoModel.getFiltered: ' + error.message);
    }
  }

  // Buscar por ID. Devuelve objeto o null.
  static async getById(id) {
    try {
      const doc = await db.collection('atendidos').doc(id).get();
      if (!doc.exists) return null;
      return { ...doc.data(), id: doc.id };
    } catch (error) {
      throw new Error('Error en AtendidoModel.getById: ' + error.message);
    }
  }

  // Búsqueda por nombre (rango de texto, límite 20)
  static async searchByName(nombreBusqueda) {
    try {
      const str = nombreBusqueda.toUpperCase();
      const snapshot = await db.collection('atendidos')
        .where('nombre', '>=', str)
        .where('nombre', '<=', str + '\uf8ff')
        .limit(20) // Limitar para no saturar
        .get();
      
      return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch (error) {
      throw new Error('Error en AtendidoModel.searchByName: ' + error.message);
    }
  }

  // null indica que el documento aún no existe; {} representa un detalle vacío.
  static async getDetalleById(id, transaction) {
    try {
      const ref = db.collection('expedientes_detalle').doc(id);
      const doc = await (transaction ? transaction.get(ref) : ref.get());
      return doc.exists ? doc.data() : null;
    } catch (cause) {
      throw new ExpedienteError(503, 'DETALLE_NO_DISPONIBLE',
        'No se pudo consultar el detalle del expediente. Intenta de nuevo.', { cause });
    }
  }

  static async escribirDetalle(id, prepararCambios) {
    return db.runTransaction(async transaction => {
      const base = await transaction.get(db.collection('atendidos').doc(id));
      if (!base.exists) {
        throw new ExpedienteError(404, 'EXPEDIENTE_NO_ENCONTRADO', 'El expediente no existe.');
      }
      const detalle = await this.getDetalleById(id, transaction);
      const cambios = prepararCambios(detalle);
      transaction.set(db.collection('expedientes_detalle').doc(id), cambios, { merge: true });
    });
  }

  static async saveDetalle(id, data) {
    await this.escribirDetalle(id, () => ({ ...data, fecha_ultima_actualizacion: new Date() }));
  }

  // Solo los campos pertenecientes al detalle pueden superponerse a los datos originales.
  static mergeData(baseItem, detalle) {
    const detalleData = Object.fromEntries(
      Object.entries(detalle ?? {}).filter(([campo]) => camposDetalle.has(campo))
    );
    let fechaLimpia = '';
    if (baseItem.fecha_recepcion) {
      fechaLimpia = (typeof baseItem.fecha_recepcion.toDate === 'function')
        ? baseItem.fecha_recepcion.toDate().toISOString().split('T')[0]
        : baseItem.fecha_recepcion;
    }

    const edadRaw = baseItem.edad_o_nacimiento || baseItem.fecha_nacimiento || '';
    const edadLimpia = edadRaw.toString().replace(/ años/gi, '').trim();

    const prestadorFinal = detalleData.prestador_nombre !== undefined
      ? detalleData.prestador_nombre
      : (baseItem.unidad_medica || baseItem.institucion || '');

    const domicilioFinal = detalleData.domicilio !== undefined
      ? detalleData.domicilio
      : (baseItem.domicilio || baseItem.domicilio_ciudadano || '');

    return {
      ...baseItem,
      ...detalleData,
      id: baseItem.id,
      fecha_recepcion: fechaLimpia,
      fecha_beneficio: fechaLimpia,
      edad: edadLimpia,
      prestador_nombre: prestadorFinal,
      domicilio: domicilioFinal,
      tipo_beneficiario: detalleData.tipo_beneficiario || 'Directo',
      tipo_apoyo: detalleData.tipo_apoyo || 'Servicio',
      parentesco: detalleData.parentesco || 'Beneficiario',
      nombre_completo: `${baseItem.nombre || ''} ${baseItem.apellido_paterno || ''} ${baseItem.apellido_materno || ''}`.trim(),
    };
  }

  // Obtener expediente completo (base + detalle)
  static async getFullExpediente(id) {
    const base = await this.getById(id);
    if (!base) return null;
    const detalle = await this.getDetalleById(id);
    const estadoDetalle = detalle === null ? 'inexistente' : Object.keys(detalle).length ? 'disponible' : 'vacio';
    return { data: this.mergeData(base, detalle), estadoDetalle };
  }

  // Obtener lista unificada (usa búsqueda por nombre o filtros)
  static async getFullList(filters) {
    let basicList;
    if (filters.nombre) {
      basicList = await this.searchByName(filters.nombre);
    } else {
      basicList = await this.getFiltered(filters);
    }

    return Promise.all(basicList.map(async (base) => {
      const detalle = await this.getDetalleById(base.id);
      return this.mergeData(base, detalle);
    }));
  }

  // Eliminar expediente y detalle (operación atómica con batch)
  static async delete(id) {
    try {
      const batch = db.batch();
      const atendidoRef = db.collection('atendidos').doc(id);
      const detalleRef = db.collection('expedientes_detalle').doc(id);
      batch.delete(atendidoRef);
      batch.delete(detalleRef);
      await batch.commit();
      return true;
    } catch (error) {
      throw new Error(`Error al eliminar expediente ${id}: ${error.message}`);
    }
  }

  // Agregar una nota de seguimiento en la subcolección interna del atendido
  static async addSeguimiento(idAtendido, data) {
    try {
      const docRef = await db.collection('atendidos')
        .doc(idAtendido)
        .collection('seguimientos')
        .add({
          ...data,
          fecha: new Date() // Fecha y hora del servidor
        });
      return docRef.id;
    } catch (error) {
      throw new Error('Error en AtendidoModel.addSeguimiento: ' + error.message);
    }
  }

  // Obtener el historial completo de seguimientos ordenados por fecha descendente
  static async getSeguimientos(idAtendido) {
    try {
      const snapshot = await db.collection('atendidos')
        .doc(idAtendido)
        .collection('seguimientos')
        .orderBy('fecha', 'desc')
        .get();
      
      return snapshot.docs.map(doc => {
        const data = doc.data();
        
        // Normalizar la fecha de Firestore para que viaje limpia en el JSON como ISO String
        let fechaLimpia = data.fecha;
        if (data.fecha && typeof data.fecha.toDate === 'function') {
          fechaLimpia = data.fecha.toDate().toISOString();
        }
        
        return {
          id: doc.id,
          ...data,
          fecha: fechaLimpia
        };
      });
    } catch (error) {
      throw new Error('Error en AtendidoModel.getSeguimientos: ' + error.message);
    }
  }

  // La consulta del representante comparte el mismo tratamiento de fallos de detalle.
  static async getRepresentante(id) {
    const detalle = await this.getDetalleById(id);
    return detalle?.representante || null;
  }

  static async guardarSeccionDetalle(id, seccion, data, alta) {
    await this.escribirDetalle(id, detalle => {
      if (alta && detalle?.[seccion]) {
        throw new ExpedienteError(400, 'DETALLE_YA_REGISTRADO', 'El expediente ya contiene datos de esta sección.');
      }
      return { [seccion]: data };
    });
    return data;
  }

  static addRepresentante(id, data) {
    return this.guardarSeccionDetalle(id, 'representante', data, true);
  }

  static updateRepresentante(id, data) {
    return this.guardarSeccionDetalle(id, 'representante', data, false);
  }

  static addDatosDocs(id, data) {
    return this.guardarSeccionDetalle(id, 'datos_docs', data, true);
  }

  static updateDatosDocs(id, data) {
    return this.guardarSeccionDetalle(id, 'datos_docs', data, false);
  }

}

module.exports = AtendidoModel;