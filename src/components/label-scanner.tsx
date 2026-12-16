"use client";

import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeScannerState } from 'html5-qrcode';
import { VideoOff } from 'lucide-react';

import { cn } from '@/lib/utils';

const QRCODE_REGION_ID = "barcode-scanner-region";

interface LabelScannerProps {
  isCameraActive: boolean;
  onScanSuccess: (decodedText: string) => void;
  onCameraError?: (message: string) => void;
  className?: string;
}

function getCameraErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? `${err.name} ${err.message}` : String(err);
  if (raw.includes('NotAllowedError') || raw.includes('Permission denied')) {
    return 'Permissão da câmera negada. Autorize o acesso à câmera nas configurações do navegador para escanear.';
  }
  if (raw.includes('NotFoundError') || raw.includes('DevicesNotFoundError')) {
    return 'Nenhuma câmera foi encontrada neste dispositivo.';
  }
  if (raw.includes('NotReadableError') || raw.includes('TrackStartError')) {
    return 'A câmera está sendo usada por outro aplicativo no momento.';
  }
  if (raw.includes('OverconstrainedError')) {
    return 'Não foi possível iniciar a câmera traseira neste dispositivo.';
  }
  return 'Não foi possível acessar a câmera. Verifique as permissões do navegador.';
}

const SCAN_CONFIG = {
  fps: 15,
  qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
    const edge = Math.min(viewfinderWidth, viewfinderHeight);
    const size = Math.floor(edge * 0.8);
    return { width: size, height: Math.max(80, Math.floor(size * 0.4)) };
  },
};

const LabelScannerComponent = ({
  isCameraActive,
  onScanSuccess,
  onCameraError,
  className,
}: LabelScannerProps) => {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const transitionChainRef = useRef<Promise<void>>(Promise.resolve());
  const mountedRef = useRef(true);
  const desiredActiveRef = useRef(isCameraActive);
  const onScanSuccessRef = useRef(onScanSuccess);
  const onCameraErrorRef = useRef(onCameraError);
  const [cameraError, setCameraError] = useState<string | null>(null);

  onScanSuccessRef.current = onScanSuccess;
  onCameraErrorRef.current = onCameraError;
  desiredActiveRef.current = isCameraActive;

  useEffect(() => {
    mountedRef.current = true;
    if (typeof window !== 'undefined') {
      scannerRef.current = new Html5Qrcode(QRCODE_REGION_ID, { verbose: false });
    }

    return () => {
      mountedRef.current = false;
      desiredActiveRef.current = false;
      const scanner = scannerRef.current;
      scannerRef.current = null;
      if (scanner) {
        transitionChainRef.current = transitionChainRef.current.then(async () => {
          try {
            if (scanner.getState() === Html5QrcodeScannerState.SCANNING) {
              await scanner.stop();
            }
          } catch (err) {
            console.error("Falha ao parar o scanner na desmontagem", err);
          }
        });
      }
    };
  }, []);

  useEffect(() => {
    const scanner = scannerRef.current;
    if (!scanner) return;

    const runTransition = async () => {
      if (!mountedRef.current || scannerRef.current !== scanner) return;

      if (!desiredActiveRef.current) {
        if (scanner.getState() === Html5QrcodeScannerState.SCANNING) {
          try {
            await scanner.stop();
          } catch (err) {
            console.error("Erro ao parar o scanner:", err);
          }
        }
        return;
      }

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        const message = 'Este navegador ou contexto não oferece suporte ao acesso à câmera.';
        console.error("Erro ao iniciar o scanner: navigator.mediaDevices.getUserMedia indisponível.");
        setCameraError(message);
        onCameraErrorRef.current?.(message);
        return;
      }

      setCameraError(null);

      if (scanner.getState() === Html5QrcodeScannerState.SCANNING) {
        return;
      }

      const onDecoded = (decodedText: string) => {
        onScanSuccessRef.current(decodedText);
      };

      const onFrameMiss = () => {
        /* Ignora frames sem código detectado */
      };

      try {
        await scanner.start({ facingMode: "environment" }, SCAN_CONFIG, onDecoded, onFrameMiss);
      } catch (err) {
        if (!mountedRef.current) return;
        const raw = err instanceof Error ? `${err.name} ${err.message}` : String(err);
        if (raw.includes('OverconstrainedError')) {
          try {
            await scanner.start({ facingMode: "user" }, SCAN_CONFIG, onDecoded, onFrameMiss);
          } catch (fallbackErr) {
            if (!mountedRef.current) return;
            console.error("Erro ao iniciar o scanner (fallback):", fallbackErr);
            const fallbackMessage = getCameraErrorMessage(fallbackErr);
            setCameraError(fallbackMessage);
            onCameraErrorRef.current?.(fallbackMessage);
            return;
          }
        } else {
          console.error("Erro ao iniciar o scanner:", err);
          const message = getCameraErrorMessage(err);
          setCameraError(message);
          onCameraErrorRef.current?.(message);
          return;
        }
      }

      // If deactivated while start() was resolving, immediately stop to stay in sync.
      if ((!mountedRef.current || !desiredActiveRef.current) && scanner.getState() === Html5QrcodeScannerState.SCANNING) {
        try {
          await scanner.stop();
        } catch (stopErr) {
          console.error("Erro ao sincronizar parada do scanner:", stopErr);
        }
      }
    };

    transitionChainRef.current = transitionChainRef.current
      .then(runTransition)
      .catch((err) => {
        console.error("Erro inesperado na fila do scanner:", err);
      });
  }, [isCameraActive]);

  return (
    <div
      className={cn(
        "relative w-full aspect-square rounded-2xl overflow-hidden flex items-center justify-center bg-zinc-950/90 border border-white/80 dark:border-white/15 shadow-inner",
        className
      )}
    >
      <div id={QRCODE_REGION_ID} className="w-full h-full" />
      {isCameraActive && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-6 flex items-center justify-center"
        >
          <div className="relative w-4/5 h-2/5 drop-shadow-[0_0_8px_rgba(255,255,255,0.45)]">
            <span className="absolute top-0 left-0 h-5 w-5 border-t-2 border-l-2 border-white/90 rounded-tl-lg" />
            <span className="absolute top-0 right-0 h-5 w-5 border-t-2 border-r-2 border-white/90 rounded-tr-lg" />
            <span className="absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2 border-white/90 rounded-bl-lg" />
            <span className="absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-white/90 rounded-br-lg" />
          </div>
        </div>
      )}
      {!isCameraActive && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-5 text-center bg-white/75 dark:bg-zinc-900/75 backdrop-blur-2xl">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl ios-glass-focus">
            <VideoOff className="h-5 w-5 text-muted-foreground" />
          </div>
          <p className="text-sm font-medium text-muted-foreground max-w-[240px]">
            {cameraError || 'Câmera em pausa'}
          </p>
        </div>
      )}
    </div>
  );
};

export const LabelScanner = React.memo(LabelScannerComponent);
