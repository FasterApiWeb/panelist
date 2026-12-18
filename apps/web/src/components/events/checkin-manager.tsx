"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, QrCode, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { bulkIssueTickets, checkIn } from "@/lib/actions/tickets";
import { QrCodeSvg } from "./qr-code-svg";

type TicketData = {
  id: string;
  qrCode: string;
  checkedInAt: string | null;
  user: { name: string | null };
  role: string;
  roles?: string[];
};

type DetectedBarcode = {
  rawValue?: string;
};

type BarcodeDetectorInstance = {
  detect: (source: HTMLVideoElement) => Promise<DetectedBarcode[]>;
};

type BarcodeDetectorConstructor = new (options?: {
  formats?: string[];
}) => BarcodeDetectorInstance;

export function CheckinManager({
  eventId,
  tickets,
  totalAccepted,
}: {
  eventId: string;
  tickets: TicketData[];
  totalAccepted: number;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [scanCode, setScanCode] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerNotice, setScannerNotice] = useState<string | null>(null);
  const [expandedTicketId, setExpandedTicketId] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const scanningLockRef = useRef(false);
  const router = useRouter();

  const checkedIn = tickets.filter((t) => t.checkedInAt);

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setScannerOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      if (scanTimerRef.current !== null) {
        window.clearTimeout(scanTimerRef.current);
      }
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
      }
    };
  }, []);

  const submitCheckIn = useCallback(
    (code: string) => {
      const trimmed = code.trim();
      if (!trimmed) return;
      setError(null);
      setMessage(null);
      startTransition(async () => {
        const result = await checkIn(trimmed, eventId);
        if (result.error) {
          setError(result.error);
        } else {
          const rolesLabel =
            result.roles && result.roles.length > 0
              ? ` (${result.roles.map((r) => r.replace(/_/g, " ")).join(", ")})`
              : "";
          setMessage(`Checked in: ${result.name ?? "Guest"}${rolesLabel}`);
          setScanCode("");
          router.refresh();
        }
        scanningLockRef.current = false;
      });
    },
    [eventId, router],
  );

  async function startCameraScanner() {
    setError(null);
    setMessage(null);
    setScannerNotice(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function"
    ) {
      setScannerNotice(
        "Camera access is unavailable in this browser. Enter the ticket code manually below.",
      );
      return;
    }

    const BarcodeDetectorApi = (
      window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }
    ).BarcodeDetector;

    if (!BarcodeDetectorApi) {
      setScannerNotice(
        "Camera QR scanning (BarcodeDetector) is not supported in this browser. Enter the ticket code manually below.",
      );
      return;
    }

    try {
      const detector = new BarcodeDetectorApi({ formats: ["qr_code"] });
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setScannerOpen(true);

      // Attach stream on next frame after <video> mounts
      window.requestAnimationFrame(() => {
        const video = videoRef.current;
        if (!video) {
          stopCamera();
          return;
        }
        video.srcObject = stream;
        void video.play().catch(() => undefined);

        const pollFrame = async () => {
          if (!streamRef.current || !videoRef.current) return;
          if (videoRef.current.readyState >= 2 && !scanningLockRef.current) {
            try {
              const barcodes = await detector.detect(videoRef.current);
              const detected = barcodes.find((b) => b.rawValue && b.rawValue.trim())?.rawValue;
              if (detected) {
                scanningLockRef.current = true;
                const clean = detected.trim();
                setScanCode(clean);
                stopCamera();
                submitCheckIn(clean);
                return;
              }
            } catch {
              // Ignore transient frame decode errors and continue scanning
            }
          }
          scanTimerRef.current = window.setTimeout(() => {
            void pollFrame();
          }, 250);
        };

        void pollFrame();
      });
    } catch {
      stopCamera();
      setScannerNotice(
        "Could not start camera (permission denied or no camera available). Enter the ticket code manually below.",
      );
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Tickets Issued</CardDescription>
            <CardTitle className="text-2xl">{tickets.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Checked In</CardDescription>
            <CardTitle className="text-2xl">{checkedIn.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Remaining</CardDescription>
            <CardTitle className="text-2xl">{tickets.length - checkedIn.length}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Check-in</CardTitle>
              <CardDescription>Scan a QR code with your camera or enter a ticket code</CardDescription>
            </div>
            <Button
              type="button"
              variant={scannerOpen ? "secondary" : "outline"}
              size="sm"
              onClick={() => {
                if (scannerOpen) {
                  stopCamera();
                } else {
                  void startCameraScanner();
                }
              }}
            >
              {scannerOpen ? (
                <>
                  <X className="h-4 w-4 mr-1.5" aria-hidden="true" />
                  Stop Camera
                </>
              ) : (
                <>
                  <Camera className="h-4 w-4 mr-1.5" aria-hidden="true" />
                  Scan QR Code
                </>
              )}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {scannerOpen && (
            <div className="rounded-lg border bg-black/95 p-3 space-y-2">
              <div className="relative mx-auto max-w-sm overflow-hidden rounded-md border border-white/20">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="w-full aspect-video object-cover"
                />
              </div>
              <p className="text-xs text-center text-white/80">
                Point your camera at an attendee&apos;s Panelist QR ticket.
              </p>
            </div>
          )}

          {scannerNotice && (
            <p role="status" className="text-xs text-muted-foreground rounded-md border bg-muted/40 px-3 py-2">
              {scannerNotice}
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              placeholder="Enter ticket code (e.g. PNL-...)"
              aria-label="Ticket code"
              value={scanCode}
              onChange={(e) => setScanCode(e.target.value)}
              className="flex-1"
              onKeyDown={(e) => {
                if (e.key === "Enter" && scanCode.trim()) {
                  submitCheckIn(scanCode);
                }
              }}
            />
            <Button
              type="button"
              disabled={isPending || !scanCode.trim()}
              onClick={() => submitCheckIn(scanCode)}
            >
              Check In
            </Button>
          </div>
          {message && <p role="status" className="text-sm text-primary font-medium">{message}</p>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Tickets</CardTitle>
              <CardDescription>{tickets.length} of {totalAccepted} accepted attendees have tickets</CardDescription>
            </div>
            {tickets.length < totalAccepted && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={() => {
                  setError(null);
                  setMessage(null);
                  startTransition(async () => {
                    const result = await bulkIssueTickets(eventId);
                    if (result.error) setError(result.error);
                    else {
                      setMessage(`Issued ${result.count} tickets`);
                      router.refresh();
                    }
                  });
                }}
              >
                Issue All Tickets
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {tickets.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              No tickets issued yet.
            </p>
          ) : (
            <div className="space-y-2">
              {tickets.map((t) => {
                const isQrOpen = expandedTicketId === t.id;
                const attendeeLabel = t.user.name ?? "attendee";
                return (
                  <div key={t.id} className="rounded-md border px-3 py-2.5 text-sm space-y-3 hover:bg-muted/30">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="font-medium">{t.user.name ?? "Unknown"}</span>
                        {(t.roles && t.roles.length > 0 ? t.roles : [t.role]).map((r) => (
                          <Badge key={r} variant="outline" className="capitalize text-xs">
                            {r.replace(/_/g, " ")}
                          </Badge>
                        ))}
                        <code className="text-xs text-muted-foreground break-all">{t.qrCode}</code>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={isQrOpen ? `Hide QR code for ${attendeeLabel}` : `Show QR code for ${attendeeLabel}`}
                          aria-expanded={isQrOpen}
                          onClick={() => setExpandedTicketId(isQrOpen ? null : t.id)}
                        >
                          <QrCode className="h-4 w-4" aria-hidden="true" />
                        </Button>
                        {t.checkedInAt ? (
                          <Badge variant="default" className="text-xs">
                            Checked in {new Date(t.checkedInAt).toLocaleTimeString()}
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="text-xs">Not checked in</Badge>
                        )}
                      </div>
                    </div>
                    {isQrOpen && (
                      <div className="flex flex-col items-center gap-2 border-t pt-3">
                        <QrCodeSvg value={t.qrCode} size={148} label={`Ticket QR code for ${attendeeLabel}`} />
                        <p className="text-xs text-muted-foreground font-mono break-all">{t.qrCode}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
