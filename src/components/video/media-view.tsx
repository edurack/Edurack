import { useEffect, useRef, useState } from "react";

/** A <video> bound to a MediaStream, with a tap-to-play fallback when the browser blocks sound. */
export function MediaView({ stream, muted, mirror, className }: { stream: MediaStream | null; muted?: boolean; mirror?: boolean; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.srcObject = stream;
    if (stream) void video.play().then(() => setBlocked(false)).catch((e) => setBlocked(e?.name === "NotAllowedError"));
  }, [stream]);

  return (
    <>
      <video ref={ref} autoPlay playsInline muted={muted} className={className} style={mirror ? { transform: "scaleX(-1)" } : undefined} />
      {blocked && (
        <button
          type="button"
          onClick={() => void ref.current?.play().then(() => setBlocked(false))}
          className="absolute left-1/2 top-4 z-20 -translate-x-1/2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-black"
        >
          Tap to hear the call
        </button>
      )}
    </>
  );
}
