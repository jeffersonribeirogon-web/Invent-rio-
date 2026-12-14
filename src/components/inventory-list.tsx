
"use client";

import React, { useMemo } from 'react';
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Button } from '@/components/ui/button';
import { Input } from "@/components/ui/input";
import { CheckCircle2, Warehouse, Calendar, AlertTriangle, Trash2, Search } from 'lucide-react';
import { format } from 'date-fns';

type FilterType = 'all' | 'found' | 'idle';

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

const StatusIndicator = ({ item }: { item: ReferenceItem }) => {
  const commonInfo = (
    <div className="text-xs text-muted-foreground ml-1 flex flex-col pl-5">
        <span className="flex items-center gap-1"><Warehouse className="h-3 w-3" />{item.scanLocation}</span>
        {item.scanTimestamp && <span className="flex items-center gap-1"><Calendar className="h-3 w-3" />{format(new Date(item.scanTimestamp), "dd/MM/yy HH:mm")}</span>}
    </div>
  );

  if (item.status === 'found') {
    return (
      <div className="flex flex-col items-start gap-1.5 text-green-600">
        <div className="flex items-center gap-1.5 font-medium">
          <CheckCircle2 className="h-4 w-4" /> 
          <span>Encontrado</span>
        </div>
        {commonInfo}
      </div>
    );
  }
  
  if (item.status === 'off-list-found') {
    return (
      <div className="flex flex-col items-start gap-1.5 text-orange-500">
        <div className="flex items-center gap-1.5 font-medium">
          <AlertTriangle className="h-4 w-4" /> 
          <span>Fora do Coin Mix</span>
        </div>
        {commonInfo}
      </div>
    );
  }
  
  return <span className="text-muted-foreground text-sm">Pendente</span>;
}

