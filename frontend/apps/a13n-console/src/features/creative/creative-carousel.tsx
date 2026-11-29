import { useTranslation } from "react-i18next";
import { Carousel } from "./bencho/Carousel";
import styles from "./creative-carousel.module.css";
import clownDachshund from "./preset-covers/dachshund-v2.jpg";
import fishing from "./preset-covers/fishing-v2.jpg";
import holiday from "./preset-covers/holiday-v2.jpg";

export function CreativeCarousel({
  onChoose,
}: {
  onChoose?: (message: string) => void;
}) {
  const { t } = useTranslation();
  const presets = [
    {
      title: t("Product detail page"),
      message: t(
        "Draft copy for a product detail page. Ask for the product, its key features, and who will buy it. Then write a headline, three benefit-led sections, and a clear call to action.",
      ),
      cover: clownDachshund,
    },
    {
      title: t("Lifestyle product shot"),
      message: t(
        "Develop three lifestyle product photo concepts. Ask for the product, typical use case, and brand style, then propose a setting, props, and framing for each.",
      ),
      cover: fishing,
    },
    {
      title: t("15-second ad script"),
      message: t(
        "Draft a 15-second product ad script. Ask for the product, audience, and channel, then give me a hook, time-coded beats, and a call to action.",
      ),
      cover: holiday,
    },
  ];
  return (
    <Carousel
      slides={presets.map(({ title, message, cover }) => ({
        src: cover,
        title,
        label: onChoose
          ? t("Use creative preset {{name}}", { name: title })
          : title,
        onChoose: onChoose ? () => onChoose(message) : undefined,
      }))}
      label={t("Creative presets")}
      previousLabel={t("Previous creative preset")}
      nextLabel={t("Next creative preset")}
      className={styles.presetCarousel}
      stageClassName={styles.presetStage}
      artworkClassName={styles.presetArtwork}
      float={25}
      sink={35}
      settle={45}
      orbit={138}
      depth={120}
      corner={20}
    />
  );
}
