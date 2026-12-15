"use client";

import React, { useEffect, useState, FormEvent } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface ManualAddDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: { lote: string; composto: string; peso: string }) => boolean;
}

export const ManualAddDialog = React.memo(function ManualAddDialog({
  open,
  onOpenChange,
  onSubmit,
}: ManualAddDialogProps) {
  const [lot, setLot] = useState('');
  const [compound, setCompound] = useState('');
  const [weight, setWeight] = useState('');

  useEffect(() => {
    if (!open) {
      setLot('');
      setCompound('');
      setWeight('');
    }
  }, [open]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const succeeded = onSubmit({
      lote: lot,
      composto: compound,
      peso: weight,
    });
    if (succeeded) {
      setLot('');
      setCompound('');
      setWeight('');
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Adicionar Item Manualmente</DialogTitle>
            <DialogDescription>
              Insira os detalhes do item. Clique em salvar quando terminar.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="manual-compound-popup" className="text-right">
                Composto
              </Label>
              <Input
                id="manual-compound-popup"
                value={compound}
                onChange={(e) => setCompound(e.target.value.toUpperCase())}
                placeholder="Ex: S1234"
                className="col-span-3 uppercase"
                autoFocus
              />
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="manual-lot-popup" className="text-right">
                Lote
              </Label>
              <Input
                id="manual-lot-popup"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={lot}
                onChange={(e) => setLot(e.target.value)}
                placeholder="Ex: 123456"
                className="col-span-3 tabular-nums"
              />
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="manual-weight-popup" className="text-right">
                Peso
              </Label>
              <Input
                id="manual-weight-popup"
                type="text"
                inputMode="decimal"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                placeholder="Ex: 25.5"
                className="col-span-3 tabular-nums"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="submit"
              disabled={!lot.trim() || !compound.trim()}
              className="min-h-[44px]"
            >
              Salvar Item
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
});

interface OffListLotDialogProps {
  pendingLot: string | null;
  selectedLocation: string;
  onConfirm: (lot: string, compound: string, weight: string) => boolean;
  onCancel: () => void;
}

export const OffListLotDialog = React.memo(function OffListLotDialog({
  pendingLot,
  selectedLocation,
  onConfirm,
  onCancel,
}: OffListLotDialogProps) {
  const [compound, setCompound] = useState('');
  const [weight, setWeight] = useState('');

  useEffect(() => {
    setCompound('');
    setWeight('');
  }, [pendingLot]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!pendingLot) return;
    const succeeded = onConfirm(pendingLot, compound, weight);
    if (succeeded) {
      setCompound('');
      setWeight('');
    }
  };

  return (
    <Dialog
      open={!!pendingLot}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <DialogContent className="sm:max-w-[425px]">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Lote não encontrado na base</DialogTitle>
            <DialogDescription>
              O lote <strong className="tabular-nums text-foreground">{pendingLot}</strong> não existe na lista base. Informe o nome do composto e o peso para registrá-lo em{' '}
              <strong className="text-foreground">{selectedLocation}</strong>.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="offlist-lot-popup" className="text-right">
                Lote
              </Label>
              <Input
                id="offlist-lot-popup"
                value={pendingLot ?? ''}
                readOnly
                className="col-span-3 bg-muted tabular-nums"
              />
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="offlist-compound-popup" className="text-right">
                Composto
              </Label>
              <Input
                id="offlist-compound-popup"
                value={compound}
                onChange={(e) => setCompound(e.target.value.toUpperCase())}
                placeholder="Ex: S1234"
                className="col-span-3 uppercase"
                autoFocus
                required
              />
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="offlist-weight-popup" className="text-right">
                Peso
              </Label>
              <Input
                id="offlist-weight-popup"
                type="text"
                inputMode="decimal"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                placeholder="Ex: 25,5"
                className="col-span-3 tabular-nums"
                required
              />
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              className="min-h-[44px]"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={!compound.trim() || !weight.trim()}
              className="min-h-[44px]"
            >
              Salvar Lote
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
});
