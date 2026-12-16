"use client";

import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { ReferenceItem } from '@/lib/types';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from '@/components/ui/button';
import { Input } from "@/components/ui/input";
import { CheckCircle2, Warehouse, Calendar, AlertTriangle, Trash2, Search } from 'lucide-react';

type FilterType = 'all' | 'found' | 'idle';

const RENDER_BATCH_SIZE = 100;

const ptBrDateTimeFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

function formatScanTime(timestamp?: number): string | null {
  if (!timestamp) return null;
  return ptBrDateTimeFormatter.format(new Date(timestamp));
}

interface ReferenceViewProps {
  fileName: string | null;
  headers: string[];
  items: ReferenceItem[];
  activeFilter: FilterType;
  onFilterChange: (filter: FilterType) => void;
  lotColumn: string | null;
  onDeleteItem: (itemId: string) => void;
  searchTerm: string;
  onSearchChange: (term: string) => void;
  inSubmenu?: boolean;
  foundCount?: number;
}

const StatusIndicator = React.memo(function StatusIndicator({ item }: { item: ReferenceItem }) {
  if (item.status === 'idle') {
    return <span className="text-muted-foreground text-xs sm:text-sm whitespace-nowrap">Não encontrado</span>;
  }

  const formattedTime = formatScanTime(item.scanTimestamp);

  const commonInfo = (
    <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-2.5 gap-y-0.5 pl-5">
      {item.scanLocation && (
        <span className="flex items-center gap-1 whitespace-nowrap">
          <Warehouse className="h-3 w-3 shrink-0" />
          {item.scanLocation}
        </span>
      )}
      {formattedTime && (
        <span className="flex items-center gap-1 tabular-nums whitespace-nowrap">
          <Calendar className="h-3 w-3 shrink-0" />
          {formattedTime}
        </span>
      )}
    </div>
  );

  if (item.status === 'found') {
    return (
      <div className="flex flex-col items-start gap-0.5 text-emerald-600 dark:text-emerald-400">
        <div className="flex items-center gap-1.5 text-xs sm:text-sm font-medium whitespace-nowrap">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>Encontrado</span>
        </div>
        {commonInfo}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-0.5 text-orange-600 dark:text-orange-400">
      <div className="flex items-center gap-1.5 text-xs sm:text-sm font-medium whitespace-nowrap">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        <span>Fora do Coin Mix</span>
      </div>
      {commonInfo}
    </div>
  );
});

interface ItemCardProps {
  item: ReferenceItem;
  mainHeader: string | null;
  otherHeaders: string[];
  onRequestDelete: (item: ReferenceItem) => void;
}

const ItemCard = React.memo(function ItemCard({
  item,
  mainHeader,
  otherHeaders,
  onRequestDelete,
}: ItemCardProps) {
  const rowColorClass =
    item.status === 'found'
      ? 'bg-emerald-500/[0.08] dark:bg-emerald-400/[0.10]'
      : item.status === 'off-list-found'
      ? 'bg-orange-500/[0.08] dark:bg-orange-400/[0.10]'
      : 'hover:bg-white/40 dark:hover:bg-white/[0.03]';

  return (
    <div className={`border-b border-black/[0.06] dark:border-white/[0.08] py-3.5 px-3 rounded-xl transition-colors ${rowColorClass}`}>
      <div className="flex justify-between items-start gap-3">
        <div className="font-semibold text-base break-all tabular-nums tracking-tight">
          {mainHeader ? item.data[mainHeader] || "N/A" : item.id}
        </div>
        <div className="flex-shrink-0 text-right flex items-center gap-1">
          <StatusIndicator item={item} />
          {item.status !== 'idle' && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onRequestDelete(item)}
              className="h-9 w-9 rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive shrink-0"
              title={
                item.status === 'off-list-found'
                  ? 'Apagar lote fora da lista'
                  : 'Voltar lote para não encontrado'
              }
              aria-label={
                item.status === 'off-list-found'
                  ? `Apagar lote ${item.lotNumber ?? item.id}`
                  : `Voltar lote ${item.lotNumber ?? item.id} para não encontrado`
              }
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
      {otherHeaders.length > 0 && (
        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 mt-2 text-sm text-muted-foreground">
          {otherHeaders.map((header) => (
            <div key={header} className="flex flex-col min-w-0">
              <span className="font-medium text-xs text-foreground truncate">{header}</span>
              <span className="truncate">{item.data[header] || "-"}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

interface DesktopTableRowProps {
  item: ReferenceItem;
  headers: string[];
  lotColumn: string | null;
  onRequestDelete: (item: ReferenceItem) => void;
}

const DesktopTableRow = React.memo(function DesktopTableRow({
  item,
  headers,
  lotColumn,
  onRequestDelete,
}: DesktopTableRowProps) {
  const rowClass =
    item.status === 'found'
      ? 'bg-emerald-500/[0.07] dark:bg-emerald-400/[0.10] hover:bg-emerald-500/[0.12] dark:hover:bg-emerald-400/[0.15]'
      : item.status === 'off-list-found'
      ? 'bg-orange-500/[0.07] dark:bg-orange-400/[0.10] hover:bg-orange-500/[0.12] dark:hover:bg-orange-400/[0.15]'
      : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.04]';

  return (
    <TableRow className={`${rowClass} border-black/[0.06] dark:border-white/[0.08]`}>
      {headers.map((header, idx) => {
        const isLot = header === lotColumn || idx === 0;
        return (
          <TableCell
            key={`${item.id}-${header}`}
            className={`py-2.5 px-3.5 whitespace-nowrap ${isLot ? 'font-medium tabular-nums' : 'tabular-nums'}`}
          >
            {item.data[header] || "-"}
          </TableCell>
        );
      })}
      <TableCell className="py-2.5 px-3.5">
        <StatusIndicator item={item} />
      </TableCell>
      <TableCell className="py-2.5 px-3.5 text-right w-[64px]">
        {item.status !== 'idle' && (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onRequestDelete(item)}
            className="h-8 w-8 rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            title={
              item.status === 'off-list-found'
                ? 'Apagar lote fora da lista'
                : 'Voltar lote para não encontrado'
            }
            aria-label={
              item.status === 'off-list-found'
                ? `Apagar lote ${item.lotNumber ?? item.id}`
                : `Voltar lote ${item.lotNumber ?? item.id} para não encontrado`
            }
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        )}
      </TableCell>
    </TableRow>
  );
});

const ReferenceViewComponent = ({
  fileName,
  headers,
  items,
  activeFilter,
  onFilterChange,
  lotColumn,
  onDeleteItem,
  searchTerm,
  onSearchChange,
  inSubmenu = false,
  foundCount: foundCountProp,
}: ReferenceViewProps) => {
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [visibleLimit, setVisibleLimit] = useState(RENDER_BATCH_SIZE);
  const [pendingDeleteItem, setPendingDeleteItem] = useState<ReferenceItem | null>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const { mainHeader, otherHeaders } = useMemo(() => {
    const resolvedMain =
      lotColumn && headers.includes(lotColumn)
        ? lotColumn
        : headers.length > 0
        ? headers[0]
        : null;
    const resolvedOthers = resolvedMain ? headers.filter((h) => h !== resolvedMain) : headers;
    return { mainHeader: resolvedMain, otherHeaders: resolvedOthers };
  }, [headers, lotColumn]);

  const filteredItems = useMemo(() => {
    const normalizedTerm = deferredSearchTerm.trim().toLowerCase();
    const scanned: ReferenceItem[] = [];
    const unscanned: ReferenceItem[] = [];

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const isItemFound = item.status === 'found' || item.status === 'off-list-found';
      if (activeFilter === 'found' && !isItemFound) continue;
      if (activeFilter === 'idle' && item.status !== 'idle') continue;

      if (normalizedTerm) {
        let foundInRow = false;
        const data = item.data;
        for (const key in data) {
          if (Object.prototype.hasOwnProperty.call(data, key)) {
            const val = data[key];
            if (val && String(val).toLowerCase().includes(normalizedTerm)) {
              foundInRow = true;
              break;
            }
          }
        }
        if (!foundInRow) continue;
      }

      if (item.scanTimestamp) {
        scanned.push(item);
      } else {
        unscanned.push(item);
      }
    }

    if (scanned.length > 1) {
      scanned.sort((a, b) => (b.scanTimestamp || 0) - (a.scanTimestamp || 0));
    }

    return unscanned.length === 0
      ? scanned
      : scanned.length === 0
      ? unscanned
      : scanned.concat(unscanned);
  }, [items, activeFilter, deferredSearchTerm]);

  useEffect(() => {
    setVisibleLimit(RENDER_BATCH_SIZE);
  }, [activeFilter, deferredSearchTerm, fileName]);

  const visibleItems = useMemo(
    () => (filteredItems.length > visibleLimit ? filteredItems.slice(0, visibleLimit) : filteredItems),
    [filteredItems, visibleLimit]
  );

  const hasMoreItems = filteredItems.length > visibleLimit;

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMoreItems) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleLimit((prev) => prev + RENDER_BATCH_SIZE);
        }
      },
      { rootMargin: '240px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMoreItems]);

  const foundCount = useMemo(() => {
    if (typeof foundCountProp === 'number') return foundCountProp;
    let count = 0;
    for (let i = 0; i < items.length; i++) {
      if (items[i].status === 'found' || items[i].status === 'off-list-found') count++;
    }
    return count;
  }, [items, foundCountProp]);

  const totalCount = items.length;

  const handleRequestDelete = useCallback((item: ReferenceItem) => {
    setPendingDeleteItem(item);
  }, []);

  const handleConfirmDelete = useCallback(() => {
    if (!pendingDeleteItem) return;
    onDeleteItem(pendingDeleteItem.id);
    setPendingDeleteItem(null);
  }, [pendingDeleteItem, onDeleteItem]);

  const controlsSection = (
    <div
      className={
        inSubmenu
          ? "flex flex-col gap-3"
          : "flex flex-wrap items-center justify-between gap-2.5 w-full xl:w-auto xl:justify-end"
      }
    >
      <div className={inSubmenu ? "relative w-full" : "relative w-full sm:w-56 xl:w-52"}>
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
        <Input
          placeholder="Pesquisar..."
          value={searchTerm}
          onChange={(e) => onSearchChange(e.target.value)}
          className="h-9 pl-9 w-full"
        />
      </div>
      <div className="flex items-center justify-between gap-2.5 w-full sm:w-auto">
        <div className="flex rounded-2xl bg-black/[0.06] dark:bg-white/[0.08] p-1 border border-white/60 dark:border-white/[0.1] overflow-x-auto max-w-full">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onFilterChange('all')}
            className={`h-7 px-3 text-xs rounded-xl whitespace-nowrap shrink-0 transition-colors ${
              activeFilter === 'all'
                ? 'bg-white/90 dark:bg-white/[0.18] border border-white/90 dark:border-white/25 text-foreground shadow-sm hover:bg-white/95 dark:hover:bg-white/[0.22]'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Todos
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onFilterChange('found')}
            className={`h-7 px-3 text-xs rounded-xl whitespace-nowrap shrink-0 transition-colors ${
              activeFilter === 'found'
                ? 'bg-white/90 dark:bg-white/[0.18] border border-white/90 dark:border-white/25 text-foreground shadow-sm hover:bg-white/95 dark:hover:bg-white/[0.22]'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Encontrados
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onFilterChange('idle')}
            className={`h-7 px-3 text-xs rounded-xl whitespace-nowrap shrink-0 transition-colors ${
              activeFilter === 'idle'
                ? 'bg-white/90 dark:bg-white/[0.18] border border-white/90 dark:border-white/25 text-foreground shadow-sm hover:bg-white/95 dark:hover:bg-white/[0.22]'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Não encontrados
          </Button>
        </div>
        <span className="text-xs font-medium text-muted-foreground tabular-nums whitespace-nowrap shrink-0">
          {filteredItems.length} {filteredItems.length === 1 ? 'item' : 'itens'}
        </span>
      </div>
    </div>
  );

  const listContent =
    items.length > 0 ? (
      <div
        className={
          inSubmenu
            ? "flex-1 min-h-0 w-full overflow-y-auto glass-scroll pr-1"
            : "flex-1 min-h-[300px] w-full overflow-auto glass-scroll rounded-2xl border border-black/[0.06] dark:border-white/[0.08]"
        }
      >
        <div className={inSubmenu ? "divide-y divide-black/[0.05] dark:divide-white/[0.06]" : "md:hidden divide-y divide-black/[0.05] dark:divide-white/[0.06]"}>
          {visibleItems.length > 0 ? (
            visibleItems.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                mainHeader={mainHeader}
                otherHeaders={otherHeaders}
                onRequestDelete={handleRequestDelete}
              />
            ))
          ) : (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Nenhum item para exibir com o filtro selecionado.
            </div>
          )}
        </div>

        {!inSubmenu && (
          <div className="hidden md:block w-full">
            <table className="w-full caption-bottom text-sm">
              <TableHeader className="sticky top-0 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md z-10 border-b border-black/[0.08] dark:border-white/[0.1]">
                <TableRow className="hover:bg-transparent">
                  {headers.map((header) => (
                    <TableHead key={header} className="h-10 px-3.5 text-xs font-semibold whitespace-nowrap">
                      {header}
                    </TableHead>
                  ))}
                  <TableHead className="h-10 px-3.5 text-xs font-semibold min-w-[175px] whitespace-nowrap">
                    Status
                  </TableHead>
                  <TableHead className="h-10 px-3.5 text-xs font-semibold w-[64px] text-right whitespace-nowrap">
                    Ações
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleItems.length > 0 ? (
                  visibleItems.map((item) => (
                    <DesktopTableRow
                      key={item.id}
                      item={item}
                      headers={headers}
                      lotColumn={lotColumn}
                      onRequestDelete={handleRequestDelete}
                    />
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={headers.length + 2} className="h-32 text-center text-sm text-muted-foreground">
                      Nenhum item para exibir com o filtro selecionado.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </table>
          </div>
        )}

        {hasMoreItems && (
          <div ref={sentinelRef} className="py-4 flex justify-center">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setVisibleLimit((prev) => prev + RENDER_BATCH_SIZE)}
              className="min-h-[40px]"
            >
              Mostrar mais ({filteredItems.length - visibleItems.length} restantes)
            </Button>
          </div>
        )}
      </div>
    ) : (
      <div className="flex-1 min-h-[220px] text-center flex items-center justify-center rounded-2xl border border-dashed border-black/[0.1] dark:border-white/[0.12] p-6">
        <div className="text-muted-foreground text-sm max-w-sm">
          {fileName
            ? 'Nenhum item para exibir com o filtro selecionado.'
            : 'Importe um arquivo CSV ou Excel na barra lateral para começar a conferência.'}
        </div>
      </div>
    );

  const isOffListPendingDelete = pendingDeleteItem?.status === 'off-list-found';
  const pendingDeleteLabel = pendingDeleteItem?.lotNumber || pendingDeleteItem?.id || '';

  const deleteConfirmDialog = (
    <AlertDialog
      open={!!pendingDeleteItem}
      onOpenChange={(open) => {
        if (!open) setPendingDeleteItem(null);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {isOffListPendingDelete
              ? 'Apagar lote fora da lista?'
              : 'Voltar lote para não encontrado?'}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {isOffListPendingDelete
              ? `O lote "${pendingDeleteLabel}" foi lido fora da lista base e será apagado inteiramente.`
              : `O registro do lote "${pendingDeleteLabel}" continuará na lista e voltará ao status de não encontrado.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={handleConfirmDelete}>
            {isOffListPendingDelete ? 'Apagar' : 'Confirmar'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  if (inSubmenu) {
    return (
      <div className="flex flex-col flex-1 min-h-0 gap-3.5">
        {deleteConfirmDialog}
        <div className="text-xs text-muted-foreground tabular-nums truncate">
          {fileName ? `${foundCount} de ${totalCount} itens encontrados · ${fileName}` : 'Nenhuma lista carregada.'}
        </div>
        {controlsSection}
        {listContent}
      </div>
    );
  }

  return (
    <Card className="flex-1 min-h-0 flex flex-col">
      {deleteConfirmDialog}
      <CardHeader className="pb-4 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3.5 shrink-0">
        <div className="min-w-0">
          <CardTitle className="text-lg lg:text-xl">Registro de Inventário</CardTitle>
          <CardDescription className="tabular-nums truncate mt-0.5">
            {fileName
              ? `${foundCount} de ${totalCount} itens encontrados · ${fileName}`
              : 'Nenhuma lista carregada.'}
          </CardDescription>
        </div>
        {controlsSection}
      </CardHeader>
      <CardContent className="flex-1 min-h-0 flex flex-col pt-0 pb-5">
        {listContent}
      </CardContent>
    </Card>
  );
};

export const ReferenceView = React.memo(ReferenceViewComponent);
