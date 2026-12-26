// Browser-only WebRTC controller for Edurack 1:1 mentorship calls.
// Uses Perfect Negotiation, Cloudflare TURN ICE servers, ordered RTCDataChannel
// for E2E peer-to-peer chat & media-state sync, DTLS-SRTP fingerprint safety
// code derivation, live getStats() telemetry, and hybrid Realtime + poll signaling.

import { supabase } from "@/lib/supabase";
import {
  leaveCallRoom,
  pollCallSignals,
  refreshCallIceServers,
  sendCallSignal,
} from "@/server-functions/video-call";
import { isPolitePeer, type CallRole, type IceServerConfig, type SignalKind } from "@/lib/video-room-core";

export type CallConnectionState =
  | "connecting"
  | "waiting_for_peer"
  | "negotiating"
  | "connected"
  | "reconnecting"
  | "ended"
  | "superseded"
  | "error";

export type RemoteMediaState = {
  micMuted: boolean;
  camOff: boolean;
  screenSharing: boolean;
};

export type ChatMessage = {
  id: string;
  senderRole: CallRole;
  text: string;
  at: string;
};

export type WebRtcStatsSnapshot = {
  connectionState: string;
  iceConnectionState: string;
  signalingState: string;
  candidatePairType: "host" | "srflx" | "prflx" | "relay" | "unknown";
  localCandidateType: string;
  remoteCandidateType: string;
  protocol: string;
  remoteAddress: string;
  rttMs: number | null;
  sendBitrateKbps: number;
  recvBitrateKbps: number;
  packetLossPct: number | null;
  jitterMs: number | null;
  resolution: string | null;
  fps: number | null;
  dtlsState: string | null;
  turnRelayActive: boolean;
  forceTurnRelay: boolean;
  safetyCode: string | null;
  iceServerCount: number;
  turnLatencyMs: number | null;
};

export type SignalLogEntry = {
  at: string;
  direction: "tx" | "rx" | "sys";
  event: string;
};

export type CallControllerCallbacks = {
  onStateChange: (state: CallConnectionState, detail?: string) => void;
  onRemoteStream: (stream: MediaStream) => void;
  onRemoteMediaState: (state: RemoteMediaState) => void;
  onChatMessage: (msg: ChatMessage) => void;
  onStats: (stats: WebRtcStatsSnapshot) => void;
  onSignalLog: (entry: SignalLogEntry) => void;
  onPeerPresenceChange: (present: boolean) => void;
};

function extractDtlsFingerprint(sdp: string | undefined): string | null {
  if (!sdp) return null;
  const match = sdp.match(/^a=fingerprint:([^\r\n]+)/m);
  return match ? match[1].trim() : null;
}

async function computeSafetyCode(localSdp: string | undefined, remoteSdp: string | undefined): Promise<string | null> {
  const a = extractDtlsFingerprint(localSdp);
  const b = extractDtlsFingerprint(remoteSdp);
  if (!a || !b || typeof crypto === "undefined" || !crypto.subtle) return null;
  const combined = [a, b].sort().join("|");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(combined));
  const bytes = Array.from(new Uint8Array(digest)).slice(0, 6);
  const hex = bytes.map((x) => x.toString(16).padStart(2, "0").toUpperCase()).join("");
  return `${hex.slice(0, 4)} · ${hex.slice(4, 8)} · ${hex.slice(8, 12)}`;
}

export class EdurackCallController {
  private readonly roomId: string;
  private readonly roomTicket: string;
  private readonly role: CallRole;
  private readonly polite: boolean;
  private readonly forceTurnRelay: boolean;
  private readonly callbacks: CallControllerCallbacks;

  private iceServers: IceServerConfig[];
  private turnLatencyMs: number | null;
  private pc: RTCPeerConnection | null = null;
  private dataChannel: RTCDataChannel | null = null;
  private audioTransceiver: RTCRtpTransceiver | null = null;
  private videoTransceiver: RTCRtpTransceiver | null = null;

  private localStream: MediaStream | null = null;
  private screenStream: MediaStream | null = null;
  private remoteStream = new MediaStream();
  private localMediaState: RemoteMediaState = { micMuted: false, camOff: false, screenSharing: false };

