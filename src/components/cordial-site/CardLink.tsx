import { useContext } from "react";
import { CardLinkContext } from "@/lib/cordial-site/card-link-context";
import { useSiteBrand } from "@/lib/cordial-site/context";
import { externalSitePath } from "@/lib/cordial-site/routing";
import type { SiteLink } from "./SiteShell";

/** Cards mounted on a saved list can use real public links outside the router. */
export function CardLink(props: Parameters<typeof SiteLink>[0]) {
  const Link = useContext(CardLinkContext);
  const brand = useSiteBrand();
  if (Link) return <Link {...props} />;
  const { to, audienceProperty, audienceMenu: _menu, originScrollTop: _scroll, ...rest } = props;
  const action = audienceProperty && {
    kind: "property_click",
    propertyId: audienceProperty.id,
    placement: audienceProperty.placement,
  };
  return (
    <a
      {...rest}
      href={externalSitePath(to, brand)}
      data-site-audience-link={action ? JSON.stringify(action) : undefined}
    />
  );
}
