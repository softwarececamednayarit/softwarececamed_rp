const { readSession } = require('../services/sessionService');

const verifyToken = (req, res, next) => {
  try {
    req.user = readSession(req);
  } catch {
    return res.status(401).json({ code: 'SESSION_REQUIRED', message: 'Sesión inválida o expirada.' });
  }

  if (!req.user) {
    return res.status(401).json({ code: 'SESSION_REQUIRED', message: 'Inicia sesión para continuar.' });
  }
  return next();
};

// Middleware para rutas que requieren rol `admin`.
// Requiere que `verifyToken` ya haya corrido y dejado `req.user`.
const isAdmin = (req, res, next) => {
  if (req.user && req.user.role === 'admin') return next();
  return res.status(403).json({ message: 'Acceso denegado. Se requieren permisos de Administrador.' });
};

// Exportar ambos middlewares
module.exports = { verifyToken, isAdmin };