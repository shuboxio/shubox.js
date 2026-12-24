export interface Dimensions {
  width?: number;
  height?: number;
}

/** An upload must not wait on an image forever. */
const GIVE_UP_AFTER = 10000;

/**
 * The pixel size of an image file, or `{}` for anything that isn't a decodable
 * image. Uses an `<img>`, which handles SVG and photo orientation.
 */
export async function readDimensions(file: File): Promise<Dimensions> {
  if (!file.type.startsWith('image/')) return {};

  const image = new Image();
  // An environment without image decoding (jsdom) never fires load or error,
  // and an upload must not wait on it forever.
  if (typeof image.decode !== 'function') return {};

  const url = URL.createObjectURL(file);
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = url;
      // happy-dom has decode() but fires neither event. In a browser decode()
      // settles with the load, and its failures are left to `onerror`.
      image.decode().then(resolve, () => {});
      timer = setTimeout(resolve, GIVE_UP_AFTER);
    });

    return image.naturalWidth ? { width: image.naturalWidth, height: image.naturalHeight } : {};
  } catch {
    return {};
  } finally {
    clearTimeout(timer);
    URL.revokeObjectURL(url);
  }
}
