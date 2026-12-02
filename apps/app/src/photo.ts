/** Fotos tiradas na app (Módulos 3 e 4). */
const MAX_SIDE = 1600;

/** Reduz a foto e tira os metadados (incl. GPS): o canvas só guarda os píxeis. */
export async function shrink(file: File, maxSide = MAX_SIDE): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/jpeg", 0.85));
}

/**
 * Lê um código de barras ou QR numa foto, no próprio telemóvel (sem enviar a foto).
 * Usa o leitor do browser quando existe (Chrome Android); senão, o leitor ZXing (WebAssembly),
 * servido pela própria app (não vai buscar nada a terceiros).
 */
export async function readCode(file: File): Promise<string | null> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const formats = ["ean_13", "ean_8", "upc_a", "upc_e", "qr_code", "data_matrix"];
    type Detector = { detect(src: ImageBitmap): Promise<{ rawValue: string }[]> };
    let detector: Detector;
    const Native = (globalThis as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
    if (Native) {
      detector = new Native({ formats });
    } else {
      const [{ BarcodeDetector, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([
        import("barcode-detector/ponyfill"),
        import("zxing-wasm/reader/zxing_reader.wasm?url"),
      ]);
      prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? wasmUrl : prefix + path) } });
      detector = new BarcodeDetector({ formats: formats as never });
    }
    const found = await detector.detect(bitmap);
    return found[0]?.rawValue ?? null;
  } finally {
    bitmap.close();
  }
}
