"use client";

import { useEffect, useCallback, useMemo, useRef, useState } from 'react';
import type { InventoryList, ReferenceItem } from '@/lib/types';
import { useFirebase } from '@/firebase/provider';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { useMemoFirebase } from '@/lib/utils';
import {
  buildLotLookupMap,
  findCompoundHeader,
  findLotHeader,
  findMatchingItemIndexWithMap,
  findWeightHeader,
  formatLotForBaseList,
  formatWeightForBaseList,
} from '@/lib/inventory-format';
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

  const { data: remoteInventoryData, isLoading: isInventoryLoading } =
    useDoc<InventoryList>(inventoryDocRef);

  const [inventoryData, setInventoryData] = useState<InventoryList | null>(null);
  const latestInventoryRef = useRef<InventoryList | null>(null);

  useEffect(() => {
    latestInventoryRef.current = remoteInventoryData;
    setInventoryData(remoteInventoryData);
  }, [remoteInventoryData]);

  const applyOptimisticUpdate = useCallback((nextData: InventoryList) => {
    latestInventoryRef.current = nextData;
    setInventoryData(nextData);
  }, []);

  const lotLookupMap = useMemo(
    () => buildLotLookupMap(inventoryData?.items || []),
    [inventoryData?.items]
  );

  const uploadInventoryList = useCallback(
    (data: {
      fileName: string;
      headers: string[];
      rows: { [key: string]: string }[];
      lotColumn: string | null;
      sourceDelimiter?: string;
    }) => {
      if (!user || !firestore || !inventoryDocRef) return;

      const baseTimestamp = Date.now();
      const items: ReferenceItem[] = data.rows.map((row, index) => {
        const lotNumber = data.lotColumn
          ? row[data.lotColumn] || null
          : Object.values(row)[0] || null;
        return {
          id: `${baseTimestamp}-${index}`,
          data: row,
          lotNumber,
          status: 'idle',
        };
      });

      const newInventoryData: InventoryList = {
        id: 'weekly',
        fileName: data.fileName,
        headers: data.headers,
        items,
        ...(data.sourceDelimiter ? { sourceDelimiter: data.sourceDelimiter } : {}),
      };

      applyOptimisticUpdate(newInventoryData);

      setDoc(inventoryDocRef, newInventoryData).catch((error) => {
        console.error('Erro ao salvar lista de inventário no Firestore:', error);
        errorEmitter.emit(
          'permission-error',
          new FirestorePermissionError({
            path: inventoryDocRef.path,
            operation: 'write',
            requestResourceData: newInventoryData,
          })
        );
      });
    },
    [user, firestore, inventoryDocRef, applyOptimisticUpdate]
  );

  const checkLotExists = useCallback(
    (lotNumber: string): boolean => {
      if (!lotLookupMap.size) return false;
      return findMatchingItemIndexWithMap(lotLookupMap, lotNumber) !== -1;
    },
    [lotLookupMap]
  );

  const findItemByLot = useCallback(
    (lotNumber: string, location: string) => {
      const currentInventory = latestInventoryRef.current;
      if (!currentInventory || !inventoryDocRef) {
        throw new Error('Inventory data not loaded.');
      }

      const currentItems = currentInventory.items || [];
      const currentLookup = buildLotLookupMap(currentItems);
      const itemIndex = findMatchingItemIndexWithMap(currentLookup, lotNumber);

      let updatedItem: ReferenceItem;
      let updatedItems: ReferenceItem[];

      if (itemIndex !== -1) {
        updatedItem = {
          ...currentItems[itemIndex],
          status: 'found',
          scanTimestamp: Date.now(),
          scanLocation: location,
        };
        updatedItems = [...currentItems];
        updatedItems[itemIndex] = updatedItem;
      } else {
        const lotColumn =
          findLotHeader(currentInventory.headers) ||
          (currentInventory.headers.length > 0 ? currentInventory.headers[0] : 'Lote');
        const formattedLot = formatLotForBaseList(lotNumber, currentItems);
        const newData: { [key: string]: string } = {};

        currentInventory.headers.forEach((header) => {
          newData[header] = '';
        });
        newData[lotColumn] = formattedLot;

        updatedItem = {
          id: `${Date.now()}-manual`,
          data: newData,
          lotNumber: formattedLot,
          status: 'off-list-found',
          scanTimestamp: Date.now(),
          scanLocation: location,
        };
        updatedItems = [...currentItems, updatedItem];
      }

      applyOptimisticUpdate({
        ...currentInventory,
        items: updatedItems,
      });

      const dataToUpdate = { items: updatedItems };
      updateDoc(inventoryDocRef, dataToUpdate).catch((error) => {
        console.error('Erro ao atualizar lote no Firestore:', error);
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
    },
    [inventoryDocRef, applyOptimisticUpdate]
  );

  const addManualItem = useCallback(
    (
      manualData: {
        lote: string;
        composto: string;
        peso: string;
      },
      location: string
    ) => {
      if (!inventoryDocRef) {
        throw new Error('Dados de inventário não disponíveis.');
      }

      const currentInventory = latestInventoryRef.current;
      const { lote, composto, peso } = manualData;
      const currentItems = currentInventory?.items || [];
      const currentHeaders = currentInventory?.headers || [];
      const currentLookup = buildLotLookupMap(currentItems);
      const itemIndex = findMatchingItemIndexWithMap(currentLookup, lote);

      let updatedItem: ReferenceItem;

      if (itemIndex !== -1 && currentInventory) {
        const itemToUpdate = currentItems[itemIndex];
        if (itemToUpdate.status === 'found' || itemToUpdate.status === 'off-list-found') {
          return itemToUpdate;
        }

        updatedItem = {
          ...itemToUpdate,
          status: 'found',
          scanTimestamp: Date.now(),
          scanLocation: location,
        };
        const updatedItems = [...currentItems];
        updatedItems[itemIndex] = updatedItem;

        applyOptimisticUpdate({
          ...currentInventory,
          items: updatedItems,
        });

        const dataToUpdate = { items: updatedItems };
        updateDoc(inventoryDocRef, dataToUpdate).catch((error) => {
          console.error('Erro ao atualizar item manual no Firestore:', error);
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
        const currentFileName =
          currentInventory?.fileName || `Inventário Manual - ${format(new Date(), 'dd/MM/yy')}`;

        let nextHeaders = [...currentHeaders];
        const compostoHeader = findCompoundHeader(nextHeaders) || 'Composto';
        const loteHeader = findLotHeader(nextHeaders) || 'Lote';
        const pesoHeader = findWeightHeader(nextHeaders) || 'Peso';

        if (!nextHeaders.includes(compostoHeader)) nextHeaders = [...nextHeaders, compostoHeader];
        if (!nextHeaders.includes(loteHeader)) nextHeaders = [...nextHeaders, loteHeader];
        if (peso.trim() && !nextHeaders.includes(pesoHeader)) {
          nextHeaders = [...nextHeaders, pesoHeader];
        }

        const formattedLot = formatLotForBaseList(lote, currentItems);
        const formattedWeight = formatWeightForBaseList(peso, currentItems, pesoHeader);

        const newItemData: { [key: string]: string } = {};
        nextHeaders.forEach((h) => {
          newItemData[h] = '';
        });
        newItemData[compostoHeader] = composto.trim().toUpperCase();
        newItemData[loteHeader] = formattedLot;
        if (formattedWeight) newItemData[pesoHeader] = formattedWeight;

        updatedItem = {
          id: `${Date.now()}-manual-${formattedLot}`,
          data: newItemData,
          lotNumber: formattedLot,
          status: 'off-list-found',
          scanTimestamp: Date.now(),
          scanLocation: location,
        };

        const finalInventory: InventoryList = {
          id: 'weekly',
          fileName: currentFileName,
          headers: nextHeaders,
          items: [...currentItems, updatedItem],
          ...(currentInventory?.sourceDelimiter
            ? { sourceDelimiter: currentInventory.sourceDelimiter }
            : {}),
        };

        applyOptimisticUpdate(finalInventory);

        setDoc(inventoryDocRef, finalInventory).catch((error) => {
          console.error('Erro ao adicionar item manual no Firestore:', error);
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
    },
    [inventoryDocRef, applyOptimisticUpdate]
  );

  const clearInventory = useCallback(() => {
    if (inventoryDocRef) {
      const emptyData: InventoryList = { id: 'weekly', fileName: '', headers: [], items: [] };
      applyOptimisticUpdate(emptyData);

      setDoc(inventoryDocRef, emptyData).catch((error) => {
        console.error('Erro ao limpar inventário no Firestore:', error);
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
  }, [inventoryDocRef, applyOptimisticUpdate]);

  const deleteItem = useCallback(
    (itemId: string): { action: 'reverted' | 'deleted'; item: ReferenceItem } | null => {
      const currentInventory = latestInventoryRef.current;
      if (!currentInventory || !inventoryDocRef) {
        throw new Error('Dados de inventário não carregados.');
      }
      const itemToUpdate = currentInventory.items.find((item) => item.id === itemId);
      if (!itemToUpdate) return null;

      const isOffList = itemToUpdate.status === 'off-list-found';
      let updatedItems: ReferenceItem[];

      if (isOffList) {
        // Off-list item: permanently remove the entire record from the list
        updatedItems = currentInventory.items.filter((item) => item.id !== itemId);
      } else {
        // Base-list item: keep the record in the list and revert it to not found ('idle')
        updatedItems = currentInventory.items.map((item) => {
          if (item.id === itemId) {
            return {
              id: item.id,
              data: item.data,
              lotNumber: item.lotNumber ?? null,
              status: 'idle' as const,
            };
          }
          return item;
        });
      }

      applyOptimisticUpdate({
        ...currentInventory,
        items: updatedItems,
      });

      const dataToUpdate = { items: updatedItems };
      updateDoc(inventoryDocRef, dataToUpdate).catch((error) => {
        console.error('Erro ao remover/reverter item no Firestore:', error);
        errorEmitter.emit(
          'permission-error',
          new FirestorePermissionError({
            path: inventoryDocRef.path,
            operation: 'update',
            requestResourceData: dataToUpdate,
          })
        );
      });

      return {
        action: isOffList ? 'deleted' : 'reverted',
        item: itemToUpdate,
      };
    },
    [inventoryDocRef, applyOptimisticUpdate]
  );

  return {
    inventoryData,
    uploadInventoryList,
    checkLotExists,
    findItemByLot,
    clearInventory,
    deleteItem,
    addManualItem,
    isLoaded: Boolean(user && !isUserLoading && !isInventoryLoading),
  };
}
