import { useState } from "react";
import { NotificationCard } from "../../src/components/notifications/NotificationCard";
import type { NotificationRecord } from "../../src/lib/notifications/notification-system";
import { Bell } from "lucide-react";
export function NotificationBell() {
  const [notice, setNotice] = useState<NotificationRecord>();
  return (
    <>
      <button
        className="glass-panel grid size-9 shrink-0 place-items-center rounded-full text-primary"
        aria-label="Notificações"
        onClick={async () => {
          if (new URLSearchParams(location.search).get("scenario") !== "contact") return;
          const response = await fetch("/qa/contact", {
            method: "POST",
            body: JSON.stringify({ action: "notification" }),
          });
          setNotice(await response.json());
        }}
      >
        <Bell className="size-5" />
      </button>
      {notice && (
        <div className="fixed right-3 top-20 z-50 w-[min(350px,88vw)] bg-white p-3">
          <NotificationCard
            notification={notice}
            now={new Date()}
            onMarkRead={() => {}}
            onNavigate={() => setNotice(undefined)}
          />
        </div>
      )}
    </>
  );
}
export const ChoiceChips = () => null;
export const Composer = () => null;
export const RichToolResult = () => null;
export const StepTimeline = () => null;
export const NotificationTransientRegion = () => null;
export const NotificationCenter = () => null;
export const SiteSyncPanel = () => null;
export const CatalogHeaderControls = () => null;
export const CatalogCarteiraPills = () => null;
export const CatalogSearchInput = () => null;
export const RecordTimelineDrawer = () => null;
