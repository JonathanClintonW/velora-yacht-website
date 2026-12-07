/// <reference lib="webworker" />
/**
 * Background generation of procedural textures so that multi-megapixel
 * buffers never block rendering or input on the main thread.
 */
import { generateTexture, type TextureRequest } from './textures';

interface RequestMessage {
  id: number;
  req: TextureRequest;
}

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.onmessage = (event: MessageEvent<RequestMessage>) => {
  const { id, req } = event.data;
  try {
    const pixels = generateTexture(req);
    scope.postMessage({ id, pixels }, [pixels.buffer]);
  } catch (error) {
    scope.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
