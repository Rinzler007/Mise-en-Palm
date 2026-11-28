export type CropShape = "original" | "square" | "landscape" | "portrait";
export function cropGeometry(
  width: number,
  height: number,
  rotation: number,
  shape: CropShape,
  zoom: number,
  horizontal: number,
  vertical: number,
) {
  const sideways = ((rotation % 360) + 360) % 180 !== 0;
  const rotatedWidth = sideways ? height : width;
  const rotatedHeight = sideways ? width : height;
  const aspect =
    shape === "square"
      ? 1
      : shape === "landscape"
        ? 4 / 3
        : shape === "portrait"
          ? 3 / 4
          : rotatedWidth / rotatedHeight;
  const cropWidth =
    Math.min(rotatedWidth, rotatedHeight * aspect) / Math.max(1, zoom);
  const cropHeight = cropWidth / aspect;
  return {
    rotatedWidth,
    rotatedHeight,
    width: cropWidth,
    height: cropHeight,
    x:
      ((rotatedWidth - cropWidth) * Math.min(100, Math.max(0, horizontal))) /
      100,
    y:
      ((rotatedHeight - cropHeight) * Math.min(100, Math.max(0, vertical))) /
      100,
  };
}
