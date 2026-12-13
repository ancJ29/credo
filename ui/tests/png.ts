/** A PNG's header alone, of the side asked: all that the save reads of a picture. */
export const pngOfSide = (side: number) => {
  const bytes = new Uint8Array(33);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
  new DataView(bytes.buffer).setUint32(16, side);
  new DataView(bytes.buffer).setUint32(20, side);
  return `data:image/png;base64,${btoa(String.fromCharCode(...bytes))}`;
};
