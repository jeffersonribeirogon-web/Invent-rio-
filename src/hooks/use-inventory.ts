
"use client";

import { useEffect, useCallback } from 'react';
import type { InventoryList, ReferenceItem } from '@/lib/types';
import { useFirebase } from '@/firebase/provider';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { useMemoFirebase } from '@/lib/utils';
import { useDoc } from '@/firebase/firestore/use-doc';
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { format } from 'date-fns';

const INVENTORY_DOC_PATH = 'inventory/weekly';

export function useInventory() {
  const { firestore, user, isUserLoading } = useFirebase();
  const router = useRouter();

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login');
    }
  }, [isUserLoading, user, router]);

  const inventoryDocRef = useMemoFirebase(() => {
    if (!user) return null;
    return doc(firestore, `users/${user.uid}/${INVENTORY_DOC_PATH}`);
  }, [user, firestore]);

  const { data: inventoryData, isLoading: isInventoryLoading } = useDoc<InventoryList>(inventoryDocRef);

  const uploadInventoryList = useCallback((data: {
    fileName: string;
    headers: string[];
    rows: { [key: string]: string }[];
    lotColumn: string | null;
  }) => {
    if (!user || !firestore || !inventoryDocRef) return;

    const items: ReferenceItem[] = data.rows.map((row, index) => {
      const lotNumber = data.lotColumn ? row[data.lotColumn] || null : Object.values(row)[0] || null;
      return {
        id: `${Date.now()}-${index}`, 
        data: row,
        lotNumber: lotNumber,
        status: 'idle',
      };
    });

    const newInventoryData: InventoryList = {
      id: 'weekly',
      fileName: data.fileName,
      headers: data.headers,
      items: items,
    };
    
    setDoc(inventoryDocRef, newInventoryData).catch(error => {
      console.error("Erro ao salvar lista de inventário no Firestore:", error);
      errorEmitter.emit(
        'permission-error',
        new FirestorePermissionError({
          path: inventoryDocRef.path,
          operation: 'write',
          requestResourceData: newInventoryData,
        })
      );
    });
  }, [user, firestore, inventoryDocRef]);

  const findItemByLot = useCallback((lotNumber: string, location: string) => {
    if (!inventoryData || !inventoryDocRef) {
        throw new Error("Inventory data not loaded.");
    }

    const itemIndex = inventoryData.items.findIndex(item => item.lotNumber === lotNumber);
    
    let updatedItem: ReferenceItem;
    let updatedItems: ReferenceItem[];

    if (itemIndex !== -1) {
        updatedItem = {
            ...inventoryData.items[itemIndex],
            status: 'found',
            scanTimestamp: Date.now(),
            scanLocation: location
        };
        updatedItems = [...inventoryData.items];
        updatedItems[itemIndex] = updatedItem;
    } else {
        const lotColumn = inventoryData.headers.find(h => h.toLowerCase().includes('lote')) || (inventoryData.headers.length > 0 ? inventoryData.headers[0] : 'Lote');
        const newData: { [key: string]: string } = {};
        
        inventoryData.headers.forEach(header => {
            newData[header] = '';
        });
        newData[lotColumn] = `${lotNumber}`;

        updatedItem = {
            id: `${Date.now()}-manual`,
            data: newData,
            lotNumber: lotNumber,
            status: 'off-list-found',
            scanTimestamp: Date.now(),
            scanLocation: location
        };
        updatedItems = [...inventoryData.items, updatedItem];
    }

    const dataToUpdate = { items: updatedItems };
    updateDoc(inventoryDocRef, dataToUpdate).catch(error => {
      console.error("Erro ao atualizar lote no Firestore:", error);
      errorEmitter.emit(
        'permission-error',
        new FirestorePermissionError({
          path: inventoryDocRef.path,
          operation: 'update',
          requestResourceData: dataToUpdate,
        })
      );
    });

    return updatedItem;
    
  }, [inventoryData, inventoryDocRef]);

  const addManualItem = useCallback((manualData: {
    lote: string;
    composto: string;
    peso: string;
  }, location: string) => {
    if (!inventoryData || !inventoryDocRef) {
      throw new Error("Dados de inventário não disponíveis.");
    }

    const { lote, composto, peso } = manualData;
    const itemIndex = inventoryData.items.findIndex(item => item.lotNumber === lote);
    
    let updatedItem: ReferenceItem;

    if (itemIndex !== -1) {
        // Item found, update its status
        const itemToUpdate = inventoryData.items[itemIndex];
        // Don't update if already found to prevent changing timestamp/location
        if (itemToUpdate.status === 'found' || itemToUpdate.status === 'off-list-found') {
            return itemToUpdate;
        }

        updatedItem = {
            ...itemToUpdate,
            status: 'found',
            scanTimestamp: Date.now(),
            scanLocation: location
        };
        const updatedItems = [...inventoryData.items];
        updatedItems[itemIndex] = updatedItem;

        const dataToUpdate = { items: updatedItems };
        updateDoc(inventoryDocRef, dataToUpdate).catch(error => {
            console.error("Erro ao atualizar item manual no Firestore:", error);
            errorEmitter.emit(
                'permission-error',
                new FirestorePermissionError({
                    path: inventoryDocRef.path,
                    operation: 'update',
                    requestResourceData: dataToUpdate,
                })
            );
        });
    } else {
        // Item not found, add it as off-list-found
        const currentItems = inventoryData.items;
        const currentHeaders = inventoryData.headers;
        const currentFileName = inventoryData.fileName || `Inventário Manual - ${format(new Date(), 'dd/MM/yy')}`;
    
        let nextHeaders = [...currentHeaders];
        const compostoHeader = nextHeaders.find(h => h.toLowerCase().includes('composto')) || 'Composto';
        const loteHeader = nextHeaders.find(h => h.toLowerCase().includes('lote')) || 'Lote';
        const pesoHeader = nextHeaders.find(h => h.toLowerCase().includes('peso')) || 'Peso';

        if (!nextHeaders.includes(compostoHeader)) nextHeaders = [...nextHeaders, compostoHeader];
        if (!nextHeaders.includes(loteHeader)) nextHeaders = [...nextHeaders, loteHeader];
        if (peso && !nextHeaders.includes(pesoHeader)) nextHeaders = [...nextHeaders, pesoHeader];

        const newItemData: { [key: string]: string } = {};
        nextHeaders.forEach(h => { newItemData[h] = ''; });
        newItemData[compostoHeader] = composto;
        newItemData[loteHeader] = lote;
        if (peso) newItemData[pesoHeader] = peso;
        
        updatedItem = {
            id: `${Date.now()}-manual-${lote}`,
            data: newItemData,
            lotNumber: lote,
            status: 'off-list-found',
            scanTimestamp: Date.now(),
            scanLocation: location,
        };

        const finalInventory: InventoryList = {
            id: 'weekly',
            fileName: currentFileName,
            headers: nextHeaders,
            items: [...currentItems, updatedItem]
        };
        
        setDoc(inventoryDocRef, finalInventory).catch(error => {
          console.error("Erro ao adicionar item manual no Firestore:", error);
          errorEmitter.emit(
            'permission-error',
            new FirestorePermissionError({
              path: inventoryDocRef.path,
              operation: 'write',
              requestResourceData: finalInventory,
            })
          );
        });
    }
  
    return updatedItem;
  }, [inventoryData, inventoryDocRef]);


  const clearInventory = useCallback(() => {
    if (inventoryDocRef) {
      const emptyData: InventoryList = { id: 'weekly', fileName: '', headers: [], items: [] };
      setDoc(inventoryDocRef, emptyData).catch(error => {
        console.error("Erro ao limpar inventário no Firestore:", error);
        errorEmitter.emit(
          'permission-error',
          new FirestorePermissionError({
            path: inventoryDocRef.path,
            operation: 'write',
            requestResourceData: emptyData,
          })
        );
      });
    }
  }, [inventoryDocRef]);

  const deleteItem = useCallback((itemId: string) => {
    if (!inventoryData || !inventoryDocRef) {
      throw new Error("Dados de inventário não carregados.");
    }
    const itemToUpdate = inventoryData.items.find(item => item.id === itemId);
    if (!itemToUpdate) return;
    
    let updatedItems;

    if (itemToUpdate.status === 'off-list-found') {
      // Permanently remove the item if it was added manually off-list
      updatedItems = inventoryData.items.filter(item => item.id !== itemId);
    } else {
      // Revert the item's status to 'idle' and remove scan details
      updatedItems = inventoryData.items.map(item => {
        if (item.id === itemId) {
          return {
            id: item.id,
            data: item.data,
            lotNumber: item.lotNumber,
            status: 'idle' as 'idle',
          };
        }
        return item;
      });
    }

    const dataToUpdate = { items: updatedItems };
    updateDoc(inventoryDocRef, dataToUpdate).catch(error => {
        console.error("Erro ao remover/reverter item no Firestore:", error);
        errorEmitter.emit(
            'permission-error',
            new FirestorePermissionError({
                path: inventoryDocRef.path,
                operation: 'update',
                requestResourceData: dataToUpdate,
            })
        );
    });
  }, [inventoryData, inventoryDocRef]);
  

  return { 
    inventoryData,
    uploadInventoryList,
    findItemByLot,
    clearInventory,
    deleteItem,
    addManualItem,
    isLoaded: user && !isUserLoading && !isInventoryLoading,
  };
}
