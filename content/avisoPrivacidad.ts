// BORRADOR: revisar con un abogado antes de publicar. No es asesoría legal.
//
// S12-04: texto editable del Aviso de privacidad de condomina. Los datos de la empresa NO se inventan: van como
// placeholders [[ASI]] que la pantalla resalta. Una prueba unitaria impide publicar una versión sin "borrador" que
// todavía tenga placeholders.
//
// Nota para el abogado y para Jorge (Diseño §3.5):
// - Los apartados siguen lo que pide la LFPDPPP, pero la ley se reformó en 2025 (nueva LFPDPPP; cambió la autoridad
//   garante): plazos y autoridad deben confirmarse con la ley vigente.
// - Definir si condomina es RESPONSABLE o ENCARGADO frente a los datos de los condóminos (probablemente la
//   administradora es responsable y condomina encargada, con contrato de encargo). Eso puede requerir dos avisos; la
//   pantalla y la aceptación están pensadas para un solo texto versionado (si hacen falta dos, es backlog).
// - Datos financieros: consentimiento EXPRESO (por eso la casilla y la aceptación con versión y fecha en el servidor).
//
// Al publicar: llenar todos los [[...]], cambiar PRIVACY_VERSION (sin "borrador") y PRIVACY_UPDATED_AT. Cambiar la
// versión hace que todos los usuarios lo acepten de nuevo al entrar.

export const PRIVACY_VERSION = "2027-01-borrador";
export const PRIVACY_UPDATED_AT = "2026-12-23";

/** `after`: párrafos que van después de la lista. */
export type PrivacySection = { id: string; title: string; paragraphs: string[]; bullets?: string[]; after?: string[] };

export const PRIVACY_SECTIONS: PrivacySection[] = [
  {
    id: "responsable",
    title: "1. Identidad y domicilio del responsable",
    paragraphs: [
      "[[RAZON_SOCIAL]] («condomina»), con domicilio en [[DOMICILIO_COMPLETO]], es responsable del tratamiento de tus datos personales.",
      "Si usas condomina porque tu condominio la contrató, la administración de tu condominio ([[NOMBRE_ADMINISTRADORA]] o la que te dio acceso) también trata tus datos para administrar el condominio.",
    ],
  },
  {
    id: "datos",
    title: "2. Datos personales que tratamos",
    paragraphs: ["Para darte el servicio tratamos estas categorías de datos:"],
    after: ["No tratamos datos personales sensibles. [[CONFIRMAR]]"],
    bullets: [
      "Identificación y contacto: nombre, correo electrónico y teléfono si lo proporcionas.",
      "Datos de tu unidad: condominio, identificador de la unidad, si eres propietario o inquilino y si formas parte del comité.",
      "Datos patrimoniales o financieros: cargos, pagos, comprobantes de transferencia y saldos.",
      "Uso de áreas comunes (reservaciones), incidencias y comentarios que escribas.",
      "Datos técnicos: dirección IP y fecha de acceso.",
    ],
  },
  {
    id: "finalidades",
    title: "3. Finalidades",
    paragraphs: [
      "Finalidades primarias (necesarias para el servicio):",
    ],
    after: [
      "Finalidades secundarias: [[FINALIDADES_SECUNDARIAS_O_ELIMINAR]]. Puedes negarte escribiendo a [[CORREO_PRIVACIDAD]]; tu negativa no afecta el servicio.",
    ],
    bullets: [
      "Crear y administrar tu cuenta.",
      "Estado de cuenta, cobranza, registro y conciliación de pagos.",
      "Reservaciones de áreas comunes.",
      "Incidencias y comunicados de tu condominio.",
      "Seguridad de la cuenta: recuperar tu contraseña, invitaciones y registros de acceso.",
    ],
  },
  {
    id: "transferencias",
    title: "4. Transferencias y remisiones",
    paragraphs: [
      "Compartimos tus datos con la administración de tu condominio y, si eres miembro del comité de vigilancia, con información financiera agregada del condominio.",
      "Proveedores que nos prestan servicios como encargados: hospedaje ([[PROVEEDOR_HOSPEDAJE]]) y envío de correo (Mailgun, [[CONFIRMAR_PROVEEDOR_Y_PAIS]]). También con autoridades cuando la ley lo exija.",
      "No vendemos tus datos. Transferencias que requieren tu consentimiento: [[REVISAR]].",
    ],
  },
  {
    id: "arco",
    title: "5. Derechos ARCO y revocación del consentimiento",
    paragraphs: [
      "Tienes derecho a Acceder a tus datos, Rectificarlos, Cancelarlos y Oponerte a su tratamiento (derechos ARCO).",
      "Para ejercerlos envía una solicitud a [[CORREO_PRIVACIDAD]] (o [[DOMICILIO_O_FORMULARIO]]) con tu nombre, un medio para responderte, un documento que acredite tu identidad o representación, la descripción clara de lo que pides y, si es una rectificación, el dato correcto.",
      "Plazos de respuesta: [[PLAZOS_SEGUN_LEY_VIGENTE]]. Área responsable: [[DEPARTAMENTO_DE_DATOS_PERSONALES]].",
      "Puedes revocar tu consentimiento por el mismo medio; esto puede implicar que ya no puedas usar tu cuenta.",
    ],
  },
  {
    id: "limitar",
    title: "6. Limitar el uso o la divulgación",
    paragraphs: ["Puedes limitar el uso o la divulgación de tus datos por estos medios: [[MEDIOS_LIMITACION]]."],
  },
  {
    id: "cookies",
    title: "7. Cookies y tecnologías similares",
    paragraphs: ["Usamos almacenamiento local del navegador para mantener tu sesión iniciada; no usamos cookies de publicidad. [[CONFIRMAR]]"],
  },
  {
    id: "conservacion",
    title: "8. Conservación",
    paragraphs: ["Conservamos tus datos [[PLAZO_CONSERVACION]]."],
  },
  {
    id: "cambios",
    title: "9. Cambios al aviso",
    paragraphs: [
      "Si cambiamos este aviso te avisaremos dentro de condomina y te pediremos aceptarlo de nuevo antes de continuar. La versión vigente siempre está en [[URL_PUBLICA]]/aviso-de-privacidad.",
    ],
  },
  {
    id: "autoridad",
    title: "10. Autoridad",
    paragraphs: ["Si consideras que tu derecho a la protección de datos fue vulnerado, puedes acudir a [[AUTORIDAD_COMPETENTE_VIGENTE]]."],
  },
];

