import { useRef, type RefObject } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type Platform = "meta" | "google";
const names = { meta: "Meta Ads", google: "Google Ads" };

export function CreateAdAction({
  anchor,
  meta,
  google,
  onOpen,
}: {
  anchor: RefObject<HTMLButtonElement | null>;
  meta: boolean;
  google: boolean;
  onOpen: (platform: Platform) => void;
}) {
  const next = useRef<Platform | null>(null);
  if (!meta && !google) return null;
  if (!meta || !google)
    return (
      <Button ref={anchor} className="h-11" onClick={() => onOpen(meta ? "meta" : "google")}>
        <Plus className="size-4" />
        {meta ? "Criar campanha na Meta" : "Criar campanha no Google Ads"}
      </Button>
    );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button ref={anchor} className="h-11">
          <Plus className="size-4" /> Criar campanha <ChevronDown className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="op-surface min-w-56"
        onCloseAutoFocus={(event) => {
          // Hand focus to the editor only after Radix has closed the menu.
          const platform = next.current;
          next.current = null;
          if (!platform) return;
          event.preventDefault();
          onOpen(platform);
        }}
      >
        <DropdownMenuLabel>Plataforma do anúncio</DropdownMenuLabel>
        {(["meta", "google"] as const).map((platform) => (
          <DropdownMenuItem
            key={platform}
            className="min-h-11"
            onSelect={() => {
              next.current = platform;
            }}
          >
            <img
              src={platform === "meta" ? "/brand/meta.svg" : "/brand/google-ads.svg"}
              alt=""
              width={20}
              height={20}
            />
            {names[platform]}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
