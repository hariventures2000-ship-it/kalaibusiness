import Image, { getImageProps } from "next/image";
import type { Picture } from "@/lib/mnm/content";

type Props = { picture: Picture; className?: string; sizes?: string; priority?: boolean; decorative?: boolean };

export function Photo({ picture, className, sizes = "100vw", priority, decorative }: Props) {
  const alt = decorative ? "" : picture.alt;
  const style = picture.position ? { objectPosition: picture.position } : undefined;

  if (picture.mobileSrc && picture.mobileWidth && picture.mobileHeight) {
    const common = {
      alt,
      sizes,
      quality: 90 as const,
      loading: (priority ? "eager" : "lazy") as "eager" | "lazy",
      className,
      style,
    };
    const {
      props: { srcSet: desktop },
    } = getImageProps({ ...common, src: picture.src, width: picture.width, height: picture.height });
    const {
      props: { srcSet: mobile, ...rest },
    } = getImageProps({
      ...common,
      src: picture.mobileSrc,
      width: picture.mobileWidth,
      height: picture.mobileHeight,
    });

    return (
      <picture>
        <source media="(max-width: 860px)" srcSet={mobile} />
        <source media="(min-width: 861px)" srcSet={desktop} />
        <img {...rest} alt={alt} />
      </picture>
    );
  }

  return (
    <Image
      src={picture.src}
      alt={alt}
      width={picture.width}
      height={picture.height}
      sizes={sizes}
      quality={90}
      loading={priority ? "eager" : "lazy"}
      className={className}
      style={style}
    />
  );
}
