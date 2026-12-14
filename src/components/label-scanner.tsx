"use client";

import { useEffect, useRef } from 'react';
import { Html5Qrcode, Html5QrcodeScannerState } from 'html5-qrcode';

const QRCODE_REGION_ID = "barcode-scanner-region";

interface LabelScannerProps {
  isCameraActive: boolean;
  onScanSuccess: (decodedText: string) => void;
};

const LabelScanner = ({ isCameraActive, onScanSuccess }: LabelScannerProps) => {
  const scannerRef = useRef<Html5Qrcode | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const scanner = new Html5Qrcode(QRCODE_REGION_ID, { verbose: false });
      scannerRef.current = scanner;

      return () => {
        if (scannerRef.current && scannerRef.current.getState() === Html5QrcodeScannerState.SCANNING) {
          scannerRef.current.stop().catch(err => {
            console.error("Falha ao parar o scanner na desmontagem", err);
          });
        }
      };
    }
    return;
  }, []);

  useEffect(() => {
    const scanner = scannerRef.current;
    if (!scanner) {
      return;
    }

    if (isCameraActive) {
      if (scanner.getState() !== Html5QrcodeScannerState.SCANNING) {
        scanner.start(
          { facingMode: "environment" },
          {
            fps: 10,
            qrbox: (viewfinderWidth, viewfinderHeight) => {
              const edge = Math.min(viewfinderWidth, viewfinderHeight);
              const size = Math.floor(edge * 0.8);
              return { width: size, height: size * 0.4 };
            },
          },
          (decodedText, decodedResult) => {
            onScanSuccess(decodedText);
          },
          (errorMessage) => { 
            /* Ignora erros de leitura */
          }
        ).catch((err) => {
          console.error("Erro ao iniciar o scanner:", err);
        });
      }
    } else {
      if (scanner.getState() === Html5QrcodeScannerState.SCANNING) {
        scanner.stop().catch((err) => {
          console.error("Erro ao parar o scanner:", err);
        });
      }
    }
  }, [isCameraActive, onScanSuccess]);

  return (
    <div className="relative w-full aspect-square bg-muted rounded-lg overflow-hidden flex items-center justify-center">
      <div id={QRCODE_REGION_ID} className="w-full h-full" />
      {!isCameraActive && (
        <div className="absolute inset-0 flex items-center justify-center bg-muted/80">
          <p className="text-muted-foreground">Câmera em pausa</p>
        </div>
      )}
    </div>
  );
};

export { LabelScanner };
