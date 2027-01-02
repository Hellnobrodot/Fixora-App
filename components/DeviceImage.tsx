import React from "react";
import { Image as NativeImage, type ImageProps } from "react-native";
import { currentAccount, offlineCopy, pinnedCover } from "../data/device";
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
  const account = currentAccount();
  const pinned = React.useMemo(
    () =>
      uri &&
      /\/storage\/v1\/object\/public\/(avatars|product-media)\//.test(uri) &&
      account
        ? pinnedCover(uri)
        : undefined,
    [uri, account],
  );
  const source =
    pinned && fallback?.original !== uri
      ? { uri: pinned }
      : backup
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
        if (pinned && uri && fallback?.original !== uri) {
          setFallback({ original: uri, uri });
          return;
        }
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
