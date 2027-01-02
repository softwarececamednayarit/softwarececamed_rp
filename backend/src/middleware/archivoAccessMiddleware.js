const ArchivoModel = require('../models/archivoModel');

const requireArchivoAccess = ({ propietario = false } = {}) => async (req, res, next) => {
  try {
    const archivo = await ArchivoModel.obtenerPorId(req.params.id);
    if (!archivo || archivo.estado !== 'activo') {
      return res.status(404).json({ error: 'Archivo no disponible.' });
    }

    const usuarioId = req.user.id;
    const esPropietario = archivo.propietarioId === usuarioId;
    const compartido = Array.isArray(archivo.permisos) && archivo.permisos.includes(usuarioId);
    if (!usuarioId || (!esPropietario && (propietario || !compartido))) {
      return res.status(403).json({
        error: propietario
          ? 'Solo el propietario puede realizar esta operación.'
          : 'No tienes permiso para consultar este archivo.'
      });
    }
    req.archivo = archivo;
  } catch (error) {
    console.error('Error al verificar el acceso al archivo:', error.message);
    return res.status(500).json({ error: 'No se pudo verificar el acceso al archivo.' });
  }
  return next();
};

module.exports = { requireArchivoAccess };
