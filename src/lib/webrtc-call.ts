// One browser-to-browser WebRTC connection. Signalling is supplied by the caller.
//
// Only the mentor side ever creates offers, so the two sides can't collide however
// close together they join. The student asks for an ICE restart with a "restart" signal.
// A peer that rejoins gets a brand new CallPeer on both sides.
import type { CallRole, SignalKind } from "./video-room-core";

export type PeerMessage =
  | { type: "chat"; id: string; text: string; at: number }
  | { type: "state"; mic: boolean; cam: boolean; sharing: boolean; hand: boolean; audioOnly: boolean }
  /** Mentor to student only: what the student may do. */
  | { type: "permissions"; share: boolean };

export type CallStats = {
  candidateType: "host" | "srflx" | "prflx" | "relay" | "unknown";
  protocol: "udp" | "tcp" | "tls" | "unknown";
  rttMs: number | null;
  lossPercent: number | null;
  sendKbps: number | null;
  receiveKbps: number | null;
  video: string | null;
};

export type PeerOptions = {
  role: CallRole;
  iceServers: RTCIceServer[];
  relayOnly: boolean;
  audioTrack: MediaStreamTrack | null;
  videoTrack: MediaStreamTrack | null;
  signal: (kind: SignalKind, payload: unknown) => void;
  onRemoteTracks: (stream: MediaStream) => void;
  onConnectionState: (state: RTCPeerConnectionState) => void;
  onChannel: (open: boolean) => void;
  onMessage: (message: PeerMessage) => void;
  onFingerprint: (code: string) => void;
};

const VIDEO_MAX_BITRATE = 1_500_000;

