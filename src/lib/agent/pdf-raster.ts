import * as pdfjs from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";

let workerReady = false;

function ensurePdfWorker() {
  if (workerReady) return;
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker;
  workerReady = true;
}

/** Render page 1 of a PDF to PNG base64 for the vision model (Cursor accepts raster images only). */
export async function rasterizePdfFirstPage(file: File): Promise<string> {
  ensurePdfWorker();
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const page = await pdf.getPage(1);
  const scale = Math.min(2, 1600 / page.getViewport({ scale: 1 }).width);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  await page.render({ canvasContext: context, viewport }).promise;
  const dataUrl = canvas.toDataURL("image/png");
  const data = dataUrl.slice(dataUrl.indexOf(",") + 1);
  if (!data) throw new Error("empty");
  return data;
}