"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter
} from '@/components/ui/card';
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
} from "@/components/ui/alert-dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { SidebarProvider, Sidebar, SidebarTrigger, SidebarContent, SidebarFooter, SidebarInset, SidebarHeader } from '@/components/ui/sidebar';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ReferenceView } from '@/components/inventory-list';
import { ManualAddDialog, OffListLotDialog } from '@/components/inventory-dialogs';
import { useInventory } from '@/hooks/use-inventory';
import { useIsCompact } from '@/hooks/use-mobile';
import { useToast } from "@/hooks/use-toast";
import { Trash2, Package, Loader2, Warehouse, FileUp, Mail, Video, VideoOff, FileCheck2, Search, FileDown, FileSpreadsheet, LogOut, UserCircle, ScanLine, PenSquare, CheckCircle2, ArrowLeft, ClipboardList, Sun, Moon } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/theme-toggle';
import { useTheme } from '@/components/theme-provider';
import { useRef, useState, ChangeEvent, useMemo, useCallback, useEffect } from 'react';
import { Separator } from '@/components/ui/separator';
import { useFirebase } from '@/firebase/provider';
import { signOut } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import {
  buildCsvReport,
  exportInventoryToExcel,
  findLotHeader,
  parseCsvText,
  parseSpreadsheetBuffer,
} from '@/lib/inventory-format';

const LabelScanner = dynamic(
  () => import('@/components/label-scanner').then((mod) => mod.LabelScanner),
  {
    ssr: false,
    loading: () => (
      <div className="relative w-full aspect-square rounded-2xl ios-glass-control overflow-hidden flex items-center justify-center">
        <div className="text-muted-foreground flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Carregando câmera...</span>
        </div>
      </div>
    ),
  }
);

const locations = [
  "Estoque Banbury 1",
  "Estoque Banbury 2",
  "Estoque Banbury 3",
  "Estoque Banbury 4",
  "Estoque Banbury 5",
  "unit 1",
  "unit 2",
  "unit 3",
  "unit 4",
  "unit 5",
  "unit 6",
  "tbr 1",
  "tbr 2",
  "topping",
];

type FilterType = 'all' | 'found' | 'idle';

export default function Home() {
  const { inventoryData, uploadInventoryList, checkLotExists, findItemByLot, clearInventory, deleteItem, addManualItem, isLoaded } = useInventory();
  const isCompact = useIsCompact();
  const { theme, toggleTheme } = useTheme();
  const { auth, user, isUserLoading } = useFirebase();
  const router = useRouter();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const [selectedLocation, setSelectedLocation] = useState<string>(locations[0]);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [isListSubmenuOpen, setIsListSubmenuOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [isManualAddOpen, setIsManualAddOpen] = useState(false);
  const [scannedLot, setScannedLot] = useState<string | null>(null);
  const [pendingOffListLot, setPendingOffListLot] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch((err) => {
          console.error("Erro ao fechar AudioContext:", err);
        });
        audioContextRef.current = null;
      }
    };
  }, []);

  const lotColumnIdentifier = useMemo(() => {
    if (!inventoryData?.headers) return null;
    return findLotHeader(inventoryData.headers);
  }, [inventoryData?.headers]);

  const { foundCount, totalCount } = useMemo(() => {
    const items = inventoryData?.items || [];
    let found = 0;
    for (let i = 0; i < items.length; i++) {
      if (items[i].status === 'found' || items[i].status === 'off-list-found') {
        found++;
      }
    }
    return { foundCount: found, totalCount: items.length };
  }, [inventoryData?.items]);

  const handleSignOut = useCallback(async () => {
    try {
      await signOut(auth);
      router.push('/login');
      toast({ title: 'Logout bem-sucedido.' });
    } catch (error) {
      console.error("Erro ao fazer logout:", error);
      toast({ variant: 'destructive', title: 'Erro ao fazer logout.' });
    }
  }, [auth, router, toast]);

  const handleSoundAndVibration = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
        audioContextRef.current = new AudioCtx();
      }
      const audioContext = audioContextRef.current;

      if (audioContext.state === 'suspended') {
        audioContext.resume().catch((err) => {
          console.error("Erro ao retomar AudioContext:", err);
        });
      }

      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);

      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(880, audioContext.currentTime);
      gainNode.gain.setValueAtTime(0.1, audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + 0.15);

      oscillator.start(audioContext.currentTime);
      oscillator.stop(audioContext.currentTime + 0.15);

      if (navigator.vibrate) {
        navigator.vibrate(150);
      }
    } catch (e) {
      console.error("Não foi possível reproduzir som ou vibração.", e);
    }
  }, []);

  const handleScanSuccess = useCallback((decodedText: string) => {
    if (scannedLot) return;

    if (decodedText && decodedText.startsWith('1') && decodedText.length >= 7) {
      const lot = decodedText.substring(1, 7);
      setScannedLot(lot);
      setIsCameraOn(false);
      handleSoundAndVibration();
    }
  }, [scannedLot, handleSoundAndVibration]);

  const handleCameraError = useCallback((message: string) => {
    setIsCameraOn(false);
    toast({
      variant: "destructive",
      title: "Erro na Câmera",
      description: message,
    });
  }, [toast]);

  const handleConfirmScannedLot = useCallback(() => {
    if (!scannedLot) return;

    if (!checkLotExists(scannedLot)) {
      setPendingOffListLot(scannedLot);
      setScannedLot(null);
      setIsCameraOn(false);
      return;
    }

    try {
      const { item: foundItem, alreadyFound, previousLocation } = findItemByLot(
        scannedLot,
        selectedLocation
      );

      toast({
        title: alreadyFound ? "Lote Já Conferido (Atualizado)" : "Item Encontrado!",
        description: alreadyFound
          ? `Lote ${foundItem.lotNumber} já estava registrado${previousLocation ? ` em ${previousLocation}` : ''} e foi atualizado para ${foundItem.scanLocation}.`
          : `Lote ${foundItem.lotNumber} marcado como encontrado em ${foundItem.scanLocation}.`,
      });
    } catch (error: any) {
      console.error("Erro ao processar lote escaneado:", error);
      toast({
        variant: "destructive",
        title: "Erro ao Processar Lote",
        description: error.message || "Não foi possível encontrar ou adicionar o item.",
      });
    }

    setScannedLot(null);
    setIsCameraOn(true);
  }, [scannedLot, checkLotExists, findItemByLot, selectedLocation, toast]);

  const handleCancelScan = useCallback(() => {
    setScannedLot(null);
    setIsCameraOn(true);
  }, []);

  const handleConfirmOffListDialog = useCallback((lot: string, compound: string, weight: string): boolean => {
    const trimmedCompound = compound.trim();
    const trimmedWeight = weight.trim();
    if (!trimmedCompound || !trimmedWeight) {
      toast({
        variant: "destructive",
        title: "Campos Obrigatórios",
        description: "Informe o nome do composto e o peso para adicionar o lote.",
      });
      return false;
    }

    try {
      const { item: resultItem } = addManualItem(
        {
          lote: lot,
          composto: trimmedCompound,
          peso: trimmedWeight,
        },
        selectedLocation
      );

      handleSoundAndVibration();
      toast({
        title: "Lote Fora da Base Adicionado!",
        description: `Lote ${resultItem.lotNumber} (${trimmedCompound.toUpperCase()}) registrado em ${resultItem.scanLocation}.`,
        className: "bg-orange-100 dark:bg-orange-800",
      });

      setPendingOffListLot(null);
      setIsCameraOn(true);
      return true;
    } catch (error: any) {
      console.error("Erro ao adicionar lote fora da base:", error);
      toast({
        variant: "destructive",
        title: "Erro ao Adicionar Lote",
        description: error.message || "Não foi possível registrar o lote fora da base.",
      });
      return false;
    }
  }, [addManualItem, selectedLocation, handleSoundAndVibration, toast]);

  const handleCancelOffListDialog = useCallback(() => {
    setPendingOffListLot(null);
    setIsCameraOn(true);
  }, []);

  const handleAddManualItem = useCallback((manualData: { lote: string; composto: string; peso: string }): boolean => {
    if (!manualData.lote.trim() || !manualData.composto.trim()) {
      toast({
        variant: "destructive",
        title: "Campos Obrigatórios",
        description: "Por favor, preencha pelo menos o Lote e o Composto."
      });
      return false;
    }
    try {
      const { item: resultItem, alreadyFound, previousLocation } = addManualItem(
        manualData,
        selectedLocation
      );

      handleSoundAndVibration();

      if (alreadyFound) {
        toast({
          title: "Lote Já Conferido",
          description: `O lote ${resultItem.lotNumber} já foi marcado anteriormente${previousLocation ? ` em ${previousLocation}` : ''}.`,
        });
      } else if (resultItem.status === 'off-list-found') {
        toast({
          title: "Item Adicionado!",
          description: `Lote ${resultItem.lotNumber} (Fora da Lista) adicionado como encontrado.`,
          className: "bg-orange-100 dark:bg-orange-800",
        });
      } else {
        toast({
          title: "Item Encontrado!",
          description: `Lote ${resultItem.lotNumber} marcado como encontrado em ${resultItem.scanLocation}.`,
        });
      }

      return true;
    } catch (error: any) {
      console.error("Erro ao adicionar item manualmente:", error);
      toast({
        variant: "destructive",
        title: "Erro ao Adicionar",
        description: error.message || "Não foi possível adicionar o item manualmente.",
      });
      return false;
    }
  }, [addManualItem, selectedLocation, handleSoundAndVibration, toast]);

  const handleFileChange = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const isExcelFile = /\.(xlsx|xls)$/i.test(file.name);
    const reader = new FileReader();

    reader.onload = async (e) => {
      try {
        const parsed = isExcelFile
          ? await parseSpreadsheetBuffer(e.target?.result as ArrayBuffer)
          : parseCsvText(e.target?.result as string);

        const { headers, rows } = parsed;
        if (headers.length === 0) {
          throw new Error("O arquivo selecionado não possui cabeçalhos válidos.");
        }

        const lotColumn = findLotHeader(headers) || headers[0] || null;
        const sourceDelimiter = 'delimiter' in parsed && typeof parsed.delimiter === 'string'
          ? parsed.delimiter
          : undefined;

        uploadInventoryList({
          fileName: file.name,
          headers,
          rows,
          lotColumn,
          sourceDelimiter,
        });

        toast({
          title: "Lista de Inventário Carregada",
          description: `${rows.length} itens carregados de ${file.name}.`,
        });
      } catch (error: any) {
        console.error("Erro ao processar/salvar lista de inventário:", error);
        toast({
          variant: "destructive",
          title: "Erro ao Salvar",
          description: error.message || "Não foi possível salvar a lista de inventário na nuvem.",
        });
      }
    };

    reader.onerror = (event) => {
      console.error("Erro ao ler o arquivo selecionado:", reader.error || event);
      toast({
        variant: "destructive",
        title: "Erro de Leitura",
        description: "Não foi possível ler o arquivo selecionado.",
      });
    };

    if (isExcelFile) {
      reader.readAsArrayBuffer(file);
    } else {
      reader.readAsText(file);
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, [uploadInventoryList, toast]);

  const getExportFileBaseName = useCallback(() => {
    if (!inventoryData?.fileName) return 'inventario';
    const stripped = inventoryData.fileName.replace(/\.[^/.]+$/, '').trim();
    return stripped || 'inventario';
  }, [inventoryData?.fileName]);

  const exportToExcel = useCallback(async () => {
    if (!inventoryData || !inventoryData.items) return;
    try {
      const fileName = `${getExportFileBaseName()}_conferencia.xlsx`;
      await exportInventoryToExcel(inventoryData, fileName);
      toast({
        title: "Exportação Excel Concluída",
        description: `Arquivo ${fileName} gerado mantendo o formato da base e dos lotes.`,
      });
    } catch (error: any) {
      console.error("Erro ao exportar para Excel:", error);
      toast({
        variant: "destructive",
        title: "Erro ao Exportar",
        description: error.message || "Não foi possível gerar a planilha Excel.",
      });
    }
  }, [inventoryData, getExportFileBaseName, toast]);

  const exportToCSV = useCallback(() => {
    if (!inventoryData || !inventoryData.items) return;
    const csvContent = buildCsvReport(inventoryData);
    const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `${getExportFileBaseName()}_conferencia.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast({
      title: "Exportação CSV Concluída",
      description: "Os dados de conferência foram exportados no formato do arquivo base.",
    });
  }, [inventoryData, getExportFileBaseName, toast]);

  const handleEmailExport = useCallback(() => {
    if (!inventoryData || !inventoryData.items) return;
    const csvContent = buildCsvReport(inventoryData);
    const email = 'jefferson.goncalves@dunloppneus.com.br';
    const subject = 'Relatório de Conferência de Inventário';
    const body = `Segue em anexo o relatório de conferência de inventário.\n\nVocê pode copiar o conteúdo abaixo e colar em um editor de planilhas (como Excel ou Google Sheets):\n\n${csvContent}`;
    const mailtoLink = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.location.href = mailtoLink;
    toast({
      title: "E-mail Pronto",
      description: "Seu cliente de e-mail foi aberto para enviar o relatório.",
    });
  }, [inventoryData, toast]);

  const handleDeleteItem = useCallback((itemId: string) => {
    try {
      const result = deleteItem(itemId);
      handleSoundAndVibration();
      if (result?.action === 'deleted') {
        toast({
          title: "Lote Fora da Lista Apagado",
          description: `O lote ${result.item.lotNumber || ''} foi apagado inteiramente da lista.`,
        });
      } else if (result?.action === 'reverted') {
        toast({
          title: "Lote Revertido",
          description: `O lote ${result.item.lotNumber || ''} voltou para não encontrado.`,
        });
      }
    } catch (error: any) {
      console.error("Erro ao atualizar item:", error);
      toast({
        variant: "destructive",
        title: "Erro ao Atualizar",
        description: error.message || "Não foi possível processar a alteração.",
      });
    }
  }, [deleteItem, toast, handleSoundAndVibration]);

  const handleClearInventory = useCallback(() => {
    try {
      clearInventory();
      handleSoundAndVibration();
    } catch (error: any) {
      console.error("Erro ao limpar inventário:", error);
      toast({
        variant: "destructive",
        title: "Erro ao Limpar",
        description: error.message || "Não foi possível limpar a lista de inventário.",
      });
    }
  }, [clearInventory, handleSoundAndVibration, toast]);

  const hasItems = !!(inventoryData && inventoryData.items && inventoryData.items.length > 0);
  const scannedLotInBase = useMemo(
    () => (scannedLot ? checkLotExists(scannedLot) : true),
    [scannedLot, checkLotExists]
  );

  if (isUserLoading || (!user && !isUserLoading) || isCompact === undefined) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  const sharedFileInput = (
    <Input
      id="file-upload"
      type="file"
      accept=".csv,.txt,.xlsx,.xls"
      className="hidden"
      onChange={handleFileChange}
      ref={fileInputRef}
      disabled={!isLoaded}
    />
  );

  const sharedDialogs = (
    <>
      <ManualAddDialog
        open={isManualAddOpen}
        onOpenChange={setIsManualAddOpen}
        onSubmit={handleAddManualItem}
      />
      <OffListLotDialog
        pendingLot={pendingOffListLot}
        selectedLocation={selectedLocation}
        onConfirm={handleConfirmOffListDialog}
        onCancel={handleCancelOffListDialog}
      />
    </>
  );

  const renderExportMenu = (className?: string) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          className={className}
          disabled={!isLoaded || !hasItems}
        >
          <FileDown className="mr-2 h-4 w-4" />
          Exportar
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={exportToExcel}>
          <FileSpreadsheet className="mr-2 h-4 w-4" />
          <span>Excel (.xlsx)</span>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={exportToCSV}>
          <FileDown className="mr-2 h-4 w-4" />
          <span>CSV (.csv)</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const headerActions = user && (
    <div className="flex items-center gap-1">
      <ThemeToggle compact={!!isCompact} />

      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            disabled={!isLoaded || !hasItems}
            className="h-11 w-11 rounded-full text-destructive hover:text-destructive hover:bg-destructive/10"
            aria-label="Limpar Lista"
          >
            <Trash2 className="h-5 w-5" />
            <span className="sr-only">Limpar Lista</span>
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Limpar lista de inventário?</AlertDialogTitle>
            <AlertDialogDescription>
              Essa ação não pode ser desfeita. Isso excluirá permanentemente todos
              os dados da lista de inventário carregada.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleClearInventory}>Continuar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="relative h-11 w-11 rounded-full" aria-label="Minha Conta">
            <UserCircle className="h-7 w-7" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-56" align="end" forceMount>
          <DropdownMenuLabel className="font-normal">
            <div className="flex flex-col space-y-1">
              <p className="text-sm font-medium leading-none">Minha Conta</p>
              <p className="text-xs leading-none text-muted-foreground truncate">
                {user.email}
              </p>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={toggleTheme}>
            {theme === 'dark' ? (
              <>
                <Sun className="mr-2 h-4 w-4" />
                <span>Modo Dia</span>
              </>
            ) : (
              <>
                <Moon className="mr-2 h-4 w-4" />
                <span>Modo Noturno</span>
              </>
            )}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={handleSignOut}>
            <LogOut className="mr-2 h-4 w-4" />
            <span>Sair</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );

  const renderScannerConfirmationOverlay = (stacked = false) =>
    scannedLot && (
      <div className="absolute bottom-2.5 left-2.5 right-2.5 p-3 rounded-2xl bg-white/85 dark:bg-zinc-900/85 backdrop-blur-xl backdrop-saturate-150 border border-white/85 dark:border-white/20 shadow-lg z-20">
        <div
          className={
            stacked
              ? "flex flex-col gap-2.5"
              : "flex flex-col sm:flex-row items-center justify-between gap-3"
          }
        >
          <div className={stacked ? "text-left" : "text-center sm:text-left"}>
            <p className="text-xs font-medium text-muted-foreground">
              {scannedLotInBase ? 'Lote identificado' : 'Lote fora da base'}
            </p>
            <p className="text-lg font-bold tabular-nums tracking-tight">{scannedLot}</p>
          </div>
          <div className={stacked ? "grid grid-cols-2 gap-2 w-full" : "flex w-full sm:w-auto gap-2"}>
            <Button
              variant="outline"
              size={stacked ? "sm" : "default"}
              className="w-full min-h-[40px] whitespace-nowrap"
              onClick={handleCancelScan}
            >
              <ScanLine className="mr-1.5 h-4 w-4" />
              Refazer
            </Button>
            <Button
              size={stacked ? "sm" : "default"}
              className="w-full min-h-[40px] whitespace-nowrap"
              onClick={handleConfirmScannedLot}
            >
              <CheckCircle2 className="mr-1.5 h-4 w-4" />
              {scannedLotInBase ? 'Confirmar' : 'Informar'}
            </Button>
          </div>
        </div>
      </div>
    );

  if (isCompact) {
    return (
      <div className="min-h-svh flex flex-col">
        {sharedFileInput}
        {sharedDialogs}

        <header className="sticky top-0 z-30 ios-glass-bar px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsListSubmenuOpen(true)}
              className="min-h-[44px] px-3.5 gap-2 whitespace-nowrap shrink-0 rounded-2xl"
              aria-label="Abrir lista de inventário"
            >
              <ClipboardList className="h-4 w-4 text-foreground" />
              <span>Lista</span>
              {hasItems && (
                <span className="text-xs text-muted-foreground tabular-nums">
                  · {foundCount}/{totalCount}
                </span>
              )}
            </Button>
            <div className="flex items-center gap-2 min-w-0">
              <div className="hidden sm:flex flex-shrink-0 ios-glass-focus p-1.5 rounded-xl">
                <Package className="h-4 w-4" />
              </div>
              <h1 className="text-base sm:text-lg font-bold tracking-tight truncate">
                Inventário de Compostos
              </h1>
            </div>
          </div>
          {headerActions}
        </header>

        <main className="flex-1 w-full max-w-2xl mx-auto p-4 sm:p-6 flex flex-col gap-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-lg">Leitura de Compostos</CardTitle>
                  <CardDescription className="tabular-nums">
                    {inventoryData?.fileName
                      ? `${inventoryData.fileName} · ${foundCount} de ${totalCount} encontrados`
                      : 'Selecione o local e ligue a câmera para escanear.'}
                  </CardDescription>
                </div>
                {hasItems && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setIsListSubmenuOpen(true)}
                    className="min-h-[44px] whitespace-nowrap shrink-0"
                  >
                    Ver lista
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="location-select-mobile" className="flex items-center gap-2">
                  <Warehouse className="h-4 w-4" />
                  Local de Leitura
                </Label>
                <Select value={selectedLocation} onValueChange={setSelectedLocation}>
                  <SelectTrigger id="location-select-mobile" className="min-h-[44px]">
                    <SelectValue placeholder="Selecione um local" />
                  </SelectTrigger>
                  <SelectContent>
                    {locations.map((location) => (
                      <SelectItem key={location} value={location}>
                        {location}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <Separator />

              <div className="space-y-3 relative">
                <div className="flex justify-between items-center gap-2">
                  <Label className="text-sm font-medium">Leitor de Etiquetas</Label>
                  <Button
                    variant={isCameraOn ? "destructive" : "default"}
                    size="sm"
                    onClick={() => setIsCameraOn((prev) => !prev)}
                    className="min-h-[44px] px-4 whitespace-nowrap shrink-0"
                    aria-label={isCameraOn ? 'Desligar Câmera' : 'Ligar Câmera'}
                    disabled={!!scannedLot}
                  >
                    {isCameraOn ? (
                      <>
                        <VideoOff className="mr-2 h-4 w-4" />
                        Pausar Câmera
                      </>
                    ) : (
                      <>
                        <Video className="mr-2 h-4 w-4" />
                        Ligar Câmera
                      </>
                    )}
                  </Button>
                </div>
                <div className="max-w-md mx-auto w-full relative">
                  <LabelScanner
                    isCameraActive={isCameraOn}
                    onScanSuccess={handleScanSuccess}
                    onCameraError={handleCameraError}
                  />
                  {renderScannerConfirmationOverlay(false)}
                </div>
              </div>
            </CardContent>
            <CardFooter className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-4 border-t border-black/[0.06] dark:border-white/[0.08]">
              <Button
                variant="outline"
                className="w-full min-h-[44px] whitespace-nowrap"
                onClick={() => setIsManualAddOpen(true)}
              >
                <PenSquare className="mr-2 h-4 w-4" />
                Manual
              </Button>
              <Button
                variant="outline"
                className="w-full min-h-[44px] whitespace-nowrap"
                onClick={() => fileInputRef.current?.click()}
                disabled={!isLoaded}
              >
                <FileUp className="mr-2 h-4 w-4" />
                Importar
              </Button>
              {renderExportMenu("w-full min-h-[44px] whitespace-nowrap")}
              <Button
                variant="outline"
                className="w-full min-h-[44px] whitespace-nowrap"
                onClick={handleEmailExport}
                disabled={!isLoaded || !hasItems}
              >
                <Mail className="mr-2 h-4 w-4" />
                E-mail
              </Button>
            </CardFooter>
          </Card>
        </main>

        <Sheet open={isListSubmenuOpen} onOpenChange={setIsListSubmenuOpen}>
          <SheetContent
            side="left"
            className="w-[94vw] max-w-full sm:max-w-lg p-4 flex flex-col gap-4 [&>button]:hidden"
          >
            <SheetHeader className="flex flex-row items-center justify-between space-y-0 pb-3 border-b border-black/[0.06] dark:border-white/[0.08]">
              <SheetTitle className="text-lg font-bold tracking-tight">Lista de Inventário</SheetTitle>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsListSubmenuOpen(false)}
                className="min-h-[44px] whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                Voltar à leitura
              </Button>
            </SheetHeader>

            {!isLoaded ? (
              <div className="space-y-2 flex-1">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : (
              <ReferenceView
                fileName={inventoryData?.fileName || null}
                headers={inventoryData?.headers || []}
                items={inventoryData?.items || []}
                activeFilter={activeFilter}
                onFilterChange={setActiveFilter}
                lotColumn={lotColumnIdentifier}
                onDeleteItem={handleDeleteItem}
                searchTerm={searchTerm}
                onSearchChange={setSearchTerm}
                foundCount={foundCount}
                inSubmenu
              />
            )}

            <div className="flex gap-2 pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
              <Button
                variant="outline"
                className="flex-1 min-h-[44px] whitespace-nowrap"
                onClick={handleEmailExport}
                disabled={!isLoaded || !hasItems}
              >
                <Mail className="mr-2 h-4 w-4" />
                E-mail
              </Button>
              {renderExportMenu("flex-1 min-h-[44px] whitespace-nowrap")}
            </div>
          </SheetContent>
        </Sheet>
      </div>
    );
  }

  return (
    <SidebarProvider>
      {sharedFileInput}
      {sharedDialogs}
      <Sidebar variant="floating" collapsible="offcanvas">
        <SidebarHeader className="px-4 pt-4 pb-2">
          <div className="flex flex-col space-y-1">
            <CardTitle className="text-lg">Painel de Controle</CardTitle>
            <p className="text-xs text-muted-foreground">Importe, escaneie e confira os lotes.</p>
          </div>
        </SidebarHeader>
        <SidebarContent className="space-y-3.5 px-4 py-2 glass-scroll">
          <div className="space-y-1.5">
            <Label htmlFor="location-select" className="flex items-center gap-2 text-xs font-semibold">
              <Warehouse className="h-3.5 w-3.5" />
              Local de Leitura
            </Label>
            <Select value={selectedLocation} onValueChange={setSelectedLocation}>
              <SelectTrigger id="location-select" className="h-9">
                <SelectValue placeholder="Selecione um local" />
              </SelectTrigger>
              <SelectContent>
                {locations.map((location) => (
                  <SelectItem key={location} value={location}>
                    {location}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Separator />

          <div className="space-y-2">
            <Label className="flex items-center gap-2 text-xs font-semibold">
              <Search className="h-3.5 w-3.5" />
              Lista de Inventário
            </Label>
            <Button variant="outline" size="sm" className="w-full h-9" onClick={() => fileInputRef.current?.click()} disabled={!isLoaded}>
              <FileUp className="mr-2 h-4 w-4" />
              Importar Lista CSV/Excel
            </Button>
            {inventoryData && inventoryData.fileName && (
              <div className="text-xs text-muted-foreground flex items-center gap-2 p-2 rounded-xl ios-glass-control">
                <FileCheck2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="truncate tabular-nums">
                  <strong className="text-foreground">{inventoryData.fileName}</strong> · {(inventoryData.items || []).length} itens
                </span>
              </div>
            )}
          </div>

          <Button variant="outline" size="sm" className="w-full h-9" onClick={() => setIsManualAddOpen(true)}>
            <PenSquare className="mr-2 h-4 w-4" />
            Adicionar Item Manual
          </Button>

          <Separator />

          <div className="space-y-2 relative">
            <div className="flex justify-between items-center gap-2">
              <Label className="text-xs font-semibold">Câmera</Label>
              <Button
                variant={isCameraOn ? "destructive" : "secondary"}
                size="sm"
                onClick={() => setIsCameraOn((prev) => !prev)}
                className="h-8 px-2.5 text-xs"
                aria-label={isCameraOn ? 'Desligar Câmera' : 'Ligar Câmera'}
                disabled={!!scannedLot}
              >
                {isCameraOn ? (
                  <>
                    <VideoOff className="mr-1.5 h-3.5 w-3.5" />
                    Pausar
                  </>
                ) : (
                  <>
                    <Video className="mr-1.5 h-3.5 w-3.5" />
                    Ligar
                  </>
                )}
              </Button>
            </div>
            <div className="relative w-full">
              <LabelScanner
                isCameraActive={isCameraOn}
                onScanSuccess={handleScanSuccess}
                onCameraError={handleCameraError}
                className="aspect-[4/3]"
              />
              {renderScannerConfirmationOverlay(true)}
            </div>
          </div>
        </SidebarContent>
        <SidebarFooter className="grid grid-cols-2 gap-2 p-3.5 border-t border-black/[0.06] dark:border-white/[0.08]">
          <Button variant="outline" size="sm" className="w-full h-9" onClick={handleEmailExport} disabled={!isLoaded || !hasItems}>
            <Mail className="mr-1.5 h-4 w-4" />
            E-mail
          </Button>
          {renderExportMenu("w-full h-9")}
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className="lg:h-svh lg:overflow-hidden">
        <div className="p-4 lg:p-6 flex flex-col gap-4 lg:gap-5 flex-1 min-h-0 min-w-0">
          <header className="flex items-center justify-between gap-3 rounded-2xl ios-glass px-4 py-2.5 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <SidebarTrigger className="rounded-xl h-9 w-9 shrink-0" />
              <div className="flex-shrink-0 ios-glass-focus p-2 rounded-2xl">
                <Package className="h-5 w-5 lg:h-6 lg:w-6" />
              </div>
              <h1 className="text-lg lg:text-xl font-bold tracking-tight truncate">
                Inventário de Compostos
              </h1>
            </div>
            <div className="shrink-0">{headerActions}</div>
          </header>

          <div className="flex-1 min-h-0 min-w-0 flex flex-col">
            {!isLoaded ? (
              <Card className="flex-1">
                <CardHeader>
                  <Skeleton className="h-6 w-40" />
                  <Skeleton className="h-4 w-56 mt-1" />
                </CardHeader>
                <CardContent className="space-y-2.5">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </CardContent>
              </Card>
            ) : (
              <ReferenceView
                fileName={inventoryData?.fileName || null}
                headers={inventoryData?.headers || []}
                items={inventoryData?.items || []}
                activeFilter={activeFilter}
                onFilterChange={setActiveFilter}
                lotColumn={lotColumnIdentifier}
                onDeleteItem={handleDeleteItem}
                searchTerm={searchTerm}
                onSearchChange={setSearchTerm}
                foundCount={foundCount}
              />
            )}
          </div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
