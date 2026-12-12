import { createContext } from "react";
import type { SiteLink } from "@/components/cordial-site/SiteShell";
export const CardLinkContext = createContext<typeof SiteLink | null>(null);
