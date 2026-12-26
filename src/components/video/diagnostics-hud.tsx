import type { CallStats } from "@/lib/webrtc-call";

const ROUTE: Record<CallStats["candidateType"], string> = {
  host: "Direct (same network)",
  srflx: "Direct peer-to-peer",
  prflx: "Direct peer-to-peer",
  relay: "Relayed via TURN",
  unknown: "Connecting…",
};

export function DiagnosticsHud({ stats, connection, turnAvailable, forced }: { stats: CallStats | null; connection: string; turnAvailable: boolean; forced: boolean }) {
  const show = (v: number | null | undefined, unit: string) => (v == null ? "—" : `${v} ${unit}`);
  const rows: [string, string][] = [
    ["State", connection],
    ["Route", stats ? ROUTE[stats.candidateType] : "—"],
    ["Candidate", stats ? `${stats.candidateType} / ${stats.protocol}` : "—"],
    ["Round trip", show(stats?.rttMs, "ms")],
    ["Packet loss", show(stats?.lossPercent, "%")],
    ["Sending", show(stats?.sendKbps, "kbps")],
    ["Receiving", show(stats?.receiveKbps, "kbps")],
    ["Video in", stats?.video ?? "—"],
    ["TURN", !turnAvailable ? "Unavailable (STUN only)" : forced ? "Forced relay" : "Available"],
  ];
  return (
    <dl className="grid w-64 grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-2xl bg-black/85 p-3 text-xs text-white" data-testid="diagnostics">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-white/55">{k}</dt>
          <dd className="text-right font-mono">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