/** ¿La versión es un borrador? (muestra el aviso "Borrador" y permite placeholders). */
export function isDraftVersion(v: string = PRIVACY_VERSION): boolean {
  return /borrador/i.test(v);
}

/** Todo el texto del aviso (para la prueba de placeholders). */
export function privacyText(sections: PrivacySection[] = PRIVACY_SECTIONS): string {
  return sections.map((s) => [s.title, ...s.paragraphs, ...(s.bullets ?? []), ...(s.after ?? [])].join("\n")).join("\n");
}

/** Parte un texto en tramos normales y placeholders `[[…]]` (la pantalla resalta estos últimos). */
export function splitPlaceholders(text: string): { text: string; placeholder: boolean }[] {
  const out: { text: string; placeholder: boolean }[] = [];
  const re = /\[\[[A-Z0-9_]+\]\]/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), placeholder: false });
    out.push({ text: m[0], placeholder: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), placeholder: false });
  return out;
}

/**
 * S12-06 (S12-REV-08): texto ÚNICO de la casilla de aceptación (PrivacyGate y definir contraseña por invitación):
 * consentimiento expreso para los datos financieros (Diseño §3.5).
 */
export const PRIVACY_CONSENT_LABEL = "He leído y acepto el Aviso de privacidad, incluido el tratamiento de mis datos financieros para cobranza y pagos.";

/** ¿Este usuario debe aceptar el aviso? SUPERADMIN (operador de la plataforma) queda exento. */
export function needsPrivacyAcceptance(me: { roles?: string[]; orgs?: { role?: string }[]; privacy?: { acceptedVersion?: string | null; currentVersion?: string | null; required?: boolean } | null } | null | undefined): boolean {
  if (!me) return false;
  const roles = [...(me.roles ?? []), ...(me.orgs ?? []).map((o) => o.role ?? "")];
  if (roles.includes("SUPERADMIN")) return false;
  // S12-06 (S12-REV-02): manda el servidor (versión vigente y `required`); la constante local solo es respaldo.
  if (typeof me.privacy?.required === "boolean") return me.privacy.required;
  return me.privacy?.acceptedVersion !== currentPrivacyVersion(me);
}

/** Versión vigente del aviso: la que publica el servidor en /auth/me; si no viene, la del texto empaquetado. */
export function currentPrivacyVersion(me: { privacy?: { currentVersion?: string | null } | null } | null | undefined): string {
  return me?.privacy?.currentVersion || PRIVACY_VERSION;
}
