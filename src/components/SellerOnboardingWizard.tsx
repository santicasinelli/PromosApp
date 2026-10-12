import { useState, useEffect, useRef } from "react";
import { getSupabaseBrowserClient } from "../lib/supabaseBrowser";
import { toWebpBlob } from "../lib/imageUtils";
import { normalizeUrl } from "../lib/url";
import ImageCropper from "./ImageCropper";

const LOGO_MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const LOGO_ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

interface Props {
  comercioId: string;
}

interface CityOption {
  id: string;
  nombre: string;
  provincia: string;
  pais: string;
}

interface ContactoData {
  tipo: "WHATSAPP" | "INSTAGRAM" | "FACEBOOK" | "WEBSITE" | "EMAIL";
  valor: string;
}

interface TurnoDia {
  apertura: string | null; // Turno 1
  cierre: string | null;
  apertura_2: string | null; // Turno 2 (si cierra y reabre)
  cierre_2: string | null;
}

type TurnoCol = 1 | 2;

const DIAS_SEMANA = [
  { value: 1, label: "Lunes" },
  { value: 2, label: "Martes" },
  { value: 3, label: "Miércoles" },
  { value: 4, label: "Jueves" },
  { value: 5, label: "Viernes" },
  { value: 6, label: "Sábado" },
  { value: 7, label: "Domingo" },
];

const TURNO_DIA_VACIO: TurnoDia = {
  apertura: null,
  cierre: null,
  apertura_2: null,
  cierre_2: null,
};

const fmtHora = (t: string | null): string =>
  t ? t.replace(/:\d{2}$/, "") : "";

const parseMin = (t: string | null): number | null => {
  if (!t) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(t);
  if (!m) return null;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
};

interface TurnoCellProps {
  valor: { apertura: string | null; cierre: string | null };
  day: TurnoDia;
  dia: number;
  turno: TurnoCol;
  editTarget: { dia: number; turno: TurnoCol } | null;
  editValue: { apertura: string; cierre: string };
  onStart: (dia: number, turno: TurnoCol) => void;
  onEditValue: (v: { apertura: string; cierre: string }) => void;
  onSave: () => void;
  onCancel: () => void;
  onClear: (dia: number, turno: TurnoCol) => void;
}

