/**
 * ¿El servidor puede usar el almacenamiento de fotos (Firebase Storage)?
 *
 * Antes se preguntaba con bucket.exists(), que necesita el permiso sobre el depósito entero
 * (storage.buckets.get). La cuenta de Cloud Run puede guardar y leer archivos sin tener ese permiso, y entonces el
 * panel decía «El almacenamiento de imágenes todavía no está habilitado» aunque el depósito existiera. Ahora se
 * prueba listar un archivo (storage.objects.list), que es lo que de verdad hace falta, y si falla se anota el
 * error real en los registros.
 */
export interface StorageBucketLike {
  name?: string;
  getFiles(query: { maxResults: number; autoPaginate: boolean; prefix?: string }): Promise<unknown>;
}

export async function checkStorageAccess(bucket: StorageBucketLike, context: string): Promise<boolean> {
  try {
    await bucket.getFiles({ maxResults: 1, autoPaginate: false, prefix: 'genetics/' });
    return true;
  } catch (err: any) {
    console.warn(
      `[storage] ${context}: no se pudo usar el depósito ${bucket?.name ?? '(sin nombre)'}:`,
      err?.code ?? '',
      err?.message ?? err
    );
    return false;
  }
}
