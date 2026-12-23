// app/(public)/definir-contrasena.tsx — S12-03: definir la contraseña desde la invitación (/definir-contrasena#t=…).
import { TokenPasswordScreen } from "@/components/auth/TokenPasswordScreen";

export default function DefinirContrasena() {
  return <TokenPasswordScreen mode="invite" />;
}
