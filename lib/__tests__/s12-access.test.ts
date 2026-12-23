/** S12-02/03/04: invitación (estado y filtro), enlace con token en el fragmento y aviso de privacidad. */
import {
  PRIVACY_SECTIONS, PRIVACY_VERSION, currentPrivacyVersion, isDraftVersion, needsPrivacyAcceptance, privacyText, splitPlaceholders,
} from "../../content/avisoPrivacidad";
import { forgetToken, passwordServerMessage, readTokenFromHash, setLoginNotice, setPrefillEmail, takeLoginNotice, takePrefillEmail } from "../authFlow";
import { PASSWORD_TOO_LONG } from "../passwordPolicy";
import { canResendInvite, displayStatus, filterPeople, isPendingInvite, toPeople, type PeopleFilter } from "../people";
import { accessStateLabel } from "../../theme/format";

const ORG = "000000000000000000000a01";
const admin = { id: "u-me", roles: ["ADMINISTRADOR"], orgs: [{ orgId: ORG, role: "ADMINISTRADOR" }] };
const dto = (id: string, role: string, accessState: string | null, status = "ACTIVE") =>
  ({ id, fullName: id, email: `${id}@example.test`, orgs: [{ orgId: ORG, role, status }], accessState,
    invitedAt: "2026-12-20T18:00:00Z", inviteExpiresAt: "2026-12-23T18:00:00Z" });

describe("S12-03: estado de acceso", () => {
  const people = toPeople([
    dto("a", "OPERATIVO", "ACTIVE"), dto("b", "OPERATIVO", "INVITED"), dto("c", "OPERATIVO", "INVITE_EXPIRED"),
    dto("d", "OPERATIVO", "INVITED", "SUSPENDED"), dto("e", "OPERATIVO", null), dto("f", "OPERATIVO", "RARO"),
  ], ORG, new Map());
  const by = (id: string) => people.find((p) => p.id === id)!;

  it("etiquetas en español, nunca el enum", () => {
    expect(displayStatus(by("a")).label).toBe("Activo");
    expect(displayStatus(by("b"))).toMatchObject({ kind: "invited", label: "Invitación pendiente", date: "2026-12-20T18:00:00Z" });
    expect(displayStatus(by("c"))).toMatchObject({ kind: "expired", label: "Invitación vencida", date: "2026-12-23T18:00:00Z" });
    expect(displayStatus(by("d")).label).toBe("Suspendido"); // suspendido manda
    expect(displayStatus(by("e")).label).toBe("Activo");     // auth-api no respondió: estado de siempre
    expect(by("f").access).toBeNull();
    expect(accessStateLabel("INVITED")).toBe("Invitación pendiente");
    expect(accessStateLabel("ACTIVE")).toBeNull();
  });

  it("filtro 'Invitación pendiente' incluye las vencidas y no las suspendidas", () => {
    const f: PeopleFilter = { tab: "staff", search: "", role: "", board: "", status: "invited" };
    expect(filterPeople(people, f).map((p) => p.id)).toEqual(["b", "c"]);
    expect(filterPeople(people, { ...f, status: "active" }).map((p) => p.id)).toEqual(["a", "b", "c", "e", "f"]);
  });

  it("reenviar solo a pendientes, activos y sobre quien puedo actuar", () => {
    expect(isPendingInvite(by("b"))).toBe(true);
    expect(canResendInvite(admin, ORG, by("b"))).toBe(true);
    expect(canResendInvite(admin, ORG, by("c"))).toBe(true);
    expect(canResendInvite(admin, ORG, by("a"))).toBe(false);
    expect(canResendInvite(admin, ORG, by("d"))).toBe(false);
    const sup = { id: "s", roles: ["SUPERVISOR"], orgs: [{ orgId: ORG, role: "SUPERVISOR" }] };
    const adminInvited = toPeople([dto("x", "ADMINISTRADOR", "INVITED")], ORG, new Map())[0];
    expect(canResendInvite(sup, ORG, adminInvited)).toBe(false);
  });
});

