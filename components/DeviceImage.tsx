import React from "react";
import { Image as NativeImage, type ImageProps } from "react-native";
import { localMedia } from "../data/device";
import { identitySource, defaultsUrl } from "./identity";
export type Image = NativeImage;
const DeviceImage = React.forwardRef<NativeImage, ImageProps>((props, ref) => {
  const src = props.source;
  const uri =
    src && typeof src === "object" && !Array.isArray(src) ? src.uri : undefined;
  const [source, set] = React.useState(() => ({
    uri,
    local: uri ? localMedia(uri) : uri,
  }));
  const next = uri === source.uri ? source.local : uri ? localMedia(uri) : uri;
  React.useEffect(() => {
    if (uri !== source.uri) set({ uri, local: next });
  }, [uri, next, source.uri]);
  return (
    <NativeImage
      ref={ref}
      fadeDuration={0}
      {...props}
      source={
        uri?.startsWith(defaultsUrl)
          ? identitySource(uri)
          : uri && next !== uri
            ? { ...(src as object), uri: next }
            : src
      }
    />
  );
});
export const Image = Object.assign(DeviceImage, {
  prefetch: NativeImage.prefetch,
  getSize: NativeImage.getSize,
  resolveAssetSource: NativeImage.resolveAssetSource,
});
