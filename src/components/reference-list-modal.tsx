
"use client";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import type { ReferenceData } from "@/lib/types";

interface ReferenceListModalProps {
  isOpen: boolean;
  onClose: () => void;
  referenceData: ReferenceData | null;
}

export function ReferenceListModal({ isOpen, onClose, referenceData }: ReferenceListModalProps) {
  if (!isOpen) return null;

  const { fileName = "Lista de Referência", headers = [], rows = [] } = referenceData || {};
  const tableRows = Array.isArray(rows) ? rows.map(r => Object.values(r)) : [];


  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Visualizador de Lista de Referência</DialogTitle>
          <DialogDescription>
            Conteúdo do arquivo: <strong>{fileName}</strong>
          </DialogDescription>
        </DialogHeader>
        
        <div className="flex-grow relative">
          <ScrollArea className="h-full w-full absolute">
             {tableRows.length > 0 ? (
                <Table>
                    <TableHeader className="sticky top-0 bg-background z-10">
                        <TableRow>
                        {headers.map((header, index) => (
                            <TableHead key={index}>{header}</TableHead>
                        ))}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {tableRows.map((row, rowIndex) => (
                        <TableRow key={rowIndex}>
                            {row.map((cell, cellIndex) => (
                            <TableCell key={cellIndex}>{cell}</TableCell>
                            ))}
                        </TableRow>
                        ))}
                    </TableBody>
                </Table>
             ) : (
                <div className="flex items-center justify-center h-full text-muted-foreground">
                    Nenhum dado para exibir.
                </div>
             )}
          </ScrollArea>
        </div>

        <DialogClose asChild>
          <Button type="button" variant="secondary" onClick={onClose} className="mt-4">
            Fechar
          </Button>
        </DialogClose>
        <DialogClose className="absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none data-[state=open]:bg-accent data-[state=open]:text-muted-foreground">
            <X className="h-4 w-4" />
            <span className="sr-only">Close</span>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}
