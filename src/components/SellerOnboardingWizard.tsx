import { useState, useEffect } from 'react';
import { getSupabaseBrowserClient } from '../lib/supabaseBrowser';

interface Props {
  comercioId: string;
}

interface ComercioData {
  id: string;
  nombre: string;
  descripcion?: string | null;
  logo_path?: string | null;
}

interface ContactoData {
  tipo: 'WHATSAPP' | 'INSTAGRAM' | 'FACEBOOK' | 'TELEGRAM' | 'WEBSITE' | 'EMAIL';
  valor: string;
}

interface HorarioData {
  dia: number; // 1-7 (lunes-domingo)
  apertura: string; // HH:MM
  cierre: string; // HH:MM
}

const DIAS_SEMANA = [
  { value: 1, label: 'Lunes' },
  { value: 2, label: 'Martes' },
  { value: 3, label: 'Miércoles' },
  { value: 4, label: 'Jueves' },
  { value: 5, label: 'Viernes' },
  { value: 6, label: 'Sábado' },
  { value: 7, label: 'Domingo' },
];

export default function SellerOnboardingWizard({ comercioId }: Props) {
  const supabase = getSupabaseBrowserClient();

  const getLogoUrl = (path: string | null | undefined): string | null => {
    if (!path) return null;
    if (path.startsWith('http') || path.startsWith('data:')) return path;
    const { data } = supabase.storage.from('logos').getPublicUrl(path);
    return data.publicUrl;
  };

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1: Basic info
  const [descripcion, setDescripcion] = useState('');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);

  // Step 2: Contact
  const [contactos, setContactos] = useState<ContactoData[]>([
    { tipo: 'WHATSAPP', valor: '' },
  ]);

  // Step 3: Horarios
  const [horarios, setHorarios] = useState<HorarioData[]>([]);

  // Load existing data
  useEffect(() => {
    async function loadData() {
      const { data: comercio } = await supabase
        .from('comercio')
        .select('descripcion, logo_path')
        .eq('id', comercioId)
        .single();

      if (comercio) {
        setDescripcion(comercio.descripcion || '');
        if (comercio.logo_path) setLogoPreview(getLogoUrl(comercio.logo_path));
      }

      const { data: contactosData } = await supabase
        .from('comercio_contacto')
        .select('tipo, valor')
        .eq('id_comercio', comercioId);

      if (contactosData && contactosData.length > 0) {
        setContactos(contactosData);
      }

      const { data: horariosData } = await supabase
        .from('comercio_horario')
        .select('dia, apertura, cierre')
        .eq('id_comercio', comercioId)
        .order('dia');

      if (horariosData && horariosData.length > 0) {
        setHorarios(horariosData);
      }
    }
    loadData();
  }, [comercioId]);

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setLogoFile(file);
      const reader = new FileReader();
      reader.onloadend = () => setLogoPreview(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const addContacto = () => {
    setContactos([...contactos, { tipo: 'WHATSAPP', valor: '' }]);
  };

  const removeContacto = (index: number) => {
    setContactos(contactos.filter((_, i) => i !== index));
  };

  const updateContacto = (index: number, field: keyof ContactoData, value: string) => {
    const updated = [...contactos];
    updated[index] = { ...updated[index], [field]: value };
    setContactos(updated);
  };

  const addHorario = () => {
    const nextDia = horarios.length > 0 
      ? Math.max(...horarios.map(h => h.dia)) + 1 
      : 1;
    if (nextDia <= 7) {
      setHorarios([...horarios, { dia: nextDia, apertura: '09:00', cierre: '18:00' }]);
    }
  };

  const removeHorario = (index: number) => {
    setHorarios(horarios.filter((_, i) => i !== index));
  };

  const updateHorario = (index: number, field: keyof HorarioData, value: string | number) => {
    const updated = [...horarios];
    updated[index] = { ...updated[index], [field]: value };
    setHorarios(updated);
  };

  const saveStep1 = async () => {
    setLoading(true);
    setError(null);

    try {
      let logoPath = null;
      if (logoFile) {
        const fileExt = logoFile.name.split('.').pop();
        const fileName = `${comercioId}-${Date.now()}.${fileExt}`;
        const { error: uploadError } = await supabase.storage
          .from('logos')
          .upload(fileName, logoFile);

        if (uploadError) throw uploadError;
        logoPath = fileName;
      }

      const { error: updateError } = await supabase
        .from('comercio')
        .update({
          descripcion: descripcion || null,
          logo_path: logoPath,
        })
        .eq('id', comercioId);

      if (updateError) throw updateError;

      setStep(2);
    } catch (err: any) {
      setError(err.message || 'Error al guardar');
    } finally {
      setLoading(false);
    }
  };

  const saveStep2 = async () => {
    setLoading(true);
    setError(null);

    try {
      await supabase
        .from('comercio_contacto')
        .delete()
        .eq('id_comercio', comercioId);

      const validContactos = contactos.filter(c => c.valor.trim());
      if (validContactos.length > 0) {
        const { error: insertError } = await supabase
          .from('comercio_contacto')
          .insert(
            validContactos.map(c => ({
              id_comercio: comercioId,
              tipo: c.tipo,
              valor: c.valor.trim(),
            }))
          );

        if (insertError) throw insertError;
      }

      setStep(3);
    } catch (err: any) {
      setError(err.message || 'Error al guardar contactos');
    } finally {
      setLoading(false);
    }
  };

  const saveStep3 = async () => {
    setLoading(true);
    setError(null);

    try {
      await supabase
        .from('comercio_horario')
        .delete()
        .eq('id_comercio', comercioId);

      if (horarios.length > 0) {
        const { error: insertError } = await supabase
          .from('comercio_horario')
          .insert(
            horarios.map(h => ({
              id_comercio: comercioId,
              dia: h.dia,
              apertura: h.apertura,
              cierre: h.cierre,
            }))
          );

        if (insertError) throw insertError;
      }

      setStep(4);
    } catch (err: any) {
      setError(err.message || 'Error al guardar horarios');
    } finally {
      setLoading(false);
    }
  };

  const renderStep1 = () => (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Completá la información de tu comercio</h2>
        <p className="mt-2 text-gray-600">
          Una buena descripción y un logo atractivo ayudan a que los clientes te encuentren.
        </p>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700">
          Descripción de tu comercio
        </label>
        <textarea
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
          rows={4}
          placeholder="Contanos qué hacés, qué ofrecés, tu historia..."
          className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700">
          Logo de tu comercio
        </label>
        <div className="mt-1 flex items-center space-x-4">
          {logoPreview ? (
            <img src={getLogoUrl(logoPreview) ?? logoPreview} alt="Logo preview" className="h-20 w-20 rounded-lg object-cover" />
          ) : (
            <div className="h-20 w-20 rounded-lg bg-gray-100 flex items-center justify-center">
              <svg className="h-8 w-8 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
          )}
          <input
            type="file"
            accept="image/*"
            onChange={handleLogoChange}
            className="hidden"
            id="logo-upload"
          />
          <label
            htmlFor="logo-upload"
            className="cursor-pointer rounded-md bg-white px-4 py-2 text-sm font-medium text-gray-700 border border-gray-300 hover:bg-gray-50"
          >
            {logoPreview ? 'Cambiar logo' : 'Subir logo'}
          </label>
        </div>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <button
        onClick={saveStep1}
        disabled={loading}
        className="w-full rounded-md bg-blue-600 px-4 py-3 text-white font-medium hover:bg-blue-700 disabled:bg-gray-400"
      >
        {loading ? 'Guardando...' : 'Continuar'}
      </button>
    </div>
  );

  const renderStep2 = () => (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">¿Cómo pueden contactarte?</h2>
        <p className="mt-2 text-gray-600">
          Agregá los canales de contacto para que los clientes te encuentren fácil.
        </p>
      </div>

      <div className="space-y-4">
        {contactos.map((contacto, index) => (
          <div key={index} className="flex gap-2">
            <select
              value={contacto.tipo}
              onChange={(e) => updateContacto(index, 'tipo', e.target.value)}
              className="rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
            >
              <option value="WHATSAPP">WhatsApp</option>
              <option value="INSTAGRAM">Instagram</option>
              <option value="FACEBOOK">Facebook</option>
              <option value="TELEGRAM">Telegram</option>
              <option value="WEBSITE">Sitio web</option>
              <option value="EMAIL">Email</option>
            </select>
            <input
              type="text"
              value={contacto.valor}
              onChange={(e) => updateContacto(index, 'valor', e.target.value)}
              placeholder={
                contacto.tipo === 'WHATSAPP' ? '5491123456789' :
                contacto.tipo === 'INSTAGRAM' ? '@tuusuario' :
                contacto.tipo === 'EMAIL' ? 'email@ejemplo.com' :
                'Valor'
              }
              className="flex-1 rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
            />
            {contactos.length > 1 && (
              <button
                onClick={() => removeContacto(index)}
                className="rounded-md px-3 py-2 text-red-600 hover:bg-red-50"
              >
                ✕
              </button>
            )}
          </div>
        ))}
      </div>

      <button
        onClick={addContacto}
        className="text-sm text-blue-600 hover:text-blue-700"
      >
        + Agregar otro canal
      </button>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex gap-3">
        <button
          onClick={() => setStep(1)}
          className="flex-1 rounded-md border border-gray-300 px-4 py-3 text-gray-700 font-medium hover:bg-gray-50"
        >
          Atrás
        </button>
        <button
          onClick={saveStep2}
          disabled={loading}
          className="flex-1 rounded-md bg-blue-600 px-4 py-3 text-white font-medium hover:bg-blue-700 disabled:bg-gray-400"
        >
          {loading ? 'Guardando...' : 'Continuar'}
        </button>
      </div>
    </div>
  );

  const renderStep3 = () => (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Horarios de atención</h2>
        <p className="mt-2 text-gray-600">
          Configurá los días y horarios en que tu comercio está abierto.
        </p>
      </div>

      <div className="space-y-3">
        {horarios.map((horario, index) => (
          <div key={index} className="flex items-center gap-2">
            <select
              value={horario.dia}
              onChange={(e) => updateHorario(index, 'dia', parseInt(e.target.value))}
              className="rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
            >
              {DIAS_SEMANA.map(dia => (
                <option key={dia.value} value={dia.value}>{dia.label}</option>
              ))}
            </select>
            <input
              type="time"
              value={horario.apertura}
              onChange={(e) => updateHorario(index, 'apertura', e.target.value)}
              className="rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
            />
            <span className="text-gray-500">a</span>
            <input
              type="time"
              value={horario.cierre}
              onChange={(e) => updateHorario(index, 'cierre', e.target.value)}
              className="rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
            />
            <button
              onClick={() => removeHorario(index)}
              className="rounded-md px-3 py-2 text-red-600 hover:bg-red-50"
            >
              ✕
            </button>
          </div>
        ))}
      </div>

      {horarios.length < 7 && (
        <button
          onClick={addHorario}
          className="text-sm text-blue-600 hover:text-blue-700"
        >
          + Agregar otro día
        </button>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex gap-3">
        <button
          onClick={() => setStep(2)}
          className="flex-1 rounded-md border border-gray-300 px-4 py-3 text-gray-700 font-medium hover:bg-gray-50"
        >
          Atrás
        </button>
        <button
          onClick={saveStep3}
          disabled={loading}
          className="flex-1 rounded-md bg-blue-600 px-4 py-3 text-white font-medium hover:bg-blue-700 disabled:bg-gray-400"
        >
          {loading ? 'Guardando...' : 'Continuar'}
        </button>
      </div>
    </div>
  );

  const renderStep4 = () => (
    <div className="space-y-6">
      <div className="text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
          <svg className="h-8 w-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h2 className="mt-4 text-2xl font-bold text-gray-900">¡Tu comercio está listo!</h2>
        <p className="mt-2 text-gray-600">
          Ya completaste toda la información necesaria. Ahora es momento de empezar a promocionar.
        </p>
      </div>

      <div className="space-y-4">
        <div className="rounded-lg border-2 border-blue-200 bg-blue-50 p-6">
          <h3 className="text-lg font-semibold text-gray-900">Creá tu primera promoción</h3>
          <p className="mt-2 text-sm text-gray-600">
            Las promociones son la mejor forma de atraer clientes nuevos. Creá tu primera promo en minutos.
          </p>
          <a
            href={`/seller/promo/nuevo?comercio=${comercioId}`}
            className="mt-4 inline-block w-full rounded-md bg-blue-600 px-4 py-3 text-center text-white font-medium hover:bg-blue-700"
          >
            Crear mi primera promoción
          </a>
        </div>

        <div className="rounded-lg border-2 border-purple-200 bg-purple-50 p-6">
          <h3 className="text-lg font-semibold text-gray-900">Mejorá a Plan Pro</h3>
          <p className="mt-2 text-sm text-gray-600">
            Con el Plan Pro obtenés promociones destacadas, analytics avanzados y más visibilidad.
          </p>
          <a
            href="/seller/plan-pro"
            className="mt-4 inline-block w-full rounded-md bg-purple-600 px-4 py-3 text-center text-white font-medium hover:bg-purple-700"
          >
            Conocer Plan Pro
          </a>
        </div>

        <a
          href="/seller/dashboard"
          className="block text-center text-sm text-gray-600 hover:text-gray-800"
        >
          Ir al dashboard →
        </a>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      {/* Progress bar */}
      <div className="mb-8">
        <div className="flex justify-between text-sm text-gray-600 mb-2">
          <span>Paso {step} de 4</span>
          <span>{Math.round((step / 4) * 100)}%</span>
        </div>
        <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-blue-600 transition-all duration-300"
            style={{ width: `${(step / 4) * 100}%` }}
          />
        </div>
      </div>

      {step === 1 && renderStep1()}
      {step === 2 && renderStep2()}
      {step === 3 && renderStep3()}
      {step === 4 && renderStep4()}
    </div>
  );
}
