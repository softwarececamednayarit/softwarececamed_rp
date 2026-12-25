// src/services/atendidosService.js
import api from './axiosConfig'; // <--- CAMBIO IMPORTANTE

// Como axiosConfig ya tiene la baseURL '.../api', aquí solo definimos la ruta del recurso
const ENDPOINT = '/atendidos'; 

export const AtendidosService = {
  getPage: async (params, signal) => (await api.get(ENDPOINT + '/listado', { params, signal })).data,
  getCounters: async (anio, signal, recargar) => (await api.get(ENDPOINT + '/contadores', { params: { anio, recargar: recargar ? 1 : undefined }, signal })).data,
  // 1. Obtener lista ligera (Tabla principal)
  getAll: async (params = {}) => {
    try {
      // Usamos api.get en lugar de axios.get
      const response = await api.get(ENDPOINT, { params });
      return response.data;
    } catch (error) {
      console.error("Error en service getAll:", error);
      throw error;
    }
  },

  // 2. Obtener registro básico (Modal de vista rápida)
  getById: async (id) => {
    try {
      const response = await api.get(`${ENDPOINT}/${id}`);
      return response.data; 
    } catch (error) {
      console.error("Error en service getById:", error);
      throw error;
    }
  },

  // 3. Obtener expediente COMPLETO (Base + Padrón)
  getCompleto: async (id) => {
    try {
      const response = await api.get(`${ENDPOINT}/${id}/completo`);
      return response.data; 
    } catch (error) {
      console.error("Error en service getCompleto:", error);
      throw error;
    }
  },

  // 4. Guardar datos del Padrón (Edición individual)
  updatePadron: async (id, datosPadron) => {
    try {
      const response = await api.put(`${ENDPOINT}/${id}/padron`, datosPadron);
      return response.data;
    } catch (error) {
      console.error("Error en service updatePadron:", error);
      throw error;
    }
  },

  // 5. Estadísticas
  getResumen: async (params = {}) => {
    try {
      const response = await api.get(`${ENDPOINT}/resumen`, { params });
      return response.data;
    } catch (error) {
      console.error("Error en service getResumen:", error);
      throw error;
    }
  },

  // 6. OBTENER VISTA PREVIA DEL PADRÓN (Solo lectura)
  getPadronReport: async (params = {}, signal) => {
    try {
      const response = await api.get(`${ENDPOINT}/padron/completo`, { params, signal });
      return response.data;
    } catch (error) {
      console.error("Error en getPadronReport:", error);
      throw error;
    }
  },

  // 7. EXPORTAR PADRÓN (Excel)
  generarReporte: async (params = {}) => {
    try {
      const response = await api.get(`${ENDPOINT}/padron/exportar`, { params });
      return response.data;
    } catch (error) {
      console.error("Error en generarReporte:", error);
      throw error;
    }
  },

  // 8. EXPORTAR REGISTRO CLÁSICO
  generarReporteClasico: async (params = {}) => {
    try {
      const response = await api.get(`${ENDPOINT}/clasico/exportar`, { params });
      return response.data;
    } catch (error) {
      console.error("Error en generarReporteClasico:", error);
      throw error;
    }
  },

  // 9. ACTUALIZAR ESTATUS SIREMED
  updateEstatusSiremed: async (id, nuevoEstatus) => {
    try {
      const response = await api.put(`${ENDPOINT}/${id}/estatus-siremed`, { estatus_siremed: nuevoEstatus });
      return response.data;
    } catch (error) {
      console.error("Error en service updateEstatusSiremed:", error);
      throw error;
    }
  },

  // 10. ELIMINAR EXPEDIENTE (Borrado Físico)
  deleteAtendido: async (id) => {
    try {
      const response = await api.delete(`${ENDPOINT}/${id}`);
      return response.data;
    } catch (error) {
      console.error("Error en service deleteAtendido:", error);
      throw error;
    }
  },

  // 11. Obtener el historial cronológico de seguimientos de un atendido
  getSeguimientos: async (id) => {
    try {
      const response = await api.get(`${ENDPOINT}/${id}/seguimientos`);
      return response.data; // Retorna { ok: true, count: X, data: [...] }
    } catch (error) {
      console.error("Error en service getSeguimientos:", error);
      throw error;
    }
  },

  // 12. Registrar una nueva nota de seguimiento en el historial
  addSeguimiento: async (id, nota) => {
    try {
      const response = await api.post(`${ENDPOINT}/${id}/seguimientos`, { nota });
      return response.data; // Retorna { ok: true, message: '...', id: '...' }
    } catch (error) {
      console.error("Error en service addSeguimiento:", error);
      throw error;
    }
  },

  // 13. Obtener el representante del expediente
  getRepresentante: async (id) => {
    try {
      const response = await api.get(`${ENDPOINT}/${id}/representante`);
      return response.data;
    } catch (error) {
      console.error("Error en service getRepresentante:", error);
      throw error;
    }
  },

  // 14. Agregar un nuevo representante al expediente
  addRepresentante: async (id, datosRepresentante) => {
    try {
      const response = await api.post(`${ENDPOINT}/${id}/representante`, datosRepresentante);
      return response.data;
    } catch (error) {
      console.error("Error en service addRepresentante:", error);
      throw error;
    }
  },

  // 15. Actualizar el representante del expediente (Reemplazo de datos)
  updateRepresentante: async (id, datosRepresentante) => {
    try {
      const response = await api.put(`${ENDPOINT}/${id}/representante`, datosRepresentante);
      return response.data;
    } catch (error) {
      console.error("Error en service updateRepresentante:", error);
      throw error;
    }
  },

  // 16. Agregar nuevos datos de documentos al expediente
  addDatosDocs: async (id, datosDocs) => {
    try {
      const response = await api.post(`${ENDPOINT}/${id}/datos-docs`, datosDocs);
      return response.data;
    } catch (error) {
      console.error("Error en service addDatosDocs:", error);
      throw error;
    }
  },

  // 17. Actualizar los datos de documentos del expediente (Reemplazo de datos)
  updateDatosDocs: async (id, datosDocs) => {
    try {
      const response = await api.put(`${ENDPOINT}/${id}/datos-docs`, datosDocs);
      return response.data;
    } catch (error) {
      console.error("Error en service updateDatosDocs:", error);
      throw error;
    }
  }

};