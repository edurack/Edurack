import { Activity, ShieldCheck, X } from "lucide-react";
import type { SignalLogEntry, WebRtcStatsSnapshot } from "@/lib/webrtc-call";

export function DiagnosticsHud({
  stats,
  logs,
  onClose,
}: {
  stats: WebRtcStatsSnapshot | null;
  logs: SignalLogEntry[];
  onClose?: () => void;
}) {
  return (
    <div className="w-80 max-w-full rounded-2xl border border-white/15 bg-[#0f1626]/95 p-4 text-xs text-white shadow-2xl backdrop-blur">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-sky-300">
          <Activity className="h-3.5 w-3.5" />
          WebRTC & TURN Stats
        </span>
        {onClose && (
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-white/50 hover:bg-white/10 hover:text-white">
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {!stats ? (
        <p className="text-white/55">Collecting ICE & media metrics…</p>
      ) : (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <Metric label="Connection" value={stats.connectionState} />
            <Metric label="ICE State" value={stats.iceConnectionState} />
            <Metric
              label="Candidate Path"
              value={stats.turnRelayActive ? "TURN Relay" : stats.candidatePairType.toUpperCase()}
              highlight={stats.turnRelayActive}
            />
            <Metric label="Transport" value={stats.protocol} />
            <Metric label="RTT Latency" value={stats.rttMs != null ? `${stats.rttMs} ms` : "—"} />
            <Metric label="Packet Loss" value={stats.packetLossPct != null ? `${stats.packetLossPct}%` : "—"} />
            <Metric label="Send / Recv" value={`${stats.sendBitrateKbps} / ${stats.recvBitrateKbps} kbps`} />
            <Metric label="Video" value={stats.resolution ? `${stats.resolution} @ ${stats.fps ?? 0}fps` : "—"} />
          </div>

          <div className="rounded-xl bg-white/5 p-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-white/50">Candidate Endpoints</p>
            <p className="mt-1 truncate text-[11px] text-white/80">
              Local: {stats.localCandidateType} · Remote: {stats.remoteCandidateType} ({stats.remoteAddress})
            </p>
            <p className="mt-0.5 text-[11px] text-white/60">
              ICE servers: {stats.iceServerCount} · TURN API: {stats.turnLatencyMs ?? "—"}ms · Policy:{" "}
              {stats.forceTurnRelay ? "relay-only" : "all"}
            </p>
          </div>

          {stats.safetyCode && (
            <div className="flex items-center justify-between rounded-xl bg-emerald-500/15 px-3 py-2 text-emerald-200">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <ShieldCheck className="h-3.5 w-3.5" />
                DTLS-SRTP Code
              </span>
              <span className="font-mono font-bold tracking-wider">{stats.safetyCode}</span>
            </div>
          )}
        </div>
      )}

      {logs.length > 0 && (
        <div className="mt-3 border-t border-white/10 pt-2.5">
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-white/50">Signaling Trace</p>
          <ul className="max-h-28 space-y-1 overflow-y-auto font-mono text-[10px] text-white/65">
            {logs.slice(-8).map((entry, idx) => (
              <li key={idx} className="truncate">
                <span className="text-white/35">{entry.at}</span> [{entry.direction}] {entry.event}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Metric({ label, value, highlight = false }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="rounded-xl bg-white/5 px-2.5 py-1.5">
      <p className="text-[10px] text-white/45">{label}</p>
      <p className={`truncate font-mono text-[11px] font-bold ${highlight ? "text-sky-300" : "text-white"}`}>{value}</p>
    </div>
  );
}
