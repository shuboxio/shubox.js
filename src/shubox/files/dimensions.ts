export interface Dimensions {
  width?: number;
  height?: number;
}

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

  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = url;
    });

    return image.naturalWidth ? { width: image.naturalWidth, height: image.naturalHeight } : {};
  } catch {
    return {};
  } finally {
    URL.revokeObjectURL(url);
  }
}
