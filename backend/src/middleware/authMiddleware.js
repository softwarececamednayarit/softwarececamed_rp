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

const isDeveloper = user => user?.role === 'Desarrollador';

const requirePermission = (...permissions) => (req, res, next) => {
  const { user } = req;
  if (isDeveloper(user) || (Array.isArray(user?.permises) && permissions.some(p => user.permises.includes(p)))) {
    return next();
  }
  return res.status(403).json({ message: 'Acceso denegado.' });
};

module.exports = { verifyToken, requirePermission, isDeveloper };
