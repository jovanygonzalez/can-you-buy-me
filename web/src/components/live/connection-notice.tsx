import { Wifi, WifiOff } from "lucide-react";

import { StatusStrip } from "@/components/live/status-strip";
import { useMarket } from "@/components/market-context";

interface ConnectionNoticeProps {
  status: "reconnecting" | "restored";
}

/** Reemplaza la franja de estado del card mientras no hay conexión en vivo. */
export function ConnectionNotice({ status }: ConnectionNoticeProps) {
  const { t } = useMarket();
  const lost = status === "reconnecting";
  return (
    <div role="status">
      <StatusStrip
        icon={lost ? WifiOff : Wifi}
        tone={lost ? "neutral" : "success"}
      >
        {lost ? t.connection.lost : t.connection.restored}
      </StatusStrip>
    </div>
  );
}
