import {
  ImageSquareIcon,
  MegaphoneIcon,
  NotePencilIcon,
} from "@phosphor-icons/react";
import type { TFunction } from "i18next";

export function creativeTemplates(t: TFunction) {
  return [
    {
      title: t("Xiaohongshu product launch"),
      description: t(
        "Draft a title and a launch post around your product’s selling points.",
      ),
      message: t(
        "Write a launch post for Xiaohongshu. Ask me for the product name, main selling points, target audience, and preferred tone. Then draft three titles and one post.",
      ),
      cover: "coffee",
      Icon: NotePencilIcon,
    },
    {
      title: t("Ad copy variants"),
      description: t(
        "Explore three ad angles for the same product and audience.",
      ),
      message: t(
        "Help me write three short ad variants. Ask for the product, audience, placement, and required call to action. Then give each variant a headline and body copy.",
      ),
      cover: "sport",
      Icon: MegaphoneIcon,
    },
    {
      title: t("Product image brief"),
      description: t(
        "Define the composition, setting, and mood for a product image.",
      ),
      message: t(
        "Create a product image brief. Ask me about the product, where the image will be used, brand colors, and visual references. Then propose a composition, setting, lighting, and aspect ratio.",
      ),
      cover: "skincare",
      Icon: ImageSquareIcon,
    },
  ] as const;
}