describe("S12-02: token en el fragmento", () => {
  const orig = (global as any).window;
  afterEach(() => { (global as any).window = orig; });
  it("lee #t= y lo quita de la barra", () => {
    const replaceState = jest.fn();
    (global as any).window = { location: { hash: "#t=" + "a".repeat(43), pathname: "/restablecer" }, history: { replaceState, state: null } };
    expect(readTokenFromHash()).toBe("a".repeat(43));
    expect(replaceState).toHaveBeenCalledWith(null, "", "/restablecer");
    // segundo montaje (la barra ya no lo tiene): se conserva en memoria hasta forgetToken()
    (global as any).window.location.hash = "";
    expect(readTokenFromHash()).toBe("a".repeat(43));
    forgetToken();
    expect(readTokenFromHash()).toBeNull();
  });
  it("sin token o con basura → null", () => {
    (global as any).window = { location: { hash: "", pathname: "/restablecer" }, history: { replaceState: jest.fn() } };
    expect(readTokenFromHash()).toBeNull();
    (global as any).window = { location: { hash: "#t=<script>", pathname: "/x" }, history: { replaceState: jest.fn() } };
    expect(readTokenFromHash()).toBeNull();
  });
  it("mensajes del servidor → textos conocidos, nunca el cuerpo crudo", () => {
    expect(passwordServerMessage('{"message":"La contraseña debe tener al menos 10 caracteres."}')).toBe("La contraseña debe tener al menos 10 caracteres.");
    expect(passwordServerMessage(`{"message":"${PASSWORD_TOO_LONG}"}`)).toBe(PASSWORD_TOO_LONG);
    expect(passwordServerMessage("java.lang.Detalle interno")).toBe("Esa contraseña no cumple la política. Elige otra.");
  });
  it("correo precargado y aviso de éxito se consumen una vez y validan formato", () => {
    setPrefillEmail(" Ana@Example.test ");
    expect(takePrefillEmail()).toBe("ana@example.test");
    expect(takePrefillEmail()).toBeNull();
    setPrefillEmail("no-es-correo");
    expect(takePrefillEmail()).toBeNull();
    setLoginNotice({ email: "a@b.mx" });
    expect(takeLoginNotice()).toEqual({ email: "a@b.mx" });
    expect(takeLoginNotice()).toBeNull();
  });
});

describe("S12-04: aviso de privacidad", () => {
  it("10 apartados y placeholders resaltables", () => {
    expect(PRIVACY_SECTIONS).toHaveLength(10);
    expect(splitPlaceholders("Hola [[RAZON_SOCIAL]], bien")).toEqual([
      { text: "Hola ", placeholder: false }, { text: "[[RAZON_SOCIAL]]", placeholder: true }, { text: ", bien", placeholder: false },
    ]);
  });
  it("una versión publicada (sin 'borrador') no puede tener placeholders [[…]]", () => {
    if (!isDraftVersion(PRIVACY_VERSION)) expect(privacyText()).not.toContain("[[");
    else expect(privacyText()).toContain("[["); // el borrador actual sí los tiene (marcados en pantalla)
    expect(isDraftVersion("2027-02")).toBe(false);
  });
  it("aceptación requerida salvo SUPERADMIN o versión vigente aceptada", () => {
    expect(needsPrivacyAcceptance({ roles: ["CONDOMINO"], privacy: null })).toBe(true);
    expect(needsPrivacyAcceptance({ roles: ["ADMINISTRADOR"], privacy: { acceptedVersion: "vieja" } })).toBe(true);
    expect(needsPrivacyAcceptance({ roles: ["ADMINISTRADOR"], privacy: { acceptedVersion: PRIVACY_VERSION } })).toBe(false);
    expect(needsPrivacyAcceptance({ orgs: [{ role: "SUPERADMIN" }] })).toBe(false);
    expect(needsPrivacyAcceptance(null)).toBe(false);
    // S12-06 (S12-REV-02): manda el servidor (required / currentVersion)
    expect(needsPrivacyAcceptance({ roles: ["ADMINISTRADOR"], privacy: { acceptedVersion: PRIVACY_VERSION, required: true } })).toBe(true);
    expect(needsPrivacyAcceptance({ roles: ["ADMINISTRADOR"], privacy: { acceptedVersion: "x", required: false } })).toBe(false);
    expect(needsPrivacyAcceptance({ roles: ["CONDOMINO"], privacy: { acceptedVersion: PRIVACY_VERSION, currentVersion: "2027-02-nueva" } })).toBe(true);
    expect(needsPrivacyAcceptance({ orgs: [{ role: "SUPERADMIN" }], privacy: { acceptedVersion: null, required: true } })).toBe(false);
    expect(currentPrivacyVersion({ privacy: { currentVersion: "2027-02-nueva" } })).toBe("2027-02-nueva");
    expect(currentPrivacyVersion(null)).toBe(PRIVACY_VERSION);
  });
});