  private makingOffer = false;
  private ignoreOffer = false;
  private isSettingRemoteAnswerPending = false;
  private afterSeq: number;
  private activePeerGen: number;
  private peerPresent: boolean;
  private closed = false;
  private iceRestartCount = 0;

  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private statsTimer: ReturnType<typeof setInterval> | null = null;
  private iceRefreshTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private realtimeChannel: ReturnType<typeof supabase.channel> | null = null;
  private pollingInFlight = false;
  private pendingPoll = false;

  private prevBytesSent = 0;
  private prevBytesRecv = 0;
  private prevStatsAt = 0;
  private safetyCode: string | null = null;

  constructor(params: {
    roomId: string;
    roomTicket: string;
    role: CallRole;
    iceServers: IceServerConfig[];
    preJoinMaxSeq: number;
    peerPresent: boolean;
    peerGeneration: number;
    forceTurnRelay: boolean;
    turnLatencyMs: number | null;
    localStream: MediaStream | null;
    initialMediaState: { micMuted: boolean; camOff: boolean };
    callbacks: CallControllerCallbacks;
  }) {
    this.roomId = params.roomId;
    this.roomTicket = params.roomTicket;
    this.role = params.role;
    this.polite = isPolitePeer(params.role);
    this.iceServers = params.iceServers;
    this.afterSeq = params.preJoinMaxSeq;
    this.peerPresent = params.peerPresent;
    this.activePeerGen = params.peerGeneration;
    this.forceTurnRelay = params.forceTurnRelay;
    this.turnLatencyMs = params.turnLatencyMs;
    this.localStream = params.localStream;
    this.localMediaState = {
      micMuted: params.initialMediaState.micMuted,
      camOff: params.initialMediaState.camOff,
      screenSharing: false,
    };
    this.callbacks = params.callbacks;
  }

  private log(direction: SignalLogEntry["direction"], event: string) {
    this.callbacks.onSignalLog({
      at: new Date().toLocaleTimeString([], { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" }),
      direction,
      event,
    });
  }

  public start() {
    if (this.closed) return;
    this.callbacks.onPeerPresenceChange(this.peerPresent);
    this.callbacks.onStateChange(this.peerPresent ? "negotiating" : "waiting_for_peer");
    this.log("sys", `Joined as ${this.role} (polite=${String(this.polite)}, relayOnly=${String(this.forceTurnRelay)})`);

    this.createPeerConnection();
    this.subscribeRealtime();
    this.schedulePoll(200);

    this.statsTimer = setInterval(() => {
      void this.emitStats();
    }, 2000);

    // Refresh Cloudflare TURN ICE credentials every 40 minutes for long calls.
    this.iceRefreshTimer = setInterval(() => {
      void this.refreshIceServers();
    }, 40 * 60_000);
  }

  private createPeerConnection() {
    if (this.pc) {
      try {
        this.pc.onicecandidate = null;
        this.pc.onnegotiationneeded = null;
        this.pc.oniceconnectionstatechange = null;
        this.pc.onconnectionstatechange = null;
        this.pc.ontrack = null;
        this.pc.ondatachannel = null;
        this.pc.close();
      } catch {
        // ignore
      }
    }

    this.makingOffer = false;
    this.ignoreOffer = false;
    this.isSettingRemoteAnswerPending = false;
    this.safetyCode = null;
    this.remoteStream = new MediaStream();
    this.callbacks.onRemoteStream(this.remoteStream);

    const pc = new RTCPeerConnection({
      iceServers: this.iceServers,
      iceTransportPolicy: this.forceTurnRelay ? "relay" : "all",
      bundlePolicy: "max-bundle",
      iceCandidatePoolSize: 4,
    });
    this.pc = pc;

    const audioTrack = this.localStream?.getAudioTracks()[0] ?? null;
    const videoTrack = this.localStream?.getVideoTracks()[0] ?? null;

    this.audioTransceiver = pc.addTransceiver(audioTrack ?? "audio", {
      direction: audioTrack ? "sendrecv" : "recvonly",
      streams: this.localStream ? [this.localStream] : [],
    });

    const activeVideoTrack = this.screenStream?.getVideoTracks()[0] ?? videoTrack;
    this.videoTransceiver = pc.addTransceiver(activeVideoTrack ?? "video", {
      direction: activeVideoTrack ? "sendrecv" : "recvonly",
      streams: this.localStream ? [this.localStream] : [],
    });

    if (!this.polite) {
      const dc = pc.createDataChannel("edurack-chat", { ordered: true });
      this.wireDataChannel(dc);
    }
    pc.ondatachannel = (ev) => {
      this.wireDataChannel(ev.channel);
    };

    pc.ontrack = (ev) => {
      const track = ev.track;
      const existing = this.remoteStream.getTracks().find((t) => t.id === track.id);
      if (!existing) {
        this.remoteStream.addTrack(track);
      }
      track.onunmute = () => {
        this.callbacks.onRemoteStream(new MediaStream(this.remoteStream.getTracks()));
      };
      track.onended = () => {
        this.remoteStream.removeTrack(track);
        this.callbacks.onRemoteStream(new MediaStream(this.remoteStream.getTracks()));
      };
      this.callbacks.onRemoteStream(new MediaStream(this.remoteStream.getTracks()));
    };

    pc.onicecandidate = ({ candidate }) => {
      if (!candidate || this.closed) return;
      void this.transmitSignal("ice", { candidate: candidate.toJSON() });
    };

    pc.onnegotiationneeded = async () => {
      if (this.closed || !this.peerPresent || this.pc !== pc) return;
      try {
        this.makingOffer = true;
        await pc.setLocalDescription();
        if (pc.localDescription) {
          this.log("tx", `offer (${pc.localDescription.type})`);
          await this.transmitSignal("offer", { description: pc.localDescription.toJSON() });
        }
      } catch (err) {
        this.log("sys", `Negotiation error: ${err instanceof Error ? err.message : "unknown"}`);
      } finally {
        this.makingOffer = false;
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (this.pc !== pc || this.closed) return;
      const st = pc.iceConnectionState;
      this.log("sys", `ICE state -> ${st}`);
      if (st === "connected" || st === "completed") {
        this.iceRestartCount = 0;
        if (this.reconnectTimer) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }
        this.callbacks.onStateChange("connected");
        void this.refreshSafetyCode();
      } else if (st === "checking") {
        this.callbacks.onStateChange("negotiating");
      } else if (st === "disconnected") {
        this.callbacks.onStateChange("reconnecting", "Network blip — checking connection…");
        if (!this.reconnectTimer) {
          this.reconnectTimer = setTimeout(() => {
            if (!this.closed && pc.iceConnectionState === "disconnected") {
              void this.triggerIceRestart();
            }
          }, 4500);
        }
      } else if (st === "failed") {
        this.callbacks.onStateChange("reconnecting", "Switching to Cloudflare TURN relay…");
        void this.triggerIceRestart();
      }
    };

    pc.onconnectionstatechange = () => {
      if (this.pc !== pc || this.closed) return;
      if (pc.connectionState === "connected") {
        this.callbacks.onStateChange("connected");
        void this.refreshSafetyCode();
        this.sendMediaStateOverChannel();
      }
    };
  }

  private wireDataChannel(dc: RTCDataChannel) {
    this.dataChannel = dc;
    dc.onopen = () => {
      this.log("sys", "E2E DataChannel open");
      this.sendMediaStateOverChannel();
    };
    dc.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as
          | { type: "chat"; id: string; text: string; at: string }
          | { type: "media-state"; state: RemoteMediaState };
        if (msg.type === "chat") {
          this.callbacks.onChatMessage({
            id: msg.id,
            senderRole: this.role === "mentor" ? "student" : "mentor",
            text: msg.text,
            at: msg.at,
          });
        } else if (msg.type === "media-state") {
          this.callbacks.onRemoteMediaState(msg.state);
        }
      } catch {
        // ignore malformed packets
      }
    };
  }

  private sendMediaStateOverChannel() {
    if (this.dataChannel?.readyState === "open") {
      try {
        this.dataChannel.send(JSON.stringify({ type: "media-state", state: this.localMediaState }));
      } catch {
        // ignore
      }
    }
  }

  public sendChatMessage(text: string): ChatMessage | null {
    const clean = text.trim();
    if (!clean || this.dataChannel?.readyState !== "open") return null;
    const msg: ChatMessage = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      senderRole: this.role,
      text: clean,
      at: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };
    this.dataChannel.send(JSON.stringify({ type: "chat", id: msg.id, text: msg.text, at: msg.at }));
    return msg;
  }

  private async refreshSafetyCode() {
    if (!this.pc) return;
    const code = await computeSafetyCode(this.pc.localDescription?.sdp, this.pc.remoteDescription?.sdp);
    if (code) this.safetyCode = code;
  }

  private subscribeRealtime() {
    try {
      const ch = supabase.channel(`edurack-call:${this.roomId}`);
      ch.on("broadcast", { event: "poke" }, () => {
        if (!this.closed) void this.pollNow();
      });
      ch.subscribe();
      this.realtimeChannel = ch;
    } catch {
      // Polling remains active as fallback when Supabase Realtime is unreachable.
    }
  }

  private notifyPeerRealtime(seq: number) {
    try {
      void this.realtimeChannel?.send({
        type: "broadcast",
        event: "poke",
        payload: { seq, from: this.role },
      });
    } catch {
      // ignore
    }
  }

  private async transmitSignal(kind: SignalKind, payload: Record<string, unknown>) {
    try {
      const res = await sendCallSignal({
        data: { roomTicket: this.roomTicket, kind, payload },
      });
      if (res.superseded) {
        this.handleSuperseded();
        return;
      }
      if (res.closed) {
        this.handleRemoteRoomEnded();
        return;
      }
      if (res.seq > 0) this.notifyPeerRealtime(res.seq);
    } catch (err) {
      this.log("sys", `Signal tx error (${kind}): ${err instanceof Error ? err.message : "failed"}`);
    }
  }

  private schedulePoll(delayMs: number) {
    if (this.closed) return;
    if (this.pollTimer) clearTimeout(this.pollTimer);
    this.pollTimer = setTimeout(() => {
      void this.pollNow();
    }, delayMs);
  }

  private async pollNow() {
    if (this.closed) return;
    if (this.pollingInFlight) {
      this.pendingPoll = true;
      return;
    }
    this.pollingInFlight = true;
    try {
      const res = await pollCallSignals({
        data: { roomTicket: this.roomTicket, afterSeq: this.afterSeq },
      });
      if (this.closed) return;

      if (res.superseded) {
        this.handleSuperseded();
        return;
      }
      if (res.roomStatus === "ended" || res.roomStatus === "cancelled") {
        this.handleRemoteRoomEnded();
        return;
      }

      if (res.lastSeq > this.afterSeq) this.afterSeq = res.lastSeq;

      for (const sig of res.signals) {
        await this.handleIncomingSignal(sig);
      }
    } catch {
      // transient network blip — keep polling
    } finally {
      this.pollingInFlight = false;
      if (!this.closed) {
        if (this.pendingPoll) {
          this.pendingPoll = false;
          this.schedulePoll(120);
        } else {
          const connected = this.pc?.connectionState === "connected";
          this.schedulePoll(connected ? 3500 : 1100);
        }
      }
    }
  }

  private async handleIncomingSignal(sig: {
    seq: number;
    senderRole: CallRole;
    senderGeneration: number;
    kind: SignalKind;
    payload: Record<string, unknown>;
  }) {
    if (this.closed || !this.pc) return;

    if (sig.kind === "join") {
      const isNewPeerGen = sig.senderGeneration > this.activePeerGen;
      this.activePeerGen = Math.max(this.activePeerGen, sig.senderGeneration);
      this.peerPresent = true;
      this.callbacks.onPeerPresenceChange(true);
      this.log("rx", `peer joined (gen ${sig.senderGeneration})`);

      if (isNewPeerGen) {
        // Peer rejoined or refreshed their tab — rebuild PeerConnection cleanly.
        this.createPeerConnection();
        this.callbacks.onStateChange("negotiating");
        if (!this.polite) {
          await this.initiateOffer(false);
        }
      } else if (!this.polite) {
        await this.initiateOffer(false);
      }
      return;
    }

    if (sig.kind === "bye") {
      this.log("rx", "peer left call");
      this.peerPresent = false;
      this.callbacks.onPeerPresenceChange(false);
      this.remoteStream = new MediaStream();
      this.callbacks.onRemoteStream(this.remoteStream);
      if ((sig.payload as { ended?: boolean }).ended) {
        this.handleRemoteRoomEnded();
      } else {
        this.callbacks.onStateChange("waiting_for_peer", "Waiting for participant to rejoin…");
      }
      return;
    }

    const pc = this.pc;
    if (sig.kind === "offer" || sig.kind === "answer") {
      const description = sig.payload.description as RTCSessionDescriptionInit | undefined;
      if (!description) return;
      this.log("rx", `SDP ${description.type}`);

      const readyForOffer =
        !this.makingOffer && (pc.signalingState === "stable" || this.isSettingRemoteAnswerPending);
      const offerCollision = description.type === "offer" && !readyForOffer;
      this.ignoreOffer = !this.polite && offerCollision;
      if (this.ignoreOffer) {
        this.log("sys", "Ignored colliding offer (impolite peer)");
        return;
      }

      this.isSettingRemoteAnswerPending = description.type === "answer";
      try {
        await pc.setRemoteDescription(description);
      } finally {
        this.isSettingRemoteAnswerPending = false;
      }

      if (description.type === "offer") {
        await pc.setLocalDescription();
        if (pc.localDescription) {
          this.log("tx", `SDP ${pc.localDescription.type}`);
          await this.transmitSignal("answer", { description: pc.localDescription.toJSON() });
        }
      }
      await this.refreshSafetyCode();
      return;
    }

    if (sig.kind === "ice") {
      const candidate = sig.payload.candidate as RTCIceCandidateInit | undefined;
      if (!candidate) return;
      try {
        await pc.addIceCandidate(candidate);
      } catch (err) {
        if (!this.ignoreOffer) {
          this.log("sys", `ICE candidate skipped: ${err instanceof Error ? err.message : "error"}`);
        }
      }
    }
  }

  public async initiateOffer(iceRestart = false) {
    const pc = this.pc;
    if (!pc || this.closed || !this.peerPresent) return;
    try {
      this.makingOffer = true;
      if (iceRestart) {
        pc.restartIce();
      }
      const offer = await pc.createOffer(iceRestart ? { iceRestart: true } : undefined);
      await pc.setLocalDescription(offer);
      if (pc.localDescription) {
        this.log("tx", iceRestart ? "offer (iceRestart)" : "offer");
        await this.transmitSignal("offer", { description: pc.localDescription.toJSON() });
      }
    } catch (err) {
      this.log("sys", `Offer failed: ${err instanceof Error ? err.message : "unknown"}`);
    } finally {
      this.makingOffer = false;
    }
  }

  public async triggerIceRestart() {
    if (this.closed || !this.pc || !this.peerPresent) return;
    if (this.iceRestartCount >= 4) {
      this.callbacks.onStateChange("error", "Connection dropped. Click Reconnect to rejoin.");
      return;
    }
    this.iceRestartCount += 1;
    this.log("sys", `Triggering ICE restart (#${this.iceRestartCount})`);
    await this.refreshIceServers().catch(() => {});
    await this.initiateOffer(true);
  }

  private async refreshIceServers() {
    if (this.closed || !this.pc) return;
    const res = await refreshCallIceServers({ data: { roomTicket: this.roomTicket } });
    this.iceServers = res.iceServers;
    this.turnLatencyMs = res.turnLatencyMs;
    this.pc.setConfiguration({
      iceServers: this.iceServers,
      iceTransportPolicy: this.forceTurnRelay ? "relay" : "all",
      bundlePolicy: "max-bundle",
    });
    this.log("sys", `Refreshed Cloudflare TURN ICE credentials (${res.turnLatencyMs}ms)`);
  }

  public async setMicMuted(muted: boolean) {
    this.localMediaState = { ...this.localMediaState, micMuted: muted };
    if (this.localStream) {
      for (const t of this.localStream.getAudioTracks()) t.enabled = !muted;
    }
    if (!muted && (!this.localStream || this.localStream.getAudioTracks().length === 0)) {
      const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true });
      const track = audioOnly.getAudioTracks()[0];
      if (track && this.audioTransceiver) {
        if (!this.localStream) this.localStream = new MediaStream();
        this.localStream.addTrack(track);
        await this.audioTransceiver.sender.replaceTrack(track);
        this.audioTransceiver.direction = "sendrecv";
        if (!this.polite) await this.initiateOffer(false);
      }
    }
    this.sendMediaStateOverChannel();
  }

  public async setCameraOff(off: boolean): Promise<MediaStream | null> {
    this.localMediaState = { ...this.localMediaState, camOff: off };
    if (this.localStream) {
      for (const t of this.localStream.getVideoTracks()) t.enabled = !off;
    }
    if (!off && (!this.localStream || this.localStream.getVideoTracks().length === 0)) {
      const videoOnly = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
      });
      const track = videoOnly.getVideoTracks()[0];
      if (track) {
        if (!this.localStream) this.localStream = new MediaStream();
        this.localStream.addTrack(track);
        if (!this.localMediaState.screenSharing && this.videoTransceiver) {
          await this.videoTransceiver.sender.replaceTrack(track);
          this.videoTransceiver.direction = "sendrecv";
        }
      }
    }
    this.sendMediaStateOverChannel();
    return this.localStream;
  }

  public async setScreenSharing(enable: boolean): Promise<MediaStream | null> {
    if (!this.videoTransceiver) return null;
    if (enable) {
      const display = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 24, max: 30 } },
        audio: false,
      });
      const screenTrack = display.getVideoTracks()[0];
      if (!screenTrack) return null;
      this.screenStream = display;
      screenTrack.onended = () => {
        void this.setScreenSharing(false);
      };
      await this.videoTransceiver.sender.replaceTrack(screenTrack);
      this.videoTransceiver.direction = "sendrecv";
      this.localMediaState = { ...this.localMediaState, screenSharing: true };
      this.sendMediaStateOverChannel();
      return display;
    }

    if (this.screenStream) {
      for (const t of this.screenStream.getTracks()) t.stop();
      this.screenStream = null;
    }
    const camTrack = this.localStream?.getVideoTracks()[0] ?? null;
    await this.videoTransceiver.sender.replaceTrack(camTrack);
    if (!camTrack) this.videoTransceiver.direction = "recvonly";
    this.localMediaState = { ...this.localMediaState, screenSharing: false };
    this.sendMediaStateOverChannel();
    return this.localStream;
  }

  public async setLowDataMode(lowData: boolean) {
    const sender = this.videoTransceiver?.sender;
    if (!sender) return;
    try {
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
      params.encodings[0].maxBitrate = lowData ? 220_000 : 1_400_000;
      params.encodings[0].scaleResolutionDownBy = lowData ? 2 : 1;
      await sender.setParameters(params);
      this.log("sys", lowData ? "Low-data mode enabled (220 kbps)" : "HD video restored (1.4 Mbps)");
    } catch {
      // Safari / browsers without full sender.setParameters support ignore gracefully
    }
  }

  private async emitStats() {
    const pc = this.pc;
    if (!pc || this.closed) return;
    try {
      const report = await pc.getStats();
      let candidatePairType: WebRtcStatsSnapshot["candidatePairType"] = "unknown";
      let localCandidateType = "—";
      let remoteCandidateType = "—";
      let protocol = "—";
      let remoteAddress = "—";
      let rttMs: number | null = null;
      let bytesSent = 0;
      let bytesRecv = 0;
      let packetLossPct: number | null = null;
      let jitterMs: number | null = null;
      let resolution: string | null = null;
      let fps: number | null = null;
      let dtlsState: string | null = null;

      let activePair: any = null;
      const candidates = new Map<string, any>();

      report.forEach((stat) => {
        if (stat.type === "local-candidate" || stat.type === "remote-candidate") {
          candidates.set(stat.id, stat);
        } else if (stat.type === "candidate-pair" && (stat.nominated || stat.state === "succeeded")) {
          if (!activePair || stat.nominated) activePair = stat;
        } else if (stat.type === "transport") {
          dtlsState = stat.dtlsState ?? null;
        } else if (stat.type === "outbound-rtp") {
          bytesSent += Number(stat.bytesSent ?? 0);
        } else if (stat.type === "inbound-rtp") {
          bytesRecv += Number(stat.bytesReceived ?? 0);
          if (stat.kind === "video") {
            if (stat.frameWidth && stat.frameHeight) {
              resolution = `${stat.frameWidth}×${stat.frameHeight}`;
            }
            if (stat.framesPerSecond != null) fps = Math.round(Number(stat.framesPerSecond));
          }
          if (stat.jitter != null) jitterMs = Math.round(Number(stat.jitter) * 1000);
          const lost = Number(stat.packetsLost ?? 0);
          const recvd = Number(stat.packetsReceived ?? 0);
          if (lost + recvd > 0) {
            packetLossPct = Math.max(0, Number(((lost / (lost + recvd)) * 100).toFixed(1)));
          }
        }
      });

      if (activePair) {
        if (activePair.currentRoundTripTime != null) {
          rttMs = Math.round(Number(activePair.currentRoundTripTime) * 1000);
        }
        const local = candidates.get(activePair.localCandidateId);
        const remote = candidates.get(activePair.remoteCandidateId);
        if (local) {
          localCandidateType = local.candidateType ?? "unknown";
          protocol = String(local.protocol ?? "udp").toUpperCase();
        }
        if (remote) {
          remoteCandidateType = remote.candidateType ?? "unknown";
          remoteAddress = remote.address ? `${remote.address}:${remote.port ?? ""}` : "—";
        }
        if (localCandidateType === "relay" || remoteCandidateType === "relay") {
          candidatePairType = "relay";
        } else if (localCandidateType === "srflx" || remoteCandidateType === "srflx") {
          candidatePairType = "srflx";
        } else if (localCandidateType === "prflx" || remoteCandidateType === "prflx") {
          candidatePairType = "prflx";
        } else if (localCandidateType === "host") {
          candidatePairType = "host";
        }
      }

      const now = Date.now();
      let sendBitrateKbps = 0;
      let recvBitrateKbps = 0;
      if (this.prevStatsAt > 0) {
        const dtSec = Math.max(0.5, (now - this.prevStatsAt) / 1000);
        sendBitrateKbps = Math.max(0, Math.round(((bytesSent - this.prevBytesSent) * 8) / 1000 / dtSec));
        recvBitrateKbps = Math.max(0, Math.round(((bytesRecv - this.prevBytesRecv) * 8) / 1000 / dtSec));
      }
      this.prevBytesSent = bytesSent;
      this.prevBytesRecv = bytesRecv;
      this.prevStatsAt = now;

      this.callbacks.onStats({
        connectionState: pc.connectionState,
        iceConnectionState: pc.iceConnectionState,
        signalingState: pc.signalingState,
        candidatePairType,
        localCandidateType,
        remoteCandidateType,
        protocol,
        remoteAddress,
        rttMs,
        sendBitrateKbps,
        recvBitrateKbps,
        packetLossPct,
        jitterMs,
        resolution,
        fps,
        dtlsState,
        turnRelayActive: candidatePairType === "relay",
        forceTurnRelay: this.forceTurnRelay,
        safetyCode: this.safetyCode,
        iceServerCount: this.iceServers.length,
        turnLatencyMs: this.turnLatencyMs,
      });
    } catch {
      // ignore getStats race during teardown
    }
  }

  private handleSuperseded() {
    this.cleanupTimersAndPeer();
    this.callbacks.onStateChange("superseded", "You joined this call from another tab or window.");
  }

  private handleRemoteRoomEnded() {
    this.cleanupTimersAndPeer();
    this.callbacks.onStateChange("ended", "The session has ended.");
  }

  public async leave(endSession = false) {
    if (this.closed) return;
    this.cleanupTimersAndPeer();
    try {
      await leaveCallRoom({ data: { roomTicket: this.roomTicket, endSession } });
    } catch {
      // ignore network error during close
    }
    this.callbacks.onStateChange("ended");
  }

  public cleanupTimersAndPeer() {
    if (this.closed) return;
    this.closed = true;
    if (this.pollTimer) clearTimeout(this.pollTimer);
    if (this.statsTimer) clearInterval(this.statsTimer);
    if (this.iceRefreshTimer) clearInterval(this.iceRefreshTimer);
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.realtimeChannel) {
      void supabase.removeChannel(this.realtimeChannel);
      this.realtimeChannel = null;
    }
    if (this.screenStream) {
      for (const t of this.screenStream.getTracks()) t.stop();
      this.screenStream = null;
    }
    if (this.localStream) {
      for (const t of this.localStream.getTracks()) t.stop();
      this.localStream = null;
    }
    if (this.dataChannel) {
      try {
        this.dataChannel.close();
      } catch {
        // ignore
      }
    }
    if (this.pc) {
      try {
        this.pc.close();
      } catch {
        // ignore
      }
      this.pc = null;
    }
  }
}
