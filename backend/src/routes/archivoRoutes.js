const express = require('express');
const router = express.Router();
const { requireArchivoAccess } = require('../middleware/archivoAccessMiddleware');
const { verifyToken, requirePermission } = require('../middleware/authMiddleware');
const upload = require('../middleware/uploadMiddleware'); // Importación del middleware centralizado
const archivoController = require('../controllers/archivoController');

// Aplicación de seguridad global para el archivo de rutas
router.use(verifyToken);
const lectura = requireArchivoAccess();
const escritura = requireArchivoAccess({ propietario: true });

// Registro de oficio y subida a Drive
router.post('/subir', upload.single('archivo'), archivoController.subirArchivo);

router.get('/mis-archivos', archivoController.getMisArchivos);

router.get('/papelera', archivoController.getPapelera);

router.get('/compartidos', archivoController.getCompartidos);

router.get('/generarReporte', requirePermission('exportar_archivos'), archivoController.generarReporteExcel);

router.put('/:id', escritura, archivoController.editarArchivo);

router.patch('/:id/eliminar', escritura, archivoController.eliminarArchivo);

router.patch('/:id/permisos', escritura, archivoController.actualizarPermisos);

router.post('/:id/historial', escritura, archivoController.agregarHistorialManual);

router.get('/:id/pdf', lectura, archivoController.verArchivo);

router.get('/:id/historial', lectura, archivoController.getHistorialArchivo);

module.exports = router;