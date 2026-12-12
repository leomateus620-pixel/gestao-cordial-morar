import { getSiteBrand, type SiteBrand } from "./brand";
import { propertySlug, type SlugInput } from "./property-slug";
export const SITE_BASE = "/site";
export const sitePath = (path = "", brand: SiteBrand = "cordial") =>
  `${getSiteBrand(brand).basePath}${path}`;
export const propertyPath = (p: SlugInput, brand: SiteBrand = "cordial") =>
  sitePath(`/imovel/${propertySlug(p)}`, brand);
