import { useState } from 'react';
import { toast } from 'react-hot-toast';
import { AtendidosService } from '../services/atendidosService';
import DocumentosModal from '../components/DocumentosModal';
import MenuQuejasModal from '../components/MenuQuejasModal';
import DocumentosQuejaModal from '../components/DocumentosQuejaModal';
import DocumentosAudienciaModal from '../components/DocumentosAudienciaModal';
import DocumentoRecepcionContestacionModal from '../components/DocumentoRecepcionContestacionModal';
import DocumentoNoSujecionModal from '../components/DocumentoNoSujecionModal';
import DocumentoDeclaracionVoluntadModal from '../components/DocumentoDeclaracionVoluntadModal';
import DocumentoAudienciaConciliacionModal from '../components/DocumentoAudienciaConciliacionModal';
import DocumentoAcuerdoSenalamientoModal from '../components/DocumentoAcuerdoSenalamientoModal';
import DocumentoAudienciaNoConciliadaModal from '../components/DocumentoAudienciaNoConciliadaModal';
import DocumentoDiferimientoAudienciaModal from '../components/DocumentoDiferimientoAudienciaModal';

const generalDocument = {
  Dialog: DocumentosModal,
  loadingMessage: 'Cargando expediente completo...',
  expedienteError: true,
};

const complaintDocuments = {
  onOpenDocumentos: {
    Dialog: DocumentosQuejaModal,
    loadingMessage: 'Cargando expediente para Queja...',
    expedienteError: true,
  },
  onOpenAudiencia: {
    Dialog: DocumentosAudienciaModal,
    loadingMessage: 'Cargando expediente para Audiencia...',
    expedienteError: true,
  },
  onOpenRecepcion: {
    Dialog: DocumentoRecepcionContestacionModal,
    loadingMessage: 'Cargando expediente para Auto de Recepción...',
    expedienteError: true,
  },
  onOpenNoSujecion: {
    Dialog: DocumentoNoSujecionModal,
    loadingMessage: 'Cargando expediente para No Sujeción...',
  },
  onOpenDeclaracionVoluntad: {
    Dialog: DocumentoDeclaracionVoluntadModal,
    loadingMessage: 'Cargando expediente para Declaración de Voluntad...',
  },
  onOpenAudienciaConciliacion: {
    Dialog: DocumentoAudienciaConciliacionModal,
    loadingMessage: 'Cargando expediente para Audiencia Conciliación...',
  },
  onOpenAcuerdoSenalamiento: {
    Dialog: DocumentoAcuerdoSenalamientoModal,
    loadingMessage: 'Cargando expediente para Acuerdo y Señalamiento...',
  },
  onOpenAudienciaNoConciliada: {
    Dialog: DocumentoAudienciaNoConciliadaModal,
    loadingMessage: 'Cargando expediente para Audiencia No Conciliada...',
  },
  onOpenDiferimientoAudiencia: {
    Dialog: DocumentoDiferimientoAudienciaModal,
    loadingMessage: 'Cargando expediente para Diferimiento de Audiencia...',
  },
};

export function useDocumentosAtendidos() {
  const [menuQuejaItem, setMenuQuejaItem] = useState(null);
  const [documentItems, setDocumentItems] = useState({});

  const openDocument = async (item, id, config) => {
    const toastId = toast.loading(config.loadingMessage);

    try {
      const expediente = await AtendidosService.getCompleto(item.id);
      const documentItem = expediente.data || expediente;
      setDocumentItems(items => ({ ...items, [id]: documentItem }));
      toast.dismiss(toastId);
    } catch (error) {
      console.error(config.expedienteError ? 'Error al cargar datos completos:' : 'Error al cargar datos:', error);
      const message = config.expedienteError
        ? 'No se pudo cargar la información del expediente'
        : 'No se pudo cargar la información';
      toast.error(message, { id: toastId });
    }
  };

  const renderDialog = (id, config) => {
    const item = documentItems[id];
    if (!item) return null;

    const Dialog = config.Dialog;
    return (
      <Dialog
        key={id}
        isOpen
        item={item}
        onClose={() => setDocumentItems(items => ({ ...items, [id]: null }))}
      />
    );
  };

  const complaintEntries = Object.entries(complaintDocuments);
  const complaintActions = Object.fromEntries(complaintEntries.map(([id, config]) => [
    id,
    item => openDocument(item, id, config),
  ]));

  return {
    openGeneralDocument: item => openDocument(item, 'general', generalDocument),
    openComplaintMenu: setMenuQuejaItem,
    dialogs: (
      <>
        {renderDialog('general', generalDocument)}
        <MenuQuejasModal
          isOpen={!!menuQuejaItem}
          onClose={() => setMenuQuejaItem(null)}
          item={menuQuejaItem}
          {...complaintActions}
        />
        {complaintEntries.map(([id, config]) => renderDialog(id, config))}
      </>
    ),
  };
}
