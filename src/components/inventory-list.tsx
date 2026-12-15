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
  Table,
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
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from '@/components/ui/button';
import { Input } from "@/components/ui/input";
import { CheckCircle2, Warehouse, Calendar, AlertTriangle, Trash2, Search } from 'lucide-react';
import { format } from 'date-fns';

type FilterType = 'all' | 'found' | 'idle';

const RENDER_BATCH_SIZE = 100;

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
}

const StatusIndicator = React.memo(function StatusIndicator({ item }: { item: ReferenceItem }) {
  if (item.status === 'idle') {
    return <span className="text-muted-foreground text-sm">Não encontrado</span>;
  }

  const formattedTime = item.scanTimestamp
    ? format(new Date(item.scanTimestamp), "dd/MM/yy HH:mm")
    : null;

  const commonInfo = (
    <div className="text-xs text-muted-foreground ml-1 flex flex-col pl-5">
      <span className="flex items-center gap-1">
        <Warehouse className="h-3 w-3 shrink-0" />
        {item.scanLocation}
      </span>
      {formattedTime && (
        <span className="flex items-center gap-1 tabular-nums">
          <Calendar className="h-3 w-3 shrink-0" />
          {formattedTime}
        </span>
      )}
    </div>
  );

  if (item.status === 'found') {
    return (
      <div className="flex flex-col items-start gap-1.5 text-green-600">
        <div className="flex items-center gap-1.5 font-medium">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Encontrado</span>
        </div>
        {commonInfo}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1.5 text-orange-500">
      <div className="flex items-center gap-1.5 font-medium">
        <AlertTriangle className="h-4 w-4 shrink-0" />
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
      <div className="flex justify-between items-start gap-4">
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
              className="h-9 w-9 rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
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
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 mt-2 text-sm text-muted-foreground">
          {otherHeaders.map((header) => (
            <div key={header} className="flex flex-col">
              <span className="font-medium text-foreground truncate">{header}</span>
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
  onRequestDelete: (item: ReferenceItem) => void;
}

const DesktopTableRow = React.memo(function DesktopTableRow({
  item,
  headers,
  onRequestDelete,
}: DesktopTableRowProps) {
  const rowClass =
    item.status === 'found'
      ? 'bg-emerald-500/[0.07] dark:bg-emerald-400/[0.10] hover:bg-emerald-500/[0.11] dark:hover:bg-emerald-400/[0.14]'
      : item.status === 'off-list-found'
      ? 'bg-orange-500/[0.07] dark:bg-orange-400/[0.10] hover:bg-orange-500/[0.11] dark:hover:bg-orange-400/[0.14]'
      : 'hover:bg-black/[0.025] dark:hover:bg-white/[0.04]';

  return (
    <TableRow className={rowClass}>
      {headers.map((header) => (
        <TableCell key={`${item.id}-${header}`}>{item.data[header] || "-"}</TableCell>
      ))}
      <TableCell>
        <StatusIndicator item={item} />
      </TableCell>
      <TableCell className="text-right">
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
    const matched: ReferenceItem[] = [];

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const statusMatch =
        activeFilter === 'all' ||
        (activeFilter === 'found' && (item.status === 'found' || item.status === 'off-list-found')) ||
        (activeFilter === 'idle' && item.status === 'idle');

      if (!statusMatch) continue;

      if (normalizedTerm) {
        const values = Object.values(item.data);
        let foundInRow = false;
        for (let j = 0; j < values.length; j++) {
          if (String(values[j]).toLowerCase().includes(normalizedTerm)) {
            foundInRow = true;
            break;
          }
        }
        if (!foundInRow) continue;
      }

      matched.push(item);
    }

    matched.sort((a, b) => (b.scanTimestamp || 0) - (a.scanTimestamp || 0));
    return matched;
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
    let count = 0;
    for (let i = 0; i < items.length; i++) {
      if (items[i].status === 'found' || items[i].status === 'off-list-found') count++;
    }
    return count;
  }, [items]);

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
    <div className={inSubmenu ? "flex flex-col gap-3" : "flex w-full flex-col-reverse gap-2 md:w-auto md:flex-row md:items-center"}>
      <div className={inSubmenu ? "relative w-full" : "relative w-full md:w-48"}>
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Pesquisar..."
          value={searchTerm}
          onChange={(e) => onSearchChange(e.target.value)}
          className="h-10 pl-9 w-full"
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="flex rounded-2xl bg-slate-900/[0.06] dark:bg-white/[0.08] p-1 backdrop-blur-md">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onFilterChange('all')}
            className={`h-8 px-3 text-xs sm:text-sm rounded-xl whitespace-nowrap shrink-0 transition-all ${
              activeFilter === 'all'
                ? 'bg-white dark:bg-slate-800 text-foreground shadow-sm hover:bg-white dark:hover:bg-slate-800'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Todos
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onFilterChange('found')}
            className={`h-8 px-3 text-xs sm:text-sm rounded-xl whitespace-nowrap shrink-0 transition-all ${
              activeFilter === 'found'
                ? 'bg-white dark:bg-slate-800 text-foreground shadow-sm hover:bg-white dark:hover:bg-slate-800'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Encontrados
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onFilterChange('idle')}
            className={`h-8 px-3 text-xs sm:text-sm rounded-xl whitespace-nowrap shrink-0 transition-all ${
              activeFilter === 'idle'
                ? 'bg-white dark:bg-slate-800 text-foreground shadow-sm hover:bg-white dark:hover:bg-slate-800'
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

  const listContent = items.length > 0 ? (
    <ScrollArea className={inSubmenu ? "flex-1 min-h-0 w-full pr-2" : "h-[max(60vh,450px)] w-full"}>
      <div className={inSubmenu ? "divide-y" : "md:hidden divide-y"}>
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
        <div className="hidden md:block">
          <Table>
            <TableHeader className="sticky top-0 bg-white/85 dark:bg-slate-900/85 backdrop-blur-xl z-10 border-b border-black/[0.06] dark:border-white/[0.08]">
              <TableRow>
                {headers.map((header) => (
                  <TableHead key={header}>{header}</TableHead>
                ))}
                <TableHead className="min-w-[180px]">Status</TableHead>
                <TableHead className="w-[50px] text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleItems.map((item) => (
                <DesktopTableRow
                  key={item.id}
                  item={item}
                  headers={headers}
                  onRequestDelete={handleRequestDelete}
                />
              ))}
            </TableBody>
          </Table>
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
    </ScrollArea>
  ) : (
    <div className="h-48 text-center flex items-center justify-center">
      <div className="text-muted-foreground text-sm">
        {fileName ? 'Nenhum item para exibir com o filtro selecionado.' : 'Importe um arquivo CSV para começar.'}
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
      <div className="flex flex-col flex-1 min-h-0 gap-4">
        {deleteConfirmDialog}
        <div className="text-xs text-muted-foreground tabular-nums">
          {fileName ? `${foundCount} de ${totalCount} itens encontrados · ${fileName}` : 'Nenhuma lista carregada.'}
        </div>
        {controlsSection}
        {listContent}
      </div>
    );
  }

  return (
    <Card className="shadow-sm md:shadow-md">
      {deleteConfirmDialog}
      <CardHeader className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
        <div className="flex-grow">
          <CardTitle>Registro de Inventário</CardTitle>
          <CardDescription className="tabular-nums">
            {fileName ? `${foundCount} de ${totalCount} itens encontrados.` : 'Nenhuma lista carregada.'}
          </CardDescription>
        </div>
        {controlsSection}
      </CardHeader>
      <CardContent>{listContent}</CardContent>
    </Card>
  );
};

export const ReferenceView = React.memo(ReferenceViewComponent);
