const express = require('express');
const router = express.Router();
const bitacoraController = require('../controllers/bitacoraController');
const { verifyToken, requirePermission } = require('../middleware/authMiddleware');

// Protegemos todas las rutas de este archivo
router.use(verifyToken, requirePermission('bitacora'));

// Rutas de bitácora (solo lectura)
router.get('/', bitacoraController.getLogs);

module.exports = router;