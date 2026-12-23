// app/(public)/restablecer.tsx — S12-02: restablecer la contraseña con el enlace del correo (/restablecer#t=…).
import { TokenPasswordScreen } from "@/components/auth/TokenPasswordScreen";

export default function Restablecer() {
  return <TokenPasswordScreen mode="reset" />;
}
