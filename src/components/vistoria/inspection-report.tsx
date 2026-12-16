import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  defaultReport,
  MAX_REPORT_TOPICS,
  REPORT_TEXT_LIMIT,
  REPORT_TITLE_LIMIT,
  reportTopics,
  type ReportData,
  type ReportTopic,
} from "@/lib/vistoria/report";
import { Plus, Trash2 } from "lucide-react";

export function InspectionReport({
  value,
  onChange,
  readOnly,
}: {
  value?: ReportData;
  onChange: (data: ReportData) => void;
  readOnly: boolean;
}) {
  const topics = reportTopics(value);
  const update = (index: number, patch: Partial<ReportTopic>) =>
    onChange({ topics: topics.map((t, i) => (i === index ? { ...t, ...patch } : t)) });
  return (
    <section className="space-y-3 rounded-xl border p-3">
      <h3 className="text-sm font-semibold">Relatório do imóvel</h3>
      {!readOnly && (
        <p className="text-xs text-muted-foreground">
          Confira os textos sugeridos e ajuste cada tópico ao que observou no imóvel. Registre nas
          observações o que não foi possível testar.
        </p>
      )}
      {topics.map((topic, i) => (
        <div key={i} className="space-y-2 border-t pt-3">
          <div className="flex items-center gap-2">
            <Input
              className="h-11 min-w-0 font-semibold"
              aria-label={`Título do tópico ${i + 1}`}
              placeholder="Título do tópico"
              maxLength={REPORT_TITLE_LIMIT}
              value={topic.title}
              onChange={(e) => update(i, { title: e.target.value })}
            />
            {!readOnly && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-11 shrink-0"
                aria-label={`Remover tópico ${i + 1}`}
                onClick={() => {
                  if (
                    (topic.body || topic.observation || topic.title) &&
                    !window.confirm(
                      `Remover “${topic.title || "Tópico " + (i + 1)}” deste relatório?`,
                    )
                  )
                    return;
                  onChange({ topics: topics.filter((_, j) => j !== i) });
                }}
              >
                <Trash2 className="size-4" />
              </Button>
            )}
          </div>
          <Textarea
            aria-label={`Descrição do tópico ${i + 1}`}
            rows={3}
            className="max-h-80 [field-sizing:content]"
            placeholder="Descreva o estado de conservação"
            value={topic.body}
            maxLength={REPORT_TEXT_LIMIT}
            onChange={(e) => update(i, { body: e.target.value })}
          />
          {(!readOnly || topic.observation) && (
            <Textarea
              rows={1}
              aria-label={`Observações do tópico ${i + 1}`}
              className="min-h-11 max-h-72 [field-sizing:content]"
              placeholder="Observações (opcional)"
              maxLength={REPORT_TEXT_LIMIT}
              value={topic.observation}
              onChange={(e) => update(i, { observation: e.target.value })}
            />
          )}
          {(!topic.body.trim() || !topic.title.trim()) && (
            <p className="text-xs text-destructive">
              Preencha o título e a descrição ou remova o tópico.
            </p>
          )}
        </div>
      ))}
      {!readOnly && (
        <div className="flex flex-wrap gap-2">
          {!topics.length && (
            <Button type="button" variant="outline" onClick={() => onChange(defaultReport())}>
              Usar modelo com 6 tópicos
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={topics.length >= MAX_REPORT_TOPICS}
            onClick={() =>
              onChange({ topics: [...topics, { body: "", title: "", observation: "" }] })
            }
          >
            <Plus className="size-4" />
            Adicionar tópico
          </Button>
        </div>
      )}
    </section>
  );
}
