/**
 * En qué celular y de qué forma está abierta Cultiveta. Casi todo anda igual en Android y en iPhone; esto es
 * para las pocas cosas que el iPhone hace distinto (avisos, inicio de sesión con Google, descargas, zoom).
 */

type NavLike = Pick<Navigator, 'userAgent' | 'maxTouchPoints'>;

/** iPhone, iPad o iPod (el iPad nuevo se presenta como Mac, pero con pantalla táctil). */
export function isIOS(nav: NavLike | undefined = typeof navigator !== 'undefined' ? navigator : undefined): boolean {
  if (!nav) return false;
  return /iPhone|iPad|iPod/i.test(nav.userAgent) || (/Macintosh/i.test(nav.userAgent) && nav.maxTouchPoints > 1);
}

/** Abierta como app instalada (desde el ícono), no en una pestaña del navegador. */
export function isStandalone(): boolean {
  try {
    return (
      (typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches) ||
      (typeof navigator !== 'undefined' && (navigator as Navigator & { standalone?: boolean }).standalone === true)
    );
  } catch {
    return false;
  }
}

/**
 * La app instalada en el iPhone (desde "Agregar a inicio"). Ahí iOS no deja volver de una ventana emergente:
 * el inicio de sesión con Google y otras cosas tienen que ir por otro camino.
 */
export function isIOSInstalledApp(): boolean {
  return isIOS() && isStandalone();
}