/** The DTLS certificate fingerprints of both ends, hashed into a short code both people can compare. */
export async function safetyCode(localSdp: string, remoteSdp: string): Promise<string | null> {
  const prints = [localSdp, remoteSdp].map((sdp) => /a=fingerprint:\s*(\S+ \S+)/i.exec(sdp)?.[1]?.toUpperCase());
  if (!prints[0] || !prints[1] || !globalThis.crypto?.subtle) return null;
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(prints.sort().join("|"))));
  const hex = Array.from(bytes.slice(0, 4), (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  return `${hex.slice(0, 4)} ${hex.slice(4)}`;
}

export class CallPeer {
  private pc: RTCPeerConnection;
  private channel: RTCDataChannel;
  private queue: Promise<void> = Promise.resolve();
  private pendingIce: RTCIceCandidateInit[] = [];
  private tracks: { audio: MediaStreamTrack | null; video: MediaStreamTrack | null };
  private remote = new MediaStream();
  private closed = false;
  private restartTimer: ReturnType<typeof setTimeout> | null = null;
  private lastBytes: { at: number; sent: number; received: number; lost: number; packets: number } | null = null;

  constructor(private opts: PeerOptions) {
    this.tracks = { audio: opts.audioTrack, video: opts.videoTrack };
    this.pc = new RTCPeerConnection({ iceServers: opts.iceServers, iceTransportPolicy: opts.relayOnly ? "relay" : "all" });
    this.channel = this.pc.createDataChannel("edurack-chat", { negotiated: true, id: 0, ordered: true });
    this.channel.onopen = () => opts.onChannel(true);
    this.channel.onclose = () => !this.closed && opts.onChannel(false);
    this.channel.onmessage = (e) => {
      try {
        const m = JSON.parse(String(e.data)) as PeerMessage;
        if (m.type === "chat" || m.type === "state" || m.type === "permissions") opts.onMessage(m);
      } catch {
        // ignore anything that isn't ours
      }
    };
    this.pc.onicecandidate = (e) => e.candidate && opts.signal("ice", e.candidate.toJSON());
    this.pc.ontrack = (e) => {
      for (const t of this.remote.getTracks()) if (t.kind === e.track.kind && t !== e.track) this.remote.removeTrack(t);
      this.remote.addTrack(e.track);
      opts.onRemoteTracks(new MediaStream(this.remote.getTracks()));
    };
    this.pc.onconnectionstatechange = () => {
      const state = this.pc.connectionState;
      opts.onConnectionState(state);
      if (this.restartTimer) clearTimeout(this.restartTimer);
      this.restartTimer = null;
      if (state === "failed") this.restartIce();
      // "disconnected" often heals itself; give it a few seconds first.
      if (state === "disconnected") this.restartTimer = setTimeout(() => this.restartIce(), 5000);
      if (state === "connected") {
        void this.limitVideo();
        void this.publishSafetyCode();
      }
    };
  }

  start() {
    if (this.opts.role !== "mentor") return;
    for (const kind of ["audio", "video"] as const) {
      const transceiver = this.pc.addTransceiver(kind, { direction: "sendrecv" });
      const track = this.tracks[kind];
      if (track) void transceiver.sender.replaceTrack(track);
    }
    this.enqueue(() => this.offer());
  }

  private enqueue(task: () => Promise<void>) {
    this.queue = this.queue
      .then(() => (this.closed ? undefined : task()))
      .catch((err) => console.warn("[call] negotiation step failed", err));
    return this.queue;
  }

  private async offer(iceRestart = false) {
    await this.pc.setLocalDescription(await this.pc.createOffer({ iceRestart }));
    this.opts.signal("offer", { type: "offer", sdp: this.pc.localDescription!.sdp });
  }

  restartIce() {
    if (this.closed) return;
    if (this.opts.role === "mentor") void this.enqueue(() => this.offer(true));
    else this.opts.signal("restart", {});
  }

  /** Signals are applied strictly in the order they were sent. */
  receive(kind: SignalKind, payload: any) {
    return this.enqueue(async () => {
      if (kind === "restart") {
        if (this.opts.role === "mentor") await this.offer(true);
        return;
      }
      if (kind === "ice") {
        if (!this.pc.remoteDescription) this.pendingIce.push(payload);
        else await this.pc.addIceCandidate(payload).catch(() => {});
        return;
      }
      if (kind === "answer" && this.pc.signalingState !== "have-local-offer") return;
      if (kind === "offer" && this.opts.role === "mentor") return;
      await this.pc.setRemoteDescription(payload);
      for (const c of this.pendingIce.splice(0)) await this.pc.addIceCandidate(c).catch(() => {});
      if (kind === "offer") {
        for (const transceiver of this.pc.getTransceivers()) {
          const k = transceiver.receiver.track.kind as "audio" | "video";
          transceiver.direction = "sendrecv";
          await transceiver.sender.replaceTrack(this.tracks[k]);
        }
        await this.pc.setLocalDescription(await this.pc.createAnswer());
        this.opts.signal("answer", { type: "answer", sdp: this.pc.localDescription!.sdp });
      }
    });
  }

  private sender(kind: "audio" | "video") {
    return this.pc.getTransceivers().find((t) => t.receiver.track.kind === kind)?.sender;
  }

  /** Swaps camera, screen or microphone without renegotiating. */
  async setTrack(kind: "audio" | "video", track: MediaStreamTrack | null) {
    this.tracks[kind] = track;
    await this.sender(kind)?.replaceTrack(track).catch((err) => console.warn("[call] replaceTrack failed", err));
  }

  private async limitVideo() {
    const sender = this.sender("video");
    if (!sender) return;
    const params = sender.getParameters();
    if (!params.encodings?.length) return;
    params.encodings[0].maxBitrate = VIDEO_MAX_BITRATE;
    await sender.setParameters(params).catch(() => {});
  }

  private async publishSafetyCode() {
    const code = await safetyCode(this.pc.localDescription?.sdp ?? "", this.pc.remoteDescription?.sdp ?? "");
    if (code && !this.closed) this.opts.onFingerprint(code);
  }

  send(message: PeerMessage): boolean {
    if (this.channel.readyState !== "open") return false;
    this.channel.send(JSON.stringify(message));
    return true;
  }

  async stats(): Promise<CallStats> {
    const report = await this.pc.getStats();
    const all = Array.from(report.values()) as any[];
    const transport = all.find((s) => s.type === "transport" && s.selectedCandidatePairId);
    const pair: any =
      (transport && report.get(transport.selectedCandidatePairId)) ||
      all.find((s) => s.type === "candidate-pair" && s.nominated && s.state === "succeeded");
    const local: any = pair && report.get(pair.localCandidateId);
    const remoteCandidate: any = pair && report.get(pair.remoteCandidateId);
    // Relayed if either end is: with one side forced onto TURN the other may report host.
    const relayed = local?.candidateType === "relay" || remoteCandidate?.candidateType === "relay";

    let sent = 0;
    let received = 0;
    let lost = 0;
    let packets = 0;
    let video: string | null = null;
    for (const s of all) {
      if (s.type === "outbound-rtp") sent += s.bytesSent ?? 0;
      if (s.type === "inbound-rtp") {
        received += s.bytesReceived ?? 0;
        lost += s.packetsLost ?? 0;
        packets += s.packetsReceived ?? 0;
        if (s.kind === "video" && s.frameWidth) video = `${s.frameWidth}×${s.frameHeight} @ ${Math.round(s.framesPerSecond ?? 0)} fps`;
      }
    }
    const now = Date.now();
    const prev = this.lastBytes;
    this.lastBytes = { at: now, sent, received, lost, packets };
    const kbps = (bytes: number) => (prev ? Math.max(0, Math.round((bytes * 8) / (now - prev.at))) : null);
    const newPackets = prev ? packets - prev.packets + (lost - prev.lost) : 0;

    return {
      candidateType: relayed ? "relay" : (local?.candidateType ?? "unknown"),
      protocol: local?.relayProtocol ?? local?.protocol ?? "unknown",
      rttMs: pair?.currentRoundTripTime != null ? Math.round(pair.currentRoundTripTime * 1000) : null,
      lossPercent: prev && newPackets > 0 ? Math.max(0, Math.round(((lost - prev.lost) / newPackets) * 1000) / 10) : null,
      sendKbps: prev ? kbps(sent - prev.sent) : null,
      receiveKbps: prev ? kbps(received - prev.received) : null,
      video,
    };
  }

  setIceServers(iceServers: RTCIceServer[]) {
    try {
      this.pc.setConfiguration({ ...this.pc.getConfiguration(), iceServers });
    } catch (err) {
      console.warn("[call] could not refresh ICE servers", err);
    }
  }

  close() {
    this.closed = true;
    if (this.restartTimer) clearTimeout(this.restartTimer);
    this.channel.close();
    this.pc.close();
  }
}
