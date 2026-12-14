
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter
} from "@/components/ui/dialog"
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
import { useInventory } from '@/hooks/use-inventory';
import { useIsCompact } from '@/hooks/use-mobile';
import { useToast } from "@/hooks/use-toast";
import { Trash2, Package, Loader2, Warehouse, FileUp, Mail, Video, VideoOff, FileCheck2, Search, FileDown, LogOut, UserCircle, ScanLine, PenSquare, CheckCircle2, ArrowLeft, ClipboardList } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { useRef, useState, ChangeEvent, useMemo, useCallback } from 'react';
import { format } from 'date-fns';
import { Separator } from '@/components/ui/separator';
import { useFirebase } from '@/firebase/provider';
import { signOut } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';

const LabelScanner = dynamic(
  () => import('@/components/label-scanner').then((mod) => mod.LabelScanner),
  {
    ssr: false,
    loading: () => (
      <div className="relative w-full aspect-square bg-muted rounded-lg overflow-hidden flex items-center justify-center">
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
  const { inventoryData, uploadInventoryList, findItemByLot, clearInventory, deleteItem, addManualItem, isLoaded } = useInventory();
  const isCompact = useIsCompact();
  const { auth, user, isUserLoading } = useFirebase();
  const router = useRouter();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedLocation, setSelectedLocation] = useState<string>(locations[0]);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [isListSubmenuOpen, setIsListSubmenuOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [manualLot, setManualLot] = useState('');
  const [manualCompound, setManualCompound] = useState('');
  const [manualWeight, setManualWeight] = useState('');
  const [isManualAddOpen, setIsManualAddOpen] = useState(false);
  const [scannedLot, setScannedLot] = useState<string | null>(null);
  
  const lotColumnIdentifier = useMemo(() => {
      if (!inventoryData?.headers) return null;
      return inventoryData.headers.find(h => h.toLowerCase().includes('lote')) || null;
  }, [inventoryData?.headers]);

  const { foundCount, totalCount } = useMemo(() => {
    const items = inventoryData?.items || [];
    const found = items.filter(item => item.status === 'found' || item.status === 'off-list-found').length;
    return { foundCount: found, totalCount: items.length };
  }, [inventoryData?.items]);

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      router.push('/login');
      toast({ title: 'Logout bem-sucedido.' });
    } catch (error) {
      console.error("Erro ao fazer logout:", error);
      toast({ variant: 'destructive', title: 'Erro ao fazer logout.' });
    }
  };

  const handleSoundAndVibration = useCallback(() => {
    try {
      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      if (!audioContext) return;

      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();
      
      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);
      
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(880, audioContext.currentTime); // A5 note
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
    if (scannedLot) return; // Ignore new scans if one is pending confirmation

    if (decodedText && decodedText.startsWith('1') && decodedText.length >= 7) {
        const lot = decodedText.substring(1, 7);
        setScannedLot(lot);
        setIsCameraOn(false); // Pause the camera
        handleSoundAndVibration(); // Feedback on successful scan
    }
  }, [scannedLot, handleSoundAndVibration]);

  const handleConfirmScannedLot = useCallback(() => {
    if (!scannedLot) return;

    try {
        const foundItem = findItemByLot(scannedLot, selectedLocation);
        
        if (foundItem.status === 'off-list-found') {
           toast({
            title: "Item Adicionado!",
            description: `Lote ${foundItem.lotNumber} (Fora da Lista) adicionado como encontrado.`,
            className: "bg-orange-100 dark:bg-orange-800",
          });
        } else {
           toast({
            title: "Item Encontrado!",
            description: `Lote ${foundItem.lotNumber} marcado como encontrado em ${foundItem.scanLocation}.`,
          });
        }
    } catch (error: any) {
        console.error("Erro ao processar lote escaneado:", error);
        toast({
            variant: "destructive",
            title: "Erro ao Processar Lote",
            description: error.message || "Não foi possível encontrar ou adicionar o item.",
        });
    }
    
    // This happens immediately now due to optimistic update
    setScannedLot(null);
    setIsCameraOn(true); // Resume camera
  }, [scannedLot, findItemByLot, selectedLocation, toast]);
  
  const handleCancelScan = useCallback(() => {
    setScannedLot(null);
    setIsCameraOn(true); // Resume camera
  }, []);

  const handleAddManualItem = useCallback(() => {
    if (!manualLot || !manualCompound) {
        toast({
            variant: "destructive",
            title: "Campos Obrigatórios",
            description: "Por favor, preencha pelo menos o Lote e o Composto."
        });
        return;
    }
    try {
        const resultItem = addManualItem({
            lote: manualLot,
            composto: manualCompound,
            peso: manualWeight
        }, selectedLocation);
        
        handleSoundAndVibration();

        if (resultItem.status === 'off-list-found') {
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
        
        // This happens immediately
        setManualLot('');
        setManualCompound('');
        setManualWeight('');
        setIsManualAddOpen(false);
    } catch (error: any) {
        console.error("Erro ao adicionar item manualmente:", error);
        toast({
            variant: "destructive",
            title: "Erro ao Adicionar",
            description: error.message || "Não foi possível adicionar o item manualmente.",
        });
    }
  }, [manualLot, manualCompound, manualWeight, addManualItem, selectedLocation, handleSoundAndVibration, toast]);


  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target?.result as string;
      
      const lines = content.split(/[\r\n]+/).filter(line => line.trim());
      const headers = lines.length > 0 ? lines[0].split(',').map(h => h.trim()) : [];
      const rawRows = lines.length > 1 ? lines.slice(1).map(line => line.split(',').map(cell => cell.trim())) : [];
      
      const objectRows = rawRows.map(row => {
          const rowObject: {[key: string]: string} = {};
          headers.forEach((header, index) => {
              rowObject[header] = row[index] || "";
          });
          return rowObject;
      });

      const lotColumn = headers.find(h => h.toLowerCase().includes('lote')) || (headers.length > 0 ? headers[0] : null);

      try {
        uploadInventoryList({
          fileName: file.name,
          headers: headers,
          rows: objectRows,
          lotColumn: lotColumn,
        });
        toast({
          title: "Lista de Inventário Carregada",
          description: `${objectRows.length} itens carregados de ${file.name}.`,
        });
      } catch (error: any) {
         console.error("Erro ao salvar lista de inventário:", error);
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
    }
    reader.readAsText(file);

    if (fileInputRef.current) {
        fileInputRef.current.value = "";
    }
  };

  const escapeCsvCell = (cell: string | undefined | null) => {
    const cellValue = cell === null || cell === undefined ? "" : String(cell);
    if (/[",\n\r]/.test(cellValue)) {
      return `"${cellValue.replace(/"/g, '""')}"`;
    }
    return cellValue;
  };
  
  const generateCSVContent = () => {
    if (!inventoryData || !inventoryData.items) return "";
  
    const lotColumnIdentifier = inventoryData.headers.find(h => h.toLowerCase().includes('lote')) || null;

    const csvHeaders = [...inventoryData.headers, "Status", "Local Leitura", "Data Leitura"];
    const csvHeaderString = csvHeaders.map(escapeCsvCell).join(',') + '\n';
  
    const csvRows = inventoryData.items.map(item => {
      const originalDataCells = inventoryData.headers.map(header => {
        let cellValue = item.data[header];
        if (lotColumnIdentifier && header === lotColumnIdentifier && item.status !== 'off-list-found' && cellValue && typeof cellValue === 'string' && cellValue.startsWith('1')) {
          if (!item.id.includes('-manual-') && item.status !== 'off-list-found') {
             cellValue = cellValue.substring(1);
          }
        }
        return escapeCsvCell(cellValue);
      });
      
      let statusText = 'Pendente';
      if (item.status === 'found') {
        statusText = 'Encontrado';
      } else if (item.status === 'off-list-found') {
        statusText = 'Fora do Coin Mix';
      }
      
      const status = escapeCsvCell(statusText);
      const location = escapeCsvCell(item.scanLocation);
      const timestamp = escapeCsvCell(item.scanTimestamp ? format(new Date(item.scanTimestamp), "yyyy-MM-dd HH:mm:ss") : '');
      
      const allCells = [...originalDataCells, status, location, timestamp];
      return allCells.join(',');
    }).join('\n');
  
    return csvHeaderString + csvRows;
  };
  
  const exportToCSV = () => {
    const csvContent = generateCSVContent();
    const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' }); 
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'inventario_conferencia.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
     toast({
      title: "Exportação Concluída",
      description: "Os dados de conferência foram exportados.",
    });
  };

  const handleEmailExport = () => {
    const csvContent = generateCSVContent();
    const email = 'jefferson.goncalves@dunloppneus.com.br';
    const subject = 'Relatório de Conferência de Inventário';
    const body = `Segue em anexo o relatório de conferência de inventário.\n\nVocê pode copiar o conteúdo abaixo e colar em um editor de planilhas (como Excel ou Google Sheets):\n\n${csvContent}`;
    const mailtoLink = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.location.href = mailtoLink;
    toast({
      title: "E-mail Pronto",
      description: "Seu cliente de e-mail foi aberto para enviar o relatório.",
    });
  };
  
  const handleDeleteItem = useCallback((itemId: string) => {
    try {
      deleteItem(itemId);
      handleSoundAndVibration();
      toast({
        title: "Alteração Concluída",
        description: "O item foi atualizado com sucesso.",
      });
    } catch (error: any) {
      console.error("Erro ao atualizar item:", error);
      toast({
        variant: "destructive",
        title: "Erro ao Atualizar",
        description: error.message || "Não foi possível processar a alteração.",
      });
    }
  }, [deleteItem, toast, handleSoundAndVibration]);

  const handleClearInventory = () => {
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
  };


  const hasItems = !!(inventoryData && inventoryData.items && inventoryData.items.length > 0);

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
      accept=".csv,.txt"
      className="hidden"
      onChange={handleFileChange}
      ref={fileInputRef}
      disabled={!isLoaded}
    />
  );

  const sharedManualDialog = (
    <Dialog open={isManualAddOpen} onOpenChange={setIsManualAddOpen}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Adicionar Item Manualmente</DialogTitle>
          <DialogDescription>
            Insira os detalhes do item. Clique em salvar quando terminar.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid grid-cols-4 items-center gap-4">
            <Label htmlFor="manual-compound-popup" className="text-right">Composto</Label>
            <Input 
              id="manual-compound-popup" 
              value={manualCompound} 
              onChange={e => setManualCompound(e.target.value.toUpperCase())} 
              placeholder="Ex: S1234" 
              className="col-span-3"
              style={{ textTransform: 'uppercase' }}
            />
          </div>
          <div className="grid grid-cols-4 items-center gap-4">
            <Label htmlFor="manual-lot-popup" className="text-right">Lote</Label>
            <Input 
              id="manual-lot-popup" 
              type="text"
              inputMode="numeric" 
              pattern="[0-9]*"
              value={manualLot} 
              onChange={e => setManualLot(e.target.value)} 
              placeholder="Ex: 123456" 
              className="col-span-3"
            />
          </div>
          <div className="grid grid-cols-4 items-center gap-4">
            <Label htmlFor="manual-weight-popup" className="text-right">Peso</Label>
            <Input 
              id="manual-weight-popup" 
              type="number"
              inputMode="decimal"
              value={manualWeight} 
              onChange={e => setManualWeight(e.target.value)} 
              placeholder="Ex: 25.5" 
              className="col-span-3"
            />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={handleAddManualItem} disabled={!manualLot || !manualCompound} className="min-h-[44px]">
            Salvar Item
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  const headerActions = user && (
    <div className="flex items-center gap-1.5">
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            disabled={!isLoaded || !hasItems}
            className="h-11 w-11 text-destructive hover:text-destructive hover:bg-destructive/10"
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
          <DropdownMenuItem onClick={handleSignOut}>
            <LogOut className="mr-2 h-4 w-4" />
            <span>Sair</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );

  const scannerConfirmationOverlay = scannedLot && (
    <div className="absolute bottom-0 left-0 right-0 p-4 bg-background/95 backdrop-blur-sm border-t rounded-b-lg">
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="text-center sm:text-left">
          <p className="text-sm text-muted-foreground">Lote identificado:</p>
          <p className="text-lg font-bold tabular-nums">{scannedLot}</p>
        </div>
        <div className="flex w-full sm:w-auto gap-2">
          <Button variant="outline" className="flex-1 min-h-[44px] whitespace-nowrap" onClick={handleCancelScan}>
            <ScanLine className="mr-2 h-4 w-4" />
            Refazer
          </Button>
          <Button className="flex-1 min-h-[44px] whitespace-nowrap" onClick={handleConfirmScannedLot}>
            <CheckCircle2 className="mr-2 h-4 w-4" />
            Confirmar
          </Button>
        </div>
      </div>
    </div>
  );

  if (isCompact) {
    return (
      <div className="min-h-svh flex flex-col bg-background">
        {sharedFileInput}
        {sharedManualDialog}

        <header className="sticky top-0 z-30 bg-background/95 backdrop-blur border-b px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsListSubmenuOpen(true)}
              className="min-h-[44px] px-3 gap-2 whitespace-nowrap shrink-0"
              aria-label="Abrir lista de inventário"
            >
              <ClipboardList className="h-4 w-4" />
              <span>Lista</span>
              {hasItems && (
                <span className="text-xs text-muted-foreground tabular-nums">
                  {foundCount}/{totalCount}
                </span>
              )}
            </Button>
            <div className="flex items-center gap-2 min-w-0">
              <div className="hidden sm:flex flex-shrink-0 bg-primary text-primary-foreground p-1.5 rounded-md">
                <Package className="h-5 w-5" />
              </div>
              <h1 className="text-base sm:text-lg font-bold tracking-tight truncate">
                Inventário de Compostos
              </h1>
            </div>
          </div>
          {headerActions}
        </header>

        <main className="flex-1 w-full max-w-2xl mx-auto p-4 sm:p-6 flex flex-col gap-4">
          <Card className="shadow-sm">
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
                    onClick={() => setIsCameraOn(!isCameraOn)}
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
                  />
                  {scannerConfirmationOverlay}
                </div>
              </div>
            </CardContent>
            <CardFooter className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t">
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
              <Button
                variant="outline"
                className="w-full min-h-[44px] whitespace-nowrap"
                onClick={exportToCSV}
                disabled={!isLoaded || !hasItems}
              >
                <FileDown className="mr-2 h-4 w-4" />
                Exportar
              </Button>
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
            <SheetHeader className="flex flex-row items-center justify-between space-y-0 pb-2 border-b">
              <SheetTitle className="text-lg font-bold">Lista de Inventário</SheetTitle>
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
                inSubmenu
              />
            )}

            <div className="flex gap-2 pt-3 border-t">
              <Button
                variant="outline"
                className="flex-1 min-h-[44px] whitespace-nowrap"
                onClick={handleEmailExport}
                disabled={!isLoaded || !hasItems}
              >
                <Mail className="mr-2 h-4 w-4" />
                E-mail
              </Button>
              <Button
                variant="outline"
                className="flex-1 min-h-[44px] whitespace-nowrap"
                onClick={exportToCSV}
                disabled={!isLoaded || !hasItems}
              >
                <FileDown className="mr-2 h-4 w-4" />
                Exportar
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    );
  }

  return (
    <SidebarProvider>
      {sharedFileInput}
      {sharedManualDialog}
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <div className="flex flex-col space-y-1.5 p-2">
            <CardTitle>Painel de Controle</CardTitle>
            <p className="text-sm text-muted-foreground">Importe, escaneie e adicione.</p>
          </div>
        </SidebarHeader>
        <SidebarContent className="space-y-4 p-4">
           <div className="space-y-2">
            <Label htmlFor="location-select" className="flex items-center gap-2">
              <Warehouse className="h-4 w-4" />
              Local de Leitura
            </Label>
             <Select value={selectedLocation} onValueChange={setSelectedLocation}>
              <SelectTrigger id="location-select">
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
            <Label className="flex items-center gap-2">
              <Search className="h-4 w-4" />
              Lista de Inventário
            </Label>
              <Button variant="outline" className="w-full" onClick={() => fileInputRef.current?.click()} disabled={!isLoaded}>
                <FileUp className="mr-2 h-4 w-4" />
                Importar Lista CSV/TXT
              </Button>
              {inventoryData && inventoryData.fileName && (
                 <div className="mt-2 text-sm text-muted-foreground flex items-center justify-between gap-2 p-2 rounded-md border">
                   <div className="flex items-center gap-2">
                      <FileCheck2 className="h-5 w-5 text-green-600" />
                      <span className="truncate"><strong>{inventoryData.fileName}</strong> ({(inventoryData.items || []).length} itens)</span>
                   </div>
                 </div>
              )}
          </div>

          <Separator />

          <Button variant="outline" className="w-full" onClick={() => setIsManualAddOpen(true)}>
            <PenSquare className="mr-2 h-4 w-4" />
            Adicionar Item Manual
          </Button>
          
          <Separator />

           <div className="space-y-2 relative">
              <div className="flex justify-between items-center">
                  <Label>Câmera</Label>
                   <Button
                      variant="secondary"
                      size="icon"
                      onClick={() => setIsCameraOn(!isCameraOn)}
                      className="h-8 w-8"
                      aria-label={isCameraOn ? 'Desligar Câmera' : 'Ligar Câmera'}
                      disabled={!!scannedLot}
                  >
                      {isCameraOn ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
                  </Button>
              </div>
             <LabelScanner 
                  isCameraActive={isCameraOn}
                  onScanSuccess={handleScanSuccess}
             />
             {scannerConfirmationOverlay}
          </div>
        </SidebarContent>
        <SidebarFooter className="flex-row gap-2 p-4 border-t">
          <Button variant="outline" className="w-full" onClick={handleEmailExport} disabled={!isLoaded || !hasItems}>
              <Mail className="mr-2 h-4 w-4" />
              E-mail
          </Button>
          <Button variant="outline" className="w-full" onClick={exportToCSV} disabled={!isLoaded || !hasItems}>
              <FileDown className="mr-2 h-4 w-4" />
              Exportar
          </Button>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset>
        <main className="p-4 md:p-8 flex flex-col h-screen">
          <header className="flex items-center justify-between gap-3 mb-6 md:mb-8">
              <div className="flex items-center gap-3">
                <SidebarTrigger />
                <div className="flex-shrink-0 bg-primary text-primary-foreground p-2 rounded-lg">
                  <Package className="h-7 w-7 md:h-8 md:w-8"/>
                </div>
                <h1 className="text-xl md:text-3xl font-bold tracking-tight">Inventário de Compostos</h1>
              </div>
            {headerActions}
          </header>

          <div className="flex-grow">
            {!isLoaded ? (
                <Card>
                  <CardHeader>
                    <Skeleton className="h-6 w-40" />
                    <Skeleton className="h-4 w-56 mt-1" />
                  </CardHeader>
                  <CardContent className="space-y-2">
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
                />
              )}
          </div>
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
