import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getPropertyCaptions } from "@/lib/imoveis/registration-ad.functions";
import type { PropertyCarteira } from "@/types/property";
import { CopyCaptionButton } from "./PropertyAdReview";
import { PROVIDER_LABEL } from "./PublishTargetSelector";

/**
 * "Copiar legenda" da ficha: o texto completo, com emojis e linhas em branco,
 * igual ao que cada site mostra. Com as duas marcas no ar, há um botão por marca.
 */
export function PropertyCaptionButtons({
  propertyId,
  description,
  brands,
  fallbackBrand,
}: {
  propertyId: string;
  description: string;
  brands: PropertyCarteira[];
  fallbackBrand: PropertyCarteira;
}) {
  const load = useServerFn(getPropertyCaptions);
  const captions = useQuery({
    queryKey: ["legenda-imovel", propertyId, description],
    queryFn: () => load({ data: { propertyId } }),
    staleTime: 60_000,
  });
  const live = (["cordial", "morar"] as const).filter((brand) => brands.includes(brand));
  const shown = live.length ? live : [fallbackBrand];
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      {shown.map((brand) => (
        <CopyCaptionButton
          key={brand}
          text={captions.data?.[brand] ?? ""}
          label={shown.length > 1 ? `Copiar legenda ${PROVIDER_LABEL[brand]}` : "Copiar legenda"}
        />
      ))}
      {captions.isError ? (
        <span className="text-xs text-foreground/55">Não foi possível preparar a legenda.</span>
      ) : null}
    </div>
  );
}
