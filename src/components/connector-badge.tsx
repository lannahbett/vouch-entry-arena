import { BadgeCheck, HeartHandshake } from "lucide-react";

export function ConnectorBadge({ founding = false, sample = false }: { founding?: boolean; sample?: boolean }) {
  const Icon = founding ? HeartHandshake : BadgeCheck;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary">
      <Icon className="h-3.5 w-3.5 shrink-0" />
      {sample ? "Sample · " : ""}{founding ? "Founding Connector" : "Connector"}
    </span>
  );
}