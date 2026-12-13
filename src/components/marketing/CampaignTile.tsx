import { useState, type ReactNode, type Ref } from "react";
import {
  ArrowUpRight,
  BadgeCheck,
  ClipboardList,
  Megaphone,
  MessageCircle,
  MousePointerClick,
  Search,
  UsersRound,
} from "lucide-react";
import type { MarketingPlatform } from "@/types/marketing";
import { Sparkline } from "./ResultAnalysis";
import { provider } from "./results-model";
import "./campaigns.css";
type Figure = { label: string; value: string };
export function CampaignTile({
  name,
  agency,
  platform,
  objective,
  kind,
  status,
  photo,
  figures,
  series,
  coverage,
  actions,
  extra,
  onOpen,
  buttonRef,
}: {
  name: string;
  agency: string;
  platform?: MarketingPlatform | null;
  objective: string;
  kind: "traffic" | "search" | "message" | "form" | "awareness" | "other";
  status: string;
  photo?: string | null;
  figures: Figure[];
  series: Array<number | null>;
  coverage: string;
  actions?: ReactNode;
  extra?: ReactNode;
  onOpen: (trigger: HTMLButtonElement) => void;
  buttonRef?: Ref<HTMLButtonElement>;
}) {
  const [broken, fail] = useState<string>();
  const Icon = {
    traffic: MousePointerClick,
    search: Search,
    message: MessageCircle,
    form: ClipboardList,
    awareness: UsersRound,
    other: Megaphone,
  }[kind];
  return (
    <article className="campaign-tile" data-goal={kind}>
      <header>
        <span className="campaign-provider">
          {platform ? (
            <img
              width={19}
              height={19}
              alt=""
              src={platform === "google" ? "/brand/google-ads.svg" : "/brand/meta.svg"}
            />
          ) : (
            <Megaphone size={16} />
          )}
          {provider[platform ?? "manual"]}
        </span>
        <span className="campaign-state" data-state={status}>
          {status === "Ativa" && <BadgeCheck size={15} />} {status}
        </span>
        {actions}
      </header>
      <div className="campaign-identity">
        <div className="campaign-art">
          {photo && photo !== broken ? (
            <img
              loading="lazy"
              width={84}
              height={84}
              decoding="async"
              referrerPolicy="no-referrer"
              src={photo}
              onError={() => fail(photo)}
              onLoad={(e) => e.currentTarget.classList.add("is-ready")}
              alt="Criativo da campanha"
            />
          ) : (
            <Icon size={34} strokeWidth={1.55} aria-hidden="true" />
          )}
        </div>
        <div>
          <p className="campaign-purpose">
            <span className="capitalize">{agency}</span> · {objective}
          </p>
          <h3>
            <button
              type="button"
              title={name}
              ref={buttonRef}
              onClick={(e) => onOpen(e.currentTarget)}
              aria-label={"Abrir campanha " + name}
            >
              {name}
            </button>
          </h3>
        </div>
      </div>
      {figures.length > 0 && (
        <dl className="campaign-figures">
          {figures.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {extra}
      <footer>
        <span>{coverage}</span>
        <Sparkline values={series} />
        <ArrowUpRight size={17} aria-hidden="true" />
      </footer>
    </article>
  );
}
