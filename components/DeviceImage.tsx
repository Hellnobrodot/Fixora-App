import React from "react";
import { Image as NativeImage, type ImageProps } from "react-native";
import { offlineCopy } from "../data/device";
import { identitySource, defaultsUrl } from "./identity";
export type Image = NativeImage;
const DeviceImage = React.forwardRef<NativeImage, ImageProps>((props, ref) => {
  const src = props.source;
  const uri =
    src && typeof src === "object" && !Array.isArray(src) ? src.uri : undefined;
  const [fallback, setFallback] = React.useState<{
    original: string;
    uri: string;
  }>();
  const backup = uri && fallback?.original === uri ? fallback.uri : undefined;
  React.useEffect(() => {
    if (fallback && fallback.original !== uri) setFallback(undefined);
  }, [uri, fallback]);
  const source = backup
    ? { uri: backup }
    : uri?.startsWith(defaultsUrl)
      ? identitySource(uri)
      : src;
  return (
    <NativeImage
      ref={ref}
      fadeDuration={0}
      {...props}
      source={source}
      onError={(event) => {
        const file = uri && !backup && offlineCopy(uri);
        if (file && uri) {
          setFallback({ original: uri, uri: file });
          return;
        }
        props.onError?.(event);
      }}
    />
  );
});
export const Image = Object.assign(DeviceImage, {
  prefetch: NativeImage.prefetch,
  getSize: NativeImage.getSize,
  resolveAssetSource: NativeImage.resolveAssetSource,
});
