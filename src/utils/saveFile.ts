/**
 * Guardar un archivo (tus datos, una tabla, el respaldo de una foto) igual en Android y en iPhone.
 *
 * - Android y computadora: se descarga como siempre.
 * - iPhone: se abre el menú de compartir del sistema ("Guardar en Archivos", "Guardar imagen", mandarlo…).
 *   En la app instalada una descarga común abre el archivo a pantalla completa sin forma de volver, y en
 *   Safari queda escondida en las descargas.
 */
import { isIOS } from './platform';

/**
 * 'saved': se descargó o se compartió. 'cancelled': la persona cerró el menú.
 * 'needs_tap': el iPhone pide que se toque de nuevo (pasó tiempo desde el toque, por ejemplo esperando a la
 * red): mostrá un botón que vuelva a llamar a saveFile.
 */
export type SaveFileResult = 'saved' | 'cancelled' | 'needs_tap';

interface ShareNav {
  share?: (data: { files?: File[]; title?: string }) => Promise<void>;
  canShare?: (data: { files?: File[] }) => boolean;
}

function download(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // si se libera enseguida, Safari corta la descarga
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function saveFile(
  blob: Blob,
  fileName: string,
  /**
   * downloadIfNeedsTap: si el iPhone pide otro toque, se descarga igual en vez de devolver 'needs_tap'.
   * share: abrir el menú de compartir también en Android (si el navegador no lo tiene, se descarga).
   */
  opts: { ios?: boolean; share?: boolean; downloadIfNeedsTap?: boolean } = {}
): Promise<SaveFileResult> {
  const viaMenu = opts.share || (opts.ios ?? isIOS());
  const nav = (typeof navigator !== 'undefined' ? navigator : {}) as ShareNav;
  if (viaMenu && typeof nav.share === 'function' && typeof File === 'function') {
    const file = new File([blob], fileName, { type: blob.type || 'application/octet-stream' });
    if (typeof nav.canShare !== 'function' || nav.canShare({ files: [file] })) {
      try {
        await nav.share({ files: [file], title: fileName });
        return 'saved';
      } catch (err) {
        const name = (err as { name?: string } | null)?.name;
        if (name === 'AbortError') return 'cancelled';
        if (name === 'NotAllowedError' && !opts.downloadIfNeedsTap) return 'needs_tap';
        // otro problema del menú: se descarga como en cualquier navegador
      }
    }
  }
  download(blob, fileName);
  return 'saved';
}