const ItemCardComponent = ({ item, headers, lotColumn, onDeleteItem }: { item: ReferenceItem, headers: string[], lotColumn: string | null, onDeleteItem: (itemId: string) => void }) => {
  const mainHeader = lotColumn && headers.includes(lotColumn) ? lotColumn : (headers.length > 0 ? headers[0] : null);
  const otherHeaders = mainHeader ? headers.filter(h => h !== mainHeader) : headers;

  const rowColorClass = item.status === 'found' ? 'bg-green-50/50 dark:bg-green-900/20' 
                      : item.status === 'off-list-found' ? 'bg-orange-50/50 dark:bg-orange-900/20' 
                      : '';

  return (
    <div className={`border-b py-4 px-2 ${rowColorClass}`}>
      <div className="flex justify-between items-start gap-4">
        <div className="font-bold text-base break-all">{mainHeader ? item.data[mainHeader] || "N/A" : item.id}</div>
        <div className="flex-shrink-0 text-right flex items-center gap-1">
          <StatusIndicator item={item} />
           {item.status !== 'idle' && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Tem certeza?</AlertDialogTitle>
                  <AlertDialogDescription>
                    {item.status === 'off-list-found'
                      ? `Isso removerá permanentemente o item de lote "${item.lotNumber}" que foi adicionado fora da lista.`
                      : `Isso reverterá o status do item de lote "${item.lotNumber}" para "Pendente".`}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction onClick={() => onDeleteItem(item.id)}>Confirmar</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      </div>
      {otherHeaders.length > 0 && (
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 mt-2 text-sm text-muted-foreground">
          {otherHeaders.map(header => (
            <div key={header} className="flex flex-col">
              <span className="font-medium text-foreground truncate">{header}</span>
              <span className="truncate">{item.data[header] || "-"}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
};
const ItemCard = React.memo(ItemCardComponent);


const ReferenceViewComponent = ({ fileName, headers, items, activeFilter, onFilterChange, lotColumn, onDeleteItem, searchTerm, onSearchChange, inSubmenu = false }: ReferenceViewProps) => {
  
  const filteredItems = useMemo(() => {
    return items.filter(item => {
      const statusMatch = (activeFilter === 'all') ||
                          (activeFilter === 'found' && (item.status === 'found' || item.status === 'off-list-found')) ||
                          (activeFilter === 'idle' && item.status === 'idle');

      if (!statusMatch) {
        return false;
      }

      if (searchTerm) {
        const term = searchTerm.toLowerCase();
        return Object.values(item.data).some(value => 
          String(value).toLowerCase().includes(term)
        );
      }
      
      return true;
    }).sort((a, b) => (b.scanTimestamp || 0) - (a.scanTimestamp || 0));
  }, [items, activeFilter, searchTerm]);

  const foundCount = useMemo(() => items.filter(item => item.status === 'found' || item.status === 'off-list-found').length, [items]);
  const totalCount = items.length;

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
        <div className="flex rounded-md bg-muted p-1">
          <Button variant={activeFilter === 'all' ? 'default' : 'ghost'} size="sm" onClick={() => onFilterChange('all')} className="h-8 px-2.5 text-xs sm:text-sm whitespace-nowrap shrink-0">Todos</Button>
          <Button variant={activeFilter === 'found' ? 'default' : 'ghost'} size="sm" onClick={() => onFilterChange('found')} className="h-8 px-2.5 text-xs sm:text-sm whitespace-nowrap shrink-0">Encontrados</Button>
          <Button variant={activeFilter === 'idle' ? 'default' : 'ghost'} size="sm" onClick={() => onFilterChange('idle')} className="h-8 px-2.5 text-xs sm:text-sm whitespace-nowrap shrink-0">Pendentes</Button>
        </div>
        <span className="text-xs font-medium text-muted-foreground tabular-nums whitespace-nowrap shrink-0">
          {filteredItems.length} {filteredItems.length === 1 ? 'item' : 'itens'}
        </span>
      </div>
    </div>
  );

  const listContent = items.length > 0 ? (
    <ScrollArea className={inSubmenu ? "flex-1 min-h-0 w-full pr-2" : "h-[max(60vh,450px)] w-full"}>
      {/* Card view (used on mobile and inside tablet/mobile submenu drawer) */}
      <div className={inSubmenu ? "divide-y" : "md:hidden divide-y"}>
        {filteredItems.length > 0 ? (
          filteredItems.map(item => (
            <ItemCard key={item.id} item={item} headers={headers} lotColumn={lotColumn} onDeleteItem={onDeleteItem} />
          ))
        ) : (
          <div className="py-12 text-center text-sm text-muted-foreground">
            Nenhum item para exibir com o filtro selecionado.
          </div>
        )}
      </div>

      {/* Desktop table view */}
      {!inSubmenu && (
        <div className="hidden md:block">
          <Table>
            <TableHeader className="sticky top-0 bg-card z-10">
              <TableRow>
                {headers.map(header => <TableHead key={header}>{header}</TableHead>)}
                <TableHead className="min-w-[180px]">Status</TableHead>
                <TableHead className="w-[50px] text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredItems.map((item) => (
                <TableRow key={item.id} className={item.status === 'found' ? 'bg-green-50/50 dark:bg-green-900/20 hover:bg-green-50 dark:hover:bg-green-900/30' : item.status === 'off-list-found' ? 'bg-orange-50/50 dark:bg-orange-900/20 hover:bg-orange-50 dark:hover:bg-orange-900/30' : ''}>
                  {headers.map(header => <TableCell key={`${item.id}-${header}`}>{item.data[header] || "-"}</TableCell>)}
                  <TableCell><StatusIndicator item={item} /></TableCell>
                  <TableCell className="text-right">
                    {item.status !== 'idle' && (
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Tem certeza?</AlertDialogTitle>
                            <AlertDialogDescription>
                              {item.status === 'off-list-found'
                                ? `Isso removerá permanentemente o item de lote "${item.lotNumber}" que foi adicionado fora da lista.`
                                : `Isso reverterá o status do item de lote "${item.lotNumber}" para "Pendente".`}
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction onClick={() => onDeleteItem(item.id)}>Confirmar</AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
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

  if (inSubmenu) {
    return (
      <div className="flex flex-col flex-1 min-h-0 gap-4">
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
      <CardHeader className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
        <div className="flex-grow">
          <CardTitle>Registro de Inventário</CardTitle>
          <CardDescription className="tabular-nums">
            {fileName ? `${foundCount} de ${totalCount} itens encontrados.` : 'Nenhuma lista carregada.'}
          </CardDescription>
        </div>
        {controlsSection}
      </CardHeader>
      <CardContent>
        {listContent}
      </CardContent>
    </Card>
  );
}

export const ReferenceView = React.memo(ReferenceViewComponent);
