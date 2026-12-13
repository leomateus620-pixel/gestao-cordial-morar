import {
  MessagesSquare,
  Building2,
  CalendarCheck2,
  FileSignature,
  KeyRound,
  Archive,
  Hourglass,
  ArchiveRestore,
  type LucideIcon,
} from "lucide-react";
import type { PipelineStage } from "@/types/atendimento";

export const pipelineStageUi: Record<
  PipelineStage,
  {
    Icon: LucideIcon;
    ink: string;
    short: string;
    order: string;
    accent: string;
    badge: string;
    column: string;
    dot: string;
  }
> = {
  primeiro_contato: {
    Icon: MessagesSquare,
    ink: "#105d69",
    short: "Contato",
    order: "01",
    accent: "border-l-[#1e647d]",
    badge:
      "border-[#1e647d]/25 bg-[#e9f2f5] text-[#144759] dark:border-[#5fafc7]/35 dark:bg-[#5fafc7]/15 dark:text-[#b8e2ee]",
    column: "border-[var(--att-border)] bg-[var(--att-surface-subtle)]/80",
    dot: "bg-[#1e647d]",
  },
  apresentando_solucao: {
    Icon: Building2,
    ink: "#1a6295",
    short: "Solução",
    order: "02",
    accent: "border-l-[#2b7fa3]",
    badge:
      "border-[#2b7fa3]/25 bg-[#eaf4f8] text-[#164e66] dark:border-[#5fafc7]/35 dark:bg-[#5fafc7]/15 dark:text-[#b8e2ee]",
    column: "border-[var(--att-border)] bg-[var(--att-surface-subtle)]/80",
    dot: "bg-[#2b7fa3]",
  },
  visita: {
    Icon: CalendarCheck2,
    ink: "#6447a7",
    short: "Visita",
    order: "03",
    accent: "border-l-[#6d5cae]",
    badge:
      "border-[#6d5cae]/25 bg-[#f2effa] text-[#453680] dark:border-[#a799e2]/35 dark:bg-[#6d5cae]/20 dark:text-[#d5cefa]",
    column: "border-[var(--att-border)] bg-[var(--att-surface-subtle)]/80",
    dot: "bg-[#6d5cae]",
  },
  proposta: {
    Icon: FileSignature,
    ink: "#94550f",
    short: "Proposta",
    order: "04",
    accent: "border-l-[#c46c27]",
    badge:
      "border-[#c46c27]/30 bg-[#fbf1e8] text-[#7f3e0e] dark:border-[#e59b5c]/35 dark:bg-[#c46c27]/20 dark:text-[#f7caa3]",
    column: "border-[var(--att-border)] bg-[var(--att-surface-subtle)]/80",
    dot: "bg-[#c46c27]",
  },
  fechamento: {
    Icon: KeyRound,
    ink: "#196945",
    short: "Fechamento",
    order: "05",
    accent: "border-l-[#267d53]",
    badge:
      "border-[#267d53]/25 bg-[#eaf6ef] text-[#175538] dark:border-[#5cc490]/35 dark:bg-[#267d53]/20 dark:text-[#b5ebd0]",
    column: "border-[var(--att-border)] bg-[var(--att-surface-subtle)]/80",
    dot: "bg-[#267d53]",
  },
  perdido: {
    Icon: Archive,
    ink: "#49555d",
    short: "Perdido",
    order: "06",
    accent: "border-l-[#6c7580]",
    badge:
      "border-[#6c7580]/25 bg-[#efede9] text-[#3a424c] dark:border-white/20 dark:bg-white/10 dark:text-[#d0d7de]",
    column: "border-[var(--att-border)] bg-[var(--att-surface-subtle)]/85",
    dot: "bg-[#6c7580]",
  },
  em_espera: {
    Icon: Hourglass,
    ink: "#4f607f",
    short: "Espera",
    order: "⏸",
    accent: "border-l-[#9a6b1f]",
    badge:
      "border-[#9a6b1f]/25 bg-[#f9f3e3] text-[#6b480e] dark:border-[#d6a437]/35 dark:bg-[#9a6b1f]/20 dark:text-[#f2d68a]",
    column: "border-[var(--att-border)] bg-[var(--att-surface-subtle)]/85",
    dot: "bg-[#9a6b1f]",
  },
  arquivado: {
    Icon: ArchiveRestore,
    ink: "#525c62",
    short: "Arquivo",
    order: "—",
    accent: "border-l-[#7b818a]",
    badge:
      "border-[#7b818a]/25 bg-[#f0eeea] text-[#434a54] dark:border-white/20 dark:bg-white/10 dark:text-[#cbd2d9]",
    column: "border-[var(--att-border)] bg-[var(--att-surface-subtle)]/85",
    dot: "bg-[#7b818a]",
  },
};
