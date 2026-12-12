import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { Camera, CameraOff, ExternalLink, ScanLine } from 'lucide-react';
import jsQR from 'jsqr';
import { usePendingFile } from '../shared/ui';
import { Button, CopyButton, FileDropZone, ToolActions, ToolPage, useToolStatus } from '../shared/kit';


interface ScanResult {
  text: string;
  at: number;
  source: string;
}

function describePayload(text: string): { label: string; href?: string } {
  if (/^https?:\/\//i.test(text)) return { label: 'Link', href: text };
  if (/^mailto:/i.test(text)) return { label: 'Email', href: text };
  if (/^tel:/i.test(text)) return { label: 'Phone number', href: text };
  if (/^WIFI:/i.test(text)) {
    const ssid = text.match(/S:((?:\\.|[^;])*)/)?.[1]?.replace(/\\(.)/g, '$1');
    return { label: `Wi-Fi network${ssid ? ` “${ssid}”` : ''}` };
  }
  if (/^BEGIN:VCARD/i.test(text)) return { label: 'Contact card' };
  if (/^geo:/i.test(text)) return { label: 'Location' };
  if (/^SMSTO:/i.test(text)) return { label: 'Text message' };
  return { label: 'Text' };
}

async function decodeQr(source: ImageBitmap | HTMLVideoElement): Promise<string | null> {
  const w = source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const h = source instanceof HTMLVideoElement ? source.videoHeight : source.height;
  if (!w || !h) return null;
  const BarcodeDetectorCtor = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => { detect: (img: ImageBitmap | HTMLVideoElement) => Promise<Array<{ rawValue?: string }>> } }).BarcodeDetector;
  if (BarcodeDetectorCtor) {
    try {
      const res = await new BarcodeDetectorCtor({ formats: ['qr_code'] }).detect(source);
      if (res[0]?.rawValue) return res[0].rawValue;
    } catch {
    }
  }
  const scale = Math.min(1, 1200 / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(data.data, data.width, data.height, { inversionAttempts: 'attemptBoth' })?.data ?? null;
}

function QrScannerTool() {
  const [results, setResults] = useState<ScanResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const addResult = useCallback((text: string, source: string) => {
    setResults((prev) => (prev[0]?.text === text ? prev : [{ text, at: Date.now(), source }, ...prev].slice(0, 20)));
  }, []);

  const scanFiles = useCallback(
    async (files: File[]) => {
      setError(null);
      for (const file of files) {
        try {
          const bitmap = await createImageBitmap(file);
          const text = await decodeQr(bitmap);
          bitmap.close();
          if (text) addResult(text, file.name);
          else setError(`No QR code found in ${file.name}. Try a sharper or larger image.`);
        } catch {
          setError(`${file.name} couldn’t be read as an image.`);
        }
      }
    },
    [addResult],
  );

  const pending = useRef(false);
  usePendingFile((file) => {
    if (pending.current) return;
    pending.current = true;
    void scanFiles([file]);
  });

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraOn(false);
  };

  useEffect(() => () => stopCamera(), []);

  const startCamera = async () => {
    setError(null);
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      setCameraOn(true);
    } catch {
      setError('Camera access was blocked or no camera is available. You can still scan an image file.');
    }
  };

  useEffect(() => {
    if (!cameraOn || !videoRef.current || !streamRef.current) return;
    const video = videoRef.current;
    video.srcObject = streamRef.current;
    void video.play();
    let active = true;
    const tick = async () => {
      if (!active) return;
      if (video.readyState >= 2 && video.videoWidth) {
        const text = await decodeQr(video);
        if (text) addResult(text, 'Camera');
      }
      setTimeout(tick, 250);
    };
    void tick();
    return () => {
      active = false;
    };
  }, [cameraOn, addResult]);

  useToolStatus(error ? { text: error, tone: 'error' } : results.length ? `${results.length} code${results.length === 1 ? '' : 's'} scanned` : 'Drop, paste or point a camera at a QR code');

  const latest = results[0];
  const info = latest ? describePayload(latest.text) : null;

  return (
    <ToolPage wide>
      <ToolActions>
        {cameraOn ? (
          <Button icon={CameraOff} onClick={stopCamera}>
            Stop camera
          </Button>
        ) : (
          <Button variant="primary" icon={Camera} onClick={() => void startCamera()}>
            Use camera
          </Button>
        )}
      </ToolActions>
      <div className="grid gap-5 lg:grid-cols-2">
        {cameraOn ? (
          <div className="card relative overflow-hidden p-0">
            <video ref={videoRef} muted playsInline className="aspect-[4/3] w-full bg-black object-cover" aria-label="Camera preview" />
            <div className="pointer-events-none absolute inset-[18%] border-4 border-dashed border-[var(--cat)]" aria-hidden="true" />
          </div>
        ) : (
          <FileDropZone
            onFiles={(files) => void scanFiles(files)}
            multiple
            accept="image/*"
            title="Drop a QR image"
            hint="Screenshots and photos work. Decoded on this device, the camera feed never leaves it."
            icon={ScanLine}
          />
        )}
        <div className="flex flex-col gap-3">
          {error && (
            <p className="card p-4 text-sm font-bold text-danger" role="alert">
              {error}
            </p>
          )}
          {latest && info ? (
            <section className="card card-accent flex flex-col gap-3 p-5" aria-live="polite">
              <span className="label">
                {info.label} · {latest.source}
              </span>
              <p className="font-mono text-[16px] font-bold break-all whitespace-pre-wrap">{latest.text}</p>
              <div className="flex flex-wrap gap-2">
                <CopyButton text={latest.text} />
                {info.href && (
                  <a href={info.href} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
                    Open <ExternalLink className="size-4" strokeWidth={2.5} aria-hidden="true" />
                  </a>
                )}
              </div>
              {info.href && /^https?:/i.test(info.href) && (
                <p className="text-xs">Opening a link leaves this app. Check the address before you go.</p>
              )}
            </section>
          ) : (
            <p className="card-flat stripes p-6 text-sm font-semibold">Results appear here.</p>
          )}
          {results.length > 1 && (
            <ul className="card divide-y-2 divide-[var(--line-soft)] p-2">
              {results.slice(1).map((item) => (
                <li key={item.at} className="flex items-center gap-2 px-2 py-1.5">
                  <span className="min-w-0 flex-1 truncate font-mono text-xs">{item.text}</span>
                  <CopyButton iconOnly size="xs" text={item.text} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </ToolPage>
  );
}

export const qrLiveTools: Record<string, ComponentType> = {
  'qr-scanner': QrScannerTool,
};
