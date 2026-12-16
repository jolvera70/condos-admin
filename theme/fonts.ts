/**
 * S3-02: Inter empaquetada (4 pesos) con @expo-google-fonts/inter 0.4.3 + expo-font. Se importa por subruta de
 * cada peso para no empaquetar los 18 (decisión de Arquitectura). Los .ttf quedan dentro del export y se
 * sirven desde el mismo origen: 0 peticiones a fonts.googleapis.com / fonts.gstatic.com.
 * Licencia OFL-1.1: aviso en assets/fonts/OFL-Inter.txt.
 */
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_500Medium } from "@expo-google-fonts/inter/500Medium";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";

export const interFonts = { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold };

/** Tiempo máximo que el arranque espera a las fuentes antes de mostrar la UI con la pila del sistema. */
export const FONT_LOAD_TIMEOUT_MS = 3000;
