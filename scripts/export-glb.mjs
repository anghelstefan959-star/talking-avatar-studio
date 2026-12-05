import { writeFile } from 'node:fs/promises';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

// GLTFExporter uses FileReader for its final binary concatenation.
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then(result => {
      this.result = result;
      this.onloadend();
    });
  }
};

export async function exportGlb(model, url) {
  const binary = await new GLTFExporter().parseAsync(model, { binary: true });
  await writeFile(url, Buffer.from(binary));
}