function TurnoCell({
  valor,
  day,
  dia,
  turno,
  editTarget,
  editValue,
  onStart,
  onEditValue,
  onSave,
  onCancel,
  onClear,
}: TurnoCellProps) {
  const editing = editTarget?.dia === dia && editTarget.turno === turno;
  const assigned = Boolean(valor.apertura && valor.cierre);

  if (editing) {
    const t1Existe = Boolean(day.apertura && day.cierre);
    const t1CierreMin = parseMin(day.cierre);
    const t2AperturaMin = parseMin(day.apertura_2);
    const aMin = parseMin(editValue.apertura);
    const cMin = parseMin(editValue.cierre);

    // Apertura siempre anterior al cierre (mismo turno).
    let canSave = aMin != null && cMin != null && aMin < cMin;
    let invalido: string | null = null;

    if (turno === 1) {
      // El Horario 2 (si existe) debe abrir después del cierre del Horario 1.
      if (t2AperturaMin != null && cMin != null && cMin >= t2AperturaMin) {
        canSave = false;
        invalido = `El Horario 2 abre a las ${fmtHora(day.apertura_2)} — el Horario 1 debe cerrar antes.`;
      }
    } else {
      // Horario 2 requiere Horario 1 y debe empezar después de su cierre.
      if (!t1Existe) {
        canSave = false;
        invalido = "Primero asigná el Horario 1.";
      } else if (aMin != null && t1CierreMin != null && aMin <= t1CierreMin) {
        canSave = false;
        invalido = `El Horario 2 debe abrir después del cierre del Horario 1 (${fmtHora(day.cierre)}).`;
      }
    }

    return (
      <div className="flex flex-col justify-center gap-1 rounded-lg border border-blue-300 bg-blue-50 p-1.5">
        <input
          type="time"
          value={editValue.apertura}
          onChange={(e) =>
            onEditValue({ ...editValue, apertura: e.target.value })
          }
          className="w-full rounded border border-blue-200 bg-white px-1 py-1 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
        />
        <span className="text-center text-[10px] text-gray-400">hasta</span>
        <input
          type="time"
          value={editValue.cierre}
          onChange={(e) =>
            onEditValue({ ...editValue, cierre: e.target.value })
          }
          className="w-full rounded border border-blue-200 bg-white px-1 py-1 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
        />
        {invalido ? (
          <p className="text-[10px] leading-tight text-red-500">{invalido}</p>
        ) : !canSave ? (
          <p className="text-[10px] leading-tight text-red-500">
            La apertura debe ser anterior al cierre.
          </p>
        ) : null}
        <div className="mt-0.5 flex items-center justify-between gap-1">
          <button
            onClick={onSave}
            disabled={!canSave}
            className="rounded bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:bg-gray-300 disabled:text-gray-500"
          >
            Guardar
          </button>
          <div className="flex items-center gap-1">
            {assigned && (
              <button
                onClick={() => onClear(dia, turno)}
                className="rounded px-2 py-1 text-xs text-red-600 hover:bg-red-50"
              >
                Quitar
              </button>
            )}
            <button
              onClick={onCancel}
              className="rounded px-2 py-1 text-xs text-gray-500 hover:bg-gray-100"
            >
              Cancelar
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (assigned) {
    return (
      <div className="group flex items-center justify-between gap-1 rounded-lg border border-sand-200 bg-white px-2 py-2">
        <button
          onClick={() => onStart(dia, turno)}
          className="text-xs font-medium text-ink tabular-nums hover:text-brand"
        >
          {fmtHora(valor.apertura)} – {fmtHora(valor.cierre)}
        </button>
        <button
          onClick={() => onClear(dia, turno)}
          className="rounded px-1 text-xs text-gray-400 opacity-0 transition-opacity hover:text-red-600 group-hover:opacity-100"
          aria-label="Quitar horario"
        >
          ✕
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={() => onStart(dia, turno)}
      className="min-h-9 rounded-lg border border-dashed border-gray-300 px-2 py-2 text-xs text-gray-400 transition-colors hover:border-blue-400 hover:text-blue-600"
    >
      + Asignar
    </button>
  );
}

const STEPS = [
  {
    title: "¿Cómo se llama tu comercio?",
    desc: "El nombre es lo primero que ven los clientes para reconocerte.",
  },
  {
    title: "¿Dónde está tu comercio?",
    desc: "La dirección (o tu web si sos solo online) con la que te van a encontrar.",
  },
  {
    title: "Subí tu logo",
    desc: "Un logo atractivo hace que tu comercio sea más memorable.",
  },
  {
    title: "Describí tu comercio",
    desc: "Contanos qué hacés, qué ofrecés, tu historia...",
  },
  {
    title: "Horarios de atención",
    desc: "Configurá los días y horarios en que tu comercio está abierto.",
  },
  {
    title: "¿Cómo pueden contactarte?",
    desc: "Agregá los canales de contacto para que los clientes te encuentren fácil.",
  },
];

const TOTAL_STEPS = STEPS.length;

export default function SellerOnboardingWizard({ comercioId }: Props) {
  const supabase = getSupabaseBrowserClient();

  const getLogoUrl = (path: string | null | undefined): string | null => {
    if (!path) return null;
    if (path.startsWith("http") || path.startsWith("data:") || path.startsWith("blob:")) return path;
    const { data } = supabase.storage.from("logos").getPublicUrl(path);
    return data.publicUrl;
  };

  // Pasos 0..TOTAL_STEPS-1 + pantalla final (paso TOTAL_STEPS)
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Paso 0: Nombre
  const [nombre, setNombre] = useState("");

  // Paso 1: Ubicación (dirección + ciudad). Los datos del comercio ya no se
  // piden en el registro (ver AuthForm): se cargan o se editan acá.
  const [calle, setCalle] = useState("");
  const [nro, setNro] = useState("");
  const [cityQuery, setCityQuery] = useState("");
  const [cityOptions, setCityOptions] = useState<CityOption[]>([]);
  const [selectedCity, setSelectedCity] = useState<CityOption | null>(null);
  const cityDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Un comercio solo online no tiene dirección: el paso Ubicación no la exige.
  const [esOnline, setEsOnline] = useState(false);
  // Para un comercio online, su web es el análogo a la dirección: se guarda en
  // `comercio.web` (no es un canal de contacto) y la muestra la ficha.
  const [webUrl, setWebUrl] = useState("");

  // Paso 2: Logo
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [cropLogoFile, setCropLogoFile] = useState<File | null>(null);

  // Paso 3: Descripción
  const [descripcion, setDescripcion] = useState("");

  // Paso 4: Horarios (matriz 7 días × 2 turnos)
  const [horarios, setHorarios] = useState<Record<number, TurnoDia>>({});
  const [editTarget, setEditTarget] = useState<{
    dia: number;
    turno: TurnoCol;
  } | null>(null);
  const [editValue, setEditValue] = useState<{
    apertura: string;
    cierre: string;
  }>({ apertura: "09:00", cierre: "18:00" });

  // Paso 5: Contactos
  const [contactos, setContactos] = useState<ContactoData[]>([
    { tipo: "WHATSAPP", valor: "" },
  ]);

  // Load existing data
  useEffect(() => {
    async function loadData() {
      const { data: comercio } = await supabase
        .from("comercio")
        .select(
          "nombre, descripcion, logo_path, online, web, id_direccion, direccion:direccion ( calle, nro, ciudad:ciudad ( id, nombre ) )",
        )
        .eq("id", comercioId)
        .single();

      if (comercio) {
        if (comercio.nombre) setNombre(comercio.nombre);
        setDescripcion(comercio.descripcion || "");
        if (comercio.logo_path) setLogoPreview(getLogoUrl(comercio.logo_path));
        setEsOnline(comercio.online === true);
        setWebUrl((comercio as any).web ?? "");

        const dir = (comercio as any).direccion;
        if (dir) {
          setCalle(dir.calle ?? "");
          setNro(dir.nro ?? "");
          if (dir.ciudad) {
            setSelectedCity({
              id: dir.ciudad.id,
              nombre: dir.ciudad.nombre,
              provincia: "",
              pais: "",
            });
            setCityQuery(dir.ciudad.nombre);
          }
        }
      }

      const { data: contactosData } = await supabase
        .from("comercio_contacto")
        .select("tipo, valor")
        .eq("id_comercio", comercioId);

      if (contactosData && contactosData.length > 0) {
        // La web del comercio se administra en el paso Ubicación (paso 1), no
        // como un contacto manual en este paso.
        setContactos(contactosData.filter((c) => c.tipo !== "WEBSITE"));
      }

      const { data: horariosData } = await supabase
        .from("comercio_horario")
        .select("dia, apertura, cierre, apertura_2, cierre_2")
        .eq("id_comercio", comercioId)
        .order("dia");

      if (horariosData && horariosData.length > 0) {
        const mapa: Record<number, TurnoDia> = {};
        for (const h of horariosData as any[]) {
          mapa[h.dia] = {
            apertura: h.apertura ?? null,
            cierre: h.cierre ?? null,
            apertura_2: h.apertura_2 ?? null,
            cierre_2: h.cierre_2 ?? null,
          };
        }
        setHorarios(mapa);
      }
    }
    loadData();
  }, [comercioId]);

  // Autocomplete de ciudad: hace falta el id real de `ciudad` para la dirección,
  // así que la selección tiene que salir de la lista, no de un texto libre.
  useEffect(() => {
    setSelectedCity((prev) =>
      prev && prev.nombre === cityQuery ? prev : null,
    );

    if (cityDebounceRef.current) clearTimeout(cityDebounceRef.current);
    if (cityQuery.trim().length < 2) {
      setCityOptions([]);
      return;
    }
    cityDebounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/ciudades?q=${encodeURIComponent(cityQuery.trim())}`,
        );
        const data = await res.json();
        setCityOptions(Array.isArray(data) ? data : []);
      } catch {
        setCityOptions([]);
      }
    }, 250);
  }, [cityQuery]);

  const pickCity = (option: CityOption) => {
    setSelectedCity(option);
    setCityQuery(option.nombre);
    setCityOptions([]);
  };

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!LOGO_ALLOWED_TYPES.includes(file.type)) {
      setError("Formato no permitido. Usá JPG, PNG o WebP.");
      return;
    }
    if (file.size > LOGO_MAX_FILE_SIZE) {
      setError("El logo supera los 5 MB.");
      return;
    }
    setError(null);
    // El logo no se sube directo: pasa por la vista de recorte (1:1) para que
    // quede cuadrado, como se muestra en las tarjetas y en la ficha.
    setCropLogoFile(file);
  };

  const handleLogoCropped = (blob: Blob) => {
    setCropLogoFile(null);
    const file = new File([blob], `logo-${Date.now()}.webp`, {
      type: blob.type || "image/webp",
    });
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(blob));
  };

  const addContacto = () => {
    setContactos([...contactos, { tipo: "WHATSAPP", valor: "" }]);
  };

  const removeContacto = (index: number) => {
    setContactos(contactos.filter((_, i) => i !== index));
  };

  const updateContacto = (
    index: number,
    field: keyof ContactoData,
    value: string,
  ) => {
    const updated = [...contactos];
    updated[index] = { ...updated[index], [field]: value };
    setContactos(updated);
  };

  const getTurno = (
    dia: number,
    turno: TurnoCol,
  ): { apertura: string | null; cierre: string | null } => {
    const d = horarios[dia];
    if (!d) return { apertura: null, cierre: null };
    if (turno === 1) return { apertura: d.apertura, cierre: d.cierre };
    return { apertura: d.apertura_2, cierre: d.cierre_2 };
  };

  const setTurno = (
    dia: number,
    turno: TurnoCol,
    apertura: string | null,
    cierre: string | null,
  ) => {
    setHorarios((prev) => {
      const base = prev[dia] ? { ...prev[dia] } : { ...TURNO_DIA_VACIO };
      if (turno === 1) {
        base.apertura = apertura;
        base.cierre = cierre;
      } else {
        base.apertura_2 = apertura;
        base.cierre_2 = cierre;
      }
      return { ...prev, [dia]: base };
    });
  };

  const startEdit = (dia: number, turno: TurnoCol) => {
    const cur = getTurno(dia, turno);
    setEditValue({
      apertura: cur.apertura ?? (turno === 1 ? "09:00" : ""),
      cierre: cur.cierre ?? (turno === 1 ? "18:00" : ""),
    });
    setEditTarget({ dia, turno });
  };

  const saveEdit = () => {
    if (!editTarget) return;
    const a = parseMin(editValue.apertura);
    const c = parseMin(editValue.cierre);
    if (a == null || c == null || a >= c) return;
    setTurno(
      editTarget.dia,
      editTarget.turno,
      editValue.apertura,
      editValue.cierre,
    );
    setEditTarget(null);
  };

  const clearTurno = (dia: number, turno: TurnoCol) => {
    setTurno(dia, turno, null, null);
    if (editTarget?.dia === dia && editTarget.turno === turno)
      setEditTarget(null);
  };

  const validarPaso = (): string | null => {
    if (step === 0 && !nombre.trim()) return "El nombre es obligatorio.";
    if (step === 1 && !esOnline) {
      if (!calle.trim()) return "Completá la calle.";
      if (!selectedCity) return "Elegí la ciudad de la lista.";
    }
    if (step === 1 && esOnline) {
      if (!normalizeUrl(webUrl))
        return "Completá la web de tu comercio (ej.: mitienda.com).";
    }
    if (
      step === 4 &&
      !esOnline &&
      !Object.values(horarios).some((d) => Boolean(d.apertura && d.cierre))
    ) {
      return "Configurá al menos un día con horario.";
    }
    return null;
  };

  const guardarUbicacion = async () => {
    const geoRes = await fetch(
      `/api/geocode-forward?address=${encodeURIComponent(`${calle} ${nro}`.trim())}&city=${encodeURIComponent(selectedCity!.nombre)}`,
    );
    const geo = await geoRes.json();
    if (geo.lat == null || geo.lon == null) {
      throw new Error(
        "No pudimos ubicar esa dirección en el mapa. Revisá que esté bien escrita e incluya la ciudad.",
      );
    }

    const datos = {
      id_ciudad: selectedCity!.id,
      calle: calle.trim(),
      nro: nro.trim() || null,
      localizacion: `SRID=4326;POINT(${geo.lon} ${geo.lat})`,
    };

    const { data: comercio, error: comercioError } = await supabase
      .from("comercio")
      .select("id_direccion")
      .eq("id", comercioId)
      .single();
    if (comercioError || !comercio)
      throw comercioError ?? new Error("No encontramos tu comercio.");

    // Un comercio sin dirección (online, o creado sin ella) recibe una nueva;
    // si ya tenía, se editó la existente para no dejar huérfana la anterior.
    if (!comercio.id_direccion) {
      const { data: nueva, error: insertError } = await supabase
        .from("direccion")
        .insert(datos)
        .select("id")
        .single();
      if (insertError) throw insertError;

      const { error } = await supabase
        .from("comercio")
        .update({ id_direccion: nueva.id })
        .eq("id", comercioId);
      if (error) throw error;
      return;
    }

    const { data: actualizada, error } = await supabase
      .from("direccion")
      .update(datos)
      .eq("id", comercio.id_direccion)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!actualizada)
      throw new Error(
        "No encontramos la dirección de tu comercio. Probá de nuevo.",
      );
  };

  // La web de un comercio online es un dato del comercio: se guarda en
  // `comercio.web` (paso Ubicación) y el paso 5 no la mezcla con los contactos,
  // así nunca aparece como un canal de contacto editable.
  const guardarWeb = async (web: string | null) => {
    const { error } = await supabase
      .from("comercio")
      .update({ web })
      .eq("id", comercioId);
    if (error) throw error;
    setWebUrl(web ?? "");
  };

  const continuar = async () => {
    const invalido = validarPaso();
    if (invalido) {
      setError(invalido);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      switch (step) {
        case 0: {
          const { error } = await supabase
            .from("comercio")
            .update({ nombre: nombre.trim() })
            .eq("id", comercioId);
          if (error) throw error;
          break;
        }
        case 1: {
          if (esOnline) {
            // Solo cambia la bandera y la web: el comercio queda sin dirección.
            await guardarWeb(webUrl.trim() ? normalizeUrl(webUrl) : null);
            const { error } = await supabase
              .from("comercio")
              .update({ online: true })
              .eq("id", comercioId);
            if (error) throw error;
          } else {
            // Pasó de online a físico: la dirección vuelve a contar.
            const { error } = await supabase
              .from("comercio")
              .update({ online: false })
              .eq("id", comercioId);
            if (error) throw error;
            await guardarUbicacion();
          }
          break;
        }
        case 2: {
          if (logoFile) {
            const blob = await toWebpBlob(logoFile, {
              maxSize: 512,
              quality: 0.9,
            });
            const isWebp = blob.type === "image/webp";
            const fileExt = isWebp ? "webp" : logoFile.name.split(".").pop();
            const fileName = `${comercioId}-${Date.now()}.${fileExt}`;
            const { error: uploadError } = await supabase.storage
              .from("logos")
              .upload(fileName, blob, {
                contentType: blob.type || "image/webp",
              });
            if (uploadError) throw uploadError;
            const { error: updateError } = await supabase
              .from("comercio")
              .update({ logo_path: fileName })
              .eq("id", comercioId);
            if (updateError) throw updateError;
            setLogoFile(null);
          }
          break;
        }
        case 3: {
          const { error } = await supabase
            .from("comercio")
            .update({ descripcion: descripcion || null })
            .eq("id", comercioId);
          if (error) throw error;
          break;
        }
        case 4: {
          // Un comercio solo online no tiene horarios de local que configurar.
          if (esOnline) break;
          await supabase
            .from("comercio_horario")
            .delete()
            .eq("id_comercio", comercioId);

          const diasDefinidos = Object.entries(horarios)
            .filter(([, d]) => Boolean(d.apertura && d.cierre))
            .map(([k]) => parseInt(k, 10));

          if (diasDefinidos.length > 0) {
            const filas = diasDefinidos.map((dia) => {
              const d = horarios[dia];
              // El 2º turno solo se guarda si arranca después del cierre del 1º.
              const validoTurno2 = Boolean(
                d.apertura_2 &&
                d.cierre_2 &&
                parseMin(d.apertura_2)! > parseMin(d.cierre)!,
              );
              return {
                id_comercio: comercioId,
                dia,
                apertura: d.apertura,
                cierre: d.cierre,
                apertura_2: validoTurno2 ? d.apertura_2 : null,
                cierre_2: validoTurno2 ? d.cierre_2 : null,
              };
            });
            const { error: insertError } = await supabase
              .from("comercio_horario")
              .insert(filas);
            if (insertError) throw insertError;
          }
          break;
        }
        case 5: {
          await supabase
            .from("comercio_contacto")
            .delete()
            .eq("id_comercio", comercioId);

          const validContactos = contactos.filter((c) => c.valor.trim());
          const filas = validContactos.map((c) => ({
            id_comercio: comercioId,
            tipo: c.tipo,
            valor: c.valor.trim(),
          }));
          if (filas.length > 0) {
            const { error: insertError } = await supabase
              .from("comercio_contacto")
              .insert(filas);
            if (insertError) throw insertError;
          }
          break;
        }
      }

      setStep((s) => s + 1);
    } catch (err: any) {
      setError(err.message || "Error al guardar");
    } finally {
      setLoading(false);
    }
  };

  const renderStep = () => {
    if (step === 0) {
      return (
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Nombre del comercio
          </label>
          <input
            type="text"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            autoFocus
            maxLength={120}
            placeholder="Ej.: Panadería Don José"
            className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
          />
        </div>
      );
    }

    // Paso 1: Ubicación
    if (step === 1) {
      return (
        <div className="space-y-4">
          <fieldset>
            <legend className="block text-sm font-medium text-gray-700">
              ¿Tu comercio tiene un local físico?
            </legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {[
                {
                  valor: false,
                  titulo: "Sí, tiene local",
                  ayuda: "Va a aparecer en el mapa.",
                },
                {
                  valor: true,
                  titulo: "No, es solo online",
                  ayuda: "Las promos se redimen online.",
                },
              ].map((opcion) => (
                <label
                  key={String(opcion.valor)}
                  className={`flex cursor-pointer items-start gap-2 rounded-md border p-3 ${
                    esOnline === opcion.valor
                      ? "border-brand bg-brand/5"
                      : "border-gray-300 hover:bg-gray-50"
                  }`}
                >
                  <input
                    type="radio"
                    name="wizardTipoComercio"
                    checked={esOnline === opcion.valor}
                    onChange={() => {
                      setEsOnline(opcion.valor);
                      setError(null);
                    }}
                    className="mt-0.5 border-gray-300 text-brand focus:ring-brand"
                  />
                  <span>
                    <span className="block text-sm font-medium text-gray-800">
                      {opcion.titulo}
                    </span>
                    <span className="block text-xs text-gray-500">
                      {opcion.ayuda}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          {esOnline ? (
            <>
              <div>
                <label
                  htmlFor="wizardWeb"
                  className="block text-sm font-medium text-gray-700"
                >
                  Web de tu comercio
                </label>
                <input
                  id="wizardWeb"
                  type="text"
                  inputMode="url"
                  autoComplete="url"
                  value={webUrl}
                  onChange={(e) => setWebUrl(e.target.value)}
                  autoFocus
                  maxLength={200}
                  placeholder="Ej.: mitienda.com"
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                />
              </div>
              <p className="rounded-md bg-gray-50 p-3 text-sm text-gray-600">
                No hace falta cargar una dirección: las promociones de un
                comercio online se redimen desde la web y no se muestra en el
                mapa.
              </p>
            </>
          ) : (
            <>
              <div>
                <label
                  htmlFor="wizardCalle"
                  className="block text-sm font-medium text-gray-700"
                >
                  Calle
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    id="wizardCalle"
                    type="text"
                    value={calle}
                    onChange={(e) => setCalle(e.target.value)}
                    autoFocus
                    maxLength={200}
                    placeholder="Ej.: Av. Corrientes"
                    className="flex-1 rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                  />
                  <input
                    type="text"
                    value={nro}
                    onChange={(e) => setNro(e.target.value)}
                    maxLength={20}
                    placeholder="N°"
                    aria-label="Número"
                    className="w-28 rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="relative">
                <label
                  htmlFor="wizardCity"
                  className="block text-sm font-medium text-gray-700"
                >
                  Ciudad
                </label>
                <input
                  id="wizardCity"
                  type="text"
                  value={cityQuery}
                  onChange={(e) => setCityQuery(e.target.value)}
                  placeholder="Empezá a escribir tu ciudad…"
                  autoComplete="off"
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                />
                {cityOptions.length > 0 && (
                  <ul className="absolute z-10 mt-1 max-h-48 w-full overflow-y-auto rounded-md border border-gray-300 bg-white shadow-lg">
                    {cityOptions.map((c) => (
                      <li key={c.id}>
                        <button
                          type="button"
                          onClick={() => pickCity(c)}
                          className="block w-full px-3 py-2 text-left text-sm hover:bg-gray-50"
                        >
                          {c.nombre}{" "}
                          <span className="text-gray-500">— {c.provincia}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {!selectedCity && cityQuery.trim().length >= 2 && (
                  <p className="mt-1 text-xs text-gray-500">
                    Elegí una ciudad de la lista.
                  </p>
                )}
              </div>

              <p className="text-xs text-gray-500">
                La dirección se usa para mostrarte en el mapa y para que los
                clientes te encuentren.
              </p>
            </>
          )}
        </div>
      );
    }

    // Paso 2: Logo
    if (step === 2) {
      return (
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Logo de tu comercio
          </label>
          <div className="mt-1 flex items-center space-x-4">
            {logoPreview ? (
              <img
                src={getLogoUrl(logoPreview) ?? logoPreview}
                alt="Logo preview"
                className="h-20 w-20 rounded-lg object-cover"
              />
            ) : (
              <div className="h-20 w-20 rounded-lg bg-gray-100 flex items-center justify-center">
                <svg
                  className="h-8 w-8 text-gray-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                  />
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
              {logoPreview ? "Cambiar logo" : "Subir logo"}
            </label>
          </div>
        </div>
      );
    }

    // Paso 3: Descripción
    if (step === 3) {
      return (
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Descripción de tu comercio
          </label>
          <textarea
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            rows={4}
            autoFocus
            placeholder="Vendemos alta ropa..."
            className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
          />
        </div>
      );
    }

    // Paso 4: Horarios
    if (step === 4) {
      // Paso 4: Horarios. Un comercio solo online no los necesita.
      if (esOnline) {
        return (
          <div className="rounded-md bg-gray-50 p-4 text-sm text-gray-600">
            Como tu comercio es solo online no hace falta configurar horarios
            de atención.
          </div>
        );
      }

      return (
        <div className="space-y-4">
          <div className="grid grid-cols-[4rem_1fr_1fr] gap-2">
            <span className="pl-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
              Día
            </span>
            <span className="text-center text-xs font-semibold uppercase tracking-wide text-gray-500">
              Horario 1
            </span>
            <span className="text-center text-xs font-semibold uppercase tracking-wide text-gray-500">
              Horario 2
            </span>
          </div>

          {DIAS_SEMANA.map((dia) => (
            <div
              key={dia.value}
              className="grid grid-cols-[4rem_1fr_1fr] items-stretch gap-2"
            >
              <span className="flex items-center rounded-lg bg-gray-50 px-2 py-2 text-sm font-medium text-gray-800">
                {dia.label}
              </span>

              <TurnoCell
                valor={getTurno(dia.value, 1)}
                day={horarios[dia.value] ?? TURNO_DIA_VACIO}
                turno={1}
                dia={dia.value}
                editTarget={editTarget}
                editValue={editValue}
                onStart={startEdit}
                onEditValue={setEditValue}
                onSave={saveEdit}
                onCancel={() => setEditTarget(null)}
                onClear={clearTurno}
              />

              <TurnoCell
                valor={getTurno(dia.value, 2)}
                day={horarios[dia.value] ?? TURNO_DIA_VACIO}
                turno={2}
                dia={dia.value}
                editTarget={editTarget}
                editValue={editValue}
                onStart={startEdit}
                onEditValue={setEditValue}
                onSave={saveEdit}
                onCancel={() => setEditTarget(null)}
                onClear={clearTurno}
              />
            </div>
          ))}
        </div>
      );
    }

    // Paso 5: Contactos
    return (
      <div className="space-y-4">
        <div className="space-y-4">
          {contactos.map((contacto, index) => (
            <div key={index} className="flex gap-2">
              <select
                value={contacto.tipo}
                onChange={(e) => updateContacto(index, "tipo", e.target.value)}
                className="rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
              >
                <option value="WHATSAPP">WhatsApp</option>
                <option value="INSTAGRAM">Instagram</option>
                <option value="FACEBOOK">Facebook</option>
                <option value="EMAIL">Email</option>
              </select>
              <input
                type="text"
                value={contacto.valor}
                onChange={(e) => updateContacto(index, "valor", e.target.value)}
                autoFocus={index === 0}
                placeholder={
                  contacto.tipo === "WHATSAPP"
                    ? "5491123456789"
                    : contacto.tipo === "INSTAGRAM"
                      ? "@tuusuario"
                      : contacto.tipo === "EMAIL"
                        ? "email@ejemplo.com"
                        : "Valor"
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
      </div>
    );
  };

  const renderDone = () => (
    <div className="space-y-6">
      <div className="text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
          <svg
            className="h-8 w-8 text-green-600"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M5 13l4 4L19 7"
            />
          </svg>
        </div>
        <h2 className="mt-4 text-2xl font-bold text-gray-900">
          ¡Tu comercio está listo!
        </h2>
        <p className="mt-2 text-gray-600">
          Ya completaste toda la información necesaria. Ahora es momento de
          empezar a promocionar.
        </p>
      </div>

      <a
        href={`/seller/comercio`}
        className="mx-auto block w-full max-w-xs rounded-md bg-brand px-4 py-3 text-center text-white font-medium hover:bg-brand-dark"
      >
        Ver mi comercio
      </a>
    </div>
  );

  const irAtras = () => {
    setError(null);
    setStep((s) => s - 1);
  };

  return (
    <div
      className={`mx-auto max-w-2xl px-4 py-8 ${
        step >= TOTAL_STEPS ? "flex flex-1 flex-col justify-center" : ""
      }`}
    >
      {step < TOTAL_STEPS && (
        <div className="mb-8">
          {/* Dots: permiten volver a pasos anteriores */}
          <div className="flex justify-center gap-3">
            {STEPS.map((s, i) => (
              <button
                key={s.title}
                type="button"
                onClick={() => i < step && (setError(null), setStep(i))}
                disabled={i > step}
                aria-label={`Paso ${i + 1}: ${s.title}`}
                className={`h-2.5 w-2.5 rounded-full transition-colors ${
                  i === step
                    ? "bg-blue-600 scale-125"
                    : i < step
                      ? "bg-gray-400 hover:bg-gray-500 cursor-pointer"
                      : "bg-gray-200"
                }`}
              />
            ))}
          </div>
        </div>
      )}

      {step < TOTAL_STEPS ? (
        <div className="space-y-6">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">
              {STEPS[step].title}
            </h2>
            <p className="mt-2 text-gray-600">{STEPS[step].desc}</p>
          </div>

          {renderStep()}

          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="flex gap-3">
            {step > 0 && (
              <button
                onClick={irAtras}
                className="flex-1 rounded-md border border-gray-300 px-4 py-3 text-gray-700 font-medium hover:bg-gray-50"
              >
                Atrás
              </button>
            )}
            <button
              onClick={continuar}
              disabled={loading}
              className={`rounded-md bg-blue-600 px-4 py-3 text-white font-medium hover:bg-blue-700 disabled:bg-gray-400 ${step === 0 ? "w-full" : "flex-1"}`}
            >
              {loading
                ? "Guardando..."
                : step === TOTAL_STEPS - 1
                  ? "Finalizar"
                  : "Continuar"}
            </button>
          </div>
        </div>
      ) : (
        renderDone()
      )}

      {cropLogoFile && (
        <ImageCropper
          file={cropLogoFile}
          aspect={1}
          onCancel={() => setCropLogoFile(null)}
          onConfirm={handleLogoCropped}
        />
      )}
    </div>
  );
}
