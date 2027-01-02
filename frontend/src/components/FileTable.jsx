import React, { useState } from 'react';
import PdfPreview from './PdfPreview';
import { useAuth } from '../context/AuthContext';
import ShareModal from './ShareModal';
import HistorialModal from './HistorialModal';
import { 
  FileText, ExternalLink, Trash2, Clock,
  Calendar, Edit3, ShieldAlert, UserPlus, User 
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import Swal from 'sweetalert2';
import archivosService from '../services/archivosService';

const FileTable = ({ archivos, onRefresh, onEdit }) => {
  const { user } = useAuth();
  const [pdfFile, setPdfFile] = useState(null);
  const [selectedFileForShare, setSelectedFileForShare] = useState(null);
  const [modalHistorialAbierto, setModalHistorialAbierto] = useState(false);
  const [archivoParaHistorial, setArchivoParaHistorial] = useState(null);

  const formatSize = (bytes) => {
    if (!bytes) return '0 KB';
    const kb = bytes / 1024;
    return kb > 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb.toFixed(1)} KB`;
  };

  const handleDelete = async (id, nombre) => {
    const result = await Swal.fire({
      title: '¿Mover a la papelera?',
      text: `El archivo "${nombre}" se enviará a la papelera.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#1e293b',
      cancelButtonColor: '#94a3b8',
      confirmButtonText: 'Sí, mover',
      cancelButtonText: 'Cancelar',
      reverseButtons: true,
      customClass: { popup: 'rounded-[2.5rem]' }
    });

    if (result.isConfirmed) {
      const toastId = toast.loading("Moviendo...");
      try {
        const response = await archivosService.eliminarArchivo(id);
        if (response.success) {
          toast.success("Movido a la papelera", { id: toastId });
          onRefresh();
        }
      } catch {
        toast.error("Error al mover archivo", { id: toastId });
      }
    }
  };

  return (
    <div className="p-4">
      <div className="grid grid-cols-1 gap-4">
        {archivos.map((file) => {
          const isDeleted = file.estado === 'borrado';
          const esPropietario = file.propietarioId === user?.id;

          return (
            <div 
              key={file.id} 
              className={`group relative bg-white border rounded-[2rem] p-5 transition-all duration-300 
                ${isDeleted ? 'border-rose-100 bg-rose-50/10' : 'border-slate-100 hover:shadow-xl hover:shadow-indigo-500/5 hover:border-indigo-100'}`}
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                
                {/* SECCIÓN 1: IDENTIDAD (Nombre, Badges y Asunto) */}
                <div className="flex items-start gap-4 flex-1">
                  <div className="relative">
                    <div className={`p-4 rounded-2xl transition-colors duration-300 ${
                      isDeleted ? 'bg-rose-100 text-rose-600' : 'bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white'
                    }`}>
                      <FileText size={28} />
                    </div>
                    <div className={`absolute -bottom-1 -right-1 w-5 h-5 border-2 border-white rounded-full ${
                      isDeleted ? 'bg-rose-500 animate-pulse' : 'bg-emerald-500'
                    }`} title={isDeleted ? 'En Papelera' : 'Activo'} />
                  </div>
                  
                  <div className="space-y-1 text-left">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className={`font-black text-lg leading-tight tracking-tight ${isDeleted ? 'text-rose-900/40' : 'text-slate-800'}`}>
                        {file.nombreOriginal}
                      </h3>
                      
                      {/* Badge de tipo Enviado/Recibido */}
                      <span className={`px-2 py-0.5 text-[10px] font-black rounded-md uppercase ${
                        file.tipoDocumento === 'Enviado' ? 'bg-blue-100 text-blue-600' : 'bg-emerald-100 text-emerald-600'
                      }`}>
                        {file.tipoDocumento || 'Recibido'}
                      </span>

                      <span className="px-2 py-0.5 bg-slate-100 text-slate-500 text-[10px] font-black rounded-md uppercase">
                        {formatSize(file.size)}
                      </span>
                    </div>
                    <p className="text-slate-500 text-sm font-medium line-clamp-1 max-w-xl italic">
                      {isDeleted ? 'Este archivo está en la papelera.' : (file.asunto || 'Sin asunto.')}
                    </p>
                  </div>
                </div>

                {/* SECCIÓN 2: METADATOS (Fecha del Documento y Registro) */}
                <div className="flex items-center gap-8 px-4 lg:border-x lg:border-slate-50">
                  
                  {/* Fecha del Oficio Original */}
                  <div className="text-left">
                    <span className="block text-[10px] font-black text-slate-700 uppercase tracking-widest mb-1">
                      Fecha del Oficio
                    </span>
                    <div className="flex items-center gap-2 text-slate-600">
                      <Calendar size={14} className={isDeleted ? 'text-rose-400' : 'text-indigo-400'} />
                      <span className="text-xs font-bold">
                        {file.fechaDocumento 
                          ? new Date(file.fechaDocumento).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' })
                          : 'S/F'}
                      </span>
                    </div>
                  </div>

                  {/* NUEVO: Subido por y Fecha de Registro */}
                  <div className="text-left hidden md:block">
                    <span className="block text-[10px] font-black text-slate-700 uppercase tracking-widest mb-1">
                      Subido al Sistema
                    </span>
                    <div className="flex flex-col gap-1.5 text-slate-600">
                      
                      {/* Fecha y Hora de subida */}
                      <div className="flex items-center gap-2" title="Fecha y hora de registro">
                        <Clock size={13} className="text-slate-400" />
                        <span className="text-[11px] font-bold">
                          {file.fechaRegistroSistema 
                            ? `${new Date(file.fechaRegistroSistema).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' })} a las ${new Date(file.fechaRegistroSistema).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}`
                            : 'Desconocida'}
                        </span>
                      </div>

                      {/* Usuario que subió */}
                      <div className="flex items-center gap-2" title="Usuario que registró el documento">
                        <User size={13} className="text-slate-400" />
                        <span className="text-[11px] font-bold truncate max-w-[120px]">
                          {/* Usa propietarioNombre si tu backend lo cruza, si no, usa el Rol */}
                          {file.propietarioNombre || file.propietarioRol || 'Usuario Desconocido'}
                        </span>
                      </div>

                    </div>
                  </div>

                </div>

                {/* SECCIÓN 3: ACCIONES */}
                <div className="flex items-center justify-end gap-3">
                  {isDeleted ? (
                    <button 
                      className="p-2 text-rose-300 hover:text-rose-600 hover:bg-rose-100 rounded-xl transition-all"
                      title="Eliminar permanentemente"
                      onClick={() => toast("Función próximamente")}
                    >
                      <ShieldAlert size={20} />
                    </button>
                  ) : (
                    <>
                      {esPropietario && <button onClick={() => setSelectedFileForShare(file)} className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all" title="Compartir">
                        <UserPlus size={20} />
                      </button>}
                      <button 
                        onClick={() => {
                          setArchivoParaHistorial(file);
                          setModalHistorialAbierto(true);
                        }} 
                        className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all" 
                        title="Ver Historial"
                      >
                        <Clock size={20} />
                      </button>
                      <button type="button" onClick={() => setPdfFile(file)} className="flex items-center gap-2 px-4 py-2 bg-slate-50 text-slate-600 rounded-xl font-bold text-xs hover:bg-indigo-600 hover:text-white transition-all">
                        <ExternalLink size={16} />
                        <span>Ver archivo</span>
                      </button>
                      {esPropietario && (
                        <>
                          <button onClick={() => onEdit(file)} className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all" title="Editar">
                            <Edit3 size={20} />
                          </button>
                          <button onClick={() => handleDelete(file.id, file.nombreOriginal)} className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-all" title="Eliminar">
                            <Trash2 size={20} />
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>

              </div>
            </div>
          );
        })}
      </div>

      {pdfFile && <PdfPreview key={pdfFile.id} file={pdfFile} onClose={() => setPdfFile(null)} />}

      <ShareModal 
        isOpen={!!selectedFileForShare}
        onClose={() => {
          setSelectedFileForShare(null);
          onRefresh();
        }}
        archivo={selectedFileForShare}
      />
      {archivoParaHistorial && (
        <HistorialModal 
          isOpen={modalHistorialAbierto}
          onClose={() => {
            setModalHistorialAbierto(false);
            setArchivoParaHistorial(null);
          }}
          archivoId={archivoParaHistorial.id}
          puedeAgregarNota={archivoParaHistorial.propietarioId === user?.id}
          nombreArchivo={archivoParaHistorial.nombreOriginal}
        />
      )}
    </div>
  );
};

export default FileTable;
