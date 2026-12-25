const db = require('../../config/firebase');

async function migrarExpedientes() {
  const snapshotAtendidos = await db.collection('atendidos').select().get();
  const snapshotDetalles = await db.collection('expedientes_detalle').select().get();
  const idsExistentes = new Set(snapshotDetalles.docs.map(doc => doc.id));

  const batch = db.batch();
  let contador = 0;
  let lotesProcesados = 0;

  for (const doc of snapshotAtendidos.docs) {
    if (idsExistentes.has(doc.id)) continue;

    batch.set(db.collection('expedientes_detalle').doc(doc.id), {
      atendido_link_id: doc.id,
      fecha_migracion: new Date(),
      historial_clinico: []
    });

    contador++;
    if (contador >= 490) {
      await batch.commit();
      lotesProcesados++;
      contador = 0;
    }
  }
  if (contador > 0) await batch.commit();

  return contador + (lotesProcesados * 490);
}

module.exports = { migrarExpedientes };
