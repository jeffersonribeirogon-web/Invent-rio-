"use client";

import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeScannerState } from 'html5-qrcode';
import { VideoOff } from 'lucide-react';

const QRCODE_REGION_ID = "barcode-scanner-region";

interface LabelScannerProps {
  isCameraActive: boolean;
  onScanSuccess: (decodedText: string) => void;
  onCameraError?: (message: string) => void;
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
    <div className="relative w-full aspect-square bg-muted rounded-lg overflow-hidden flex items-center justify-center">
      <div id={QRCODE_REGION_ID} className="w-full h-full" />
      {!isCameraActive && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center bg-muted/85">
          <VideoOff className="h-6 w-6 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            {cameraError || 'Câmera em pausa'}
          </p>
        </div>
      )}
    </div>
  );
};

export const LabelScanner = React.memo(LabelScannerComponent);
