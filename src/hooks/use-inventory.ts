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

export interface LotMutationResult {
  item: ReferenceItem;
  alreadyFound: boolean;
  previousLocation?: string;
}

export function useInventory() {
  const { firestore, user, isUserLoading } = useFirebase();
  const router = useRouter();

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.replace('/login');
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

  const rollbackIfCurrent = useCallback(
    (expectedOptimistic: InventoryList, previousData: InventoryList | null) => {
      if (latestInventoryRef.current === expectedOptimistic) {
        latestInventoryRef.current = previousData;
        setInventoryData(previousData);
      }
    },
    []
  );

  const lotLookupMap = useMemo(
    () => buildLotLookupMap(inventoryData?.items || []),
    [inventoryData?.items]
  );

  const lotLookupCacheRef = useRef<{
    itemsRef: ReferenceItem[] | undefined;
    map: Map<string, number>;
  }>({ itemsRef: undefined, map: new Map() });

  const getLatestLookupMap = useCallback((items: ReferenceItem[]): Map<string, number> => {
    if (lotLookupCacheRef.current.itemsRef === items) {
      return lotLookupCacheRef.current.map;
    }
    const map = buildLotLookupMap(items);
    lotLookupCacheRef.current = { itemsRef: items, map };
    return map;
  }, []);

  const uploadInventoryList = useCallback(
    (data: {
      fileName: string;
      headers: string[];
      rows: { [key: string]: string }[];
      lotColumn: string | null;
      sourceDelimiter?: string;
    }) => {
      if (!user || !firestore || !inventoryDocRef) return;

      const previousInventory = latestInventoryRef.current;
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
        rollbackIfCurrent(newInventoryData, previousInventory);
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
    [user, firestore, inventoryDocRef, applyOptimisticUpdate, rollbackIfCurrent]
  );

  const checkLotExists = useCallback(
    (lotNumber: string): boolean => {
      if (!lotLookupMap.size) return false;
      return findMatchingItemIndexWithMap(lotLookupMap, lotNumber) !== -1;
    },
    [lotLookupMap]
  );

  const findItemByLot = useCallback(
    (lotNumber: string, location: string): LotMutationResult => {
      const currentInventory = latestInventoryRef.current;
      if (!currentInventory || !inventoryDocRef) {
        throw new Error('Dados de inventário ainda não carregados.');
      }

      const currentItems = currentInventory.items || [];
      const currentLookup = getLatestLookupMap(currentItems);
      const itemIndex = findMatchingItemIndexWithMap(currentLookup, lotNumber);

      let updatedItem: ReferenceItem;
      let updatedItems: ReferenceItem[];
      let alreadyFound = false;
      let previousLocation: string | undefined;

      if (itemIndex !== -1) {
        const existingItem = currentItems[itemIndex];
        alreadyFound = existingItem.status === 'found' || existingItem.status === 'off-list-found';
        previousLocation = existingItem.scanLocation;

        updatedItem = {
          ...existingItem,
          status: existingItem.status === 'off-list-found' ? 'off-list-found' : 'found',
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

        for (let i = 0; i < currentInventory.headers.length; i++) {
          newData[currentInventory.headers[i]] = '';
        }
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

      const nextInventory: InventoryList = {
        ...currentInventory,
        items: updatedItems,
      };
      applyOptimisticUpdate(nextInventory);

      const dataToUpdate = { items: updatedItems };
      updateDoc(inventoryDocRef, dataToUpdate).catch((error) => {
        rollbackIfCurrent(nextInventory, currentInventory);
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

      return { item: updatedItem, alreadyFound, previousLocation };
    },
    [inventoryDocRef, getLatestLookupMap, applyOptimisticUpdate, rollbackIfCurrent]
  );

  const addManualItem = useCallback(
    (
      manualData: {
        lote: string;
        composto: string;
        peso: string;
      },
      location: string
    ): LotMutationResult => {
      if (!inventoryDocRef) {
        throw new Error('Dados de inventário não disponíveis.');
      }

      const currentInventory = latestInventoryRef.current;
      const { lote, composto, peso } = manualData;
      const currentItems = currentInventory?.items || [];
      const currentHeaders = currentInventory?.headers || [];
      const currentLookup = getLatestLookupMap(currentItems);
      const itemIndex = findMatchingItemIndexWithMap(currentLookup, lote);

      if (itemIndex !== -1 && currentInventory) {
        const itemToUpdate = currentItems[itemIndex];
        if (itemToUpdate.status === 'found' || itemToUpdate.status === 'off-list-found') {
          return {
            item: itemToUpdate,
            alreadyFound: true,
            previousLocation: itemToUpdate.scanLocation,
          };
        }

        const updatedItem: ReferenceItem = {
          ...itemToUpdate,
          status: 'found',
          scanTimestamp: Date.now(),
          scanLocation: location,
        };
        const updatedItems = [...currentItems];
        updatedItems[itemIndex] = updatedItem;

        const nextInventory: InventoryList = {
          ...currentInventory,
          items: updatedItems,
        };
        applyOptimisticUpdate(nextInventory);

        const dataToUpdate = { items: updatedItems };
        updateDoc(inventoryDocRef, dataToUpdate).catch((error) => {
          rollbackIfCurrent(nextInventory, currentInventory);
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

        return { item: updatedItem, alreadyFound: false };
      }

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
      for (let i = 0; i < nextHeaders.length; i++) {
        newItemData[nextHeaders[i]] = '';
      }
      newItemData[compostoHeader] = composto.trim().toUpperCase();
      newItemData[loteHeader] = formattedLot;
      if (formattedWeight) newItemData[pesoHeader] = formattedWeight;

      const updatedItem: ReferenceItem = {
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
        rollbackIfCurrent(finalInventory, currentInventory);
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

      return { item: updatedItem, alreadyFound: false };
    },
    [inventoryDocRef, getLatestLookupMap, applyOptimisticUpdate, rollbackIfCurrent]
  );

  const clearInventory = useCallback(() => {
    if (!inventoryDocRef) return;
    const currentInventory = latestInventoryRef.current;
    if (!currentInventory || (!currentInventory.items?.length && !currentInventory.fileName)) {
      return;
    }

    const emptyData: InventoryList = { id: 'weekly', fileName: '', headers: [], items: [] };
    applyOptimisticUpdate(emptyData);

    setDoc(inventoryDocRef, emptyData).catch((error) => {
      rollbackIfCurrent(emptyData, currentInventory);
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
  }, [inventoryDocRef, applyOptimisticUpdate, rollbackIfCurrent]);

  const deleteItem = useCallback(
    (itemId: string): { action: 'reverted' | 'deleted'; item: ReferenceItem } | null => {
      const currentInventory = latestInventoryRef.current;
      if (!currentInventory || !inventoryDocRef) {
        throw new Error('Dados de inventário não carregados.');
      }

      const itemIndex = currentInventory.items.findIndex((item) => item.id === itemId);
      if (itemIndex === -1) return null;

      const itemToUpdate = currentInventory.items[itemIndex];
      const isOffList = itemToUpdate.status === 'off-list-found';
      if (!isOffList && itemToUpdate.status === 'idle') return null;

      let updatedItems: ReferenceItem[];
      if (isOffList) {
        updatedItems = currentInventory.items.filter((item) => item.id !== itemId);
      } else {
        updatedItems = [...currentInventory.items];
        updatedItems[itemIndex] = {
          id: itemToUpdate.id,
          data: itemToUpdate.data,
          lotNumber: itemToUpdate.lotNumber ?? null,
          status: 'idle',
        };
      }

      const nextInventory: InventoryList = {
        ...currentInventory,
        items: updatedItems,
      };
      applyOptimisticUpdate(nextInventory);

      const dataToUpdate = { items: updatedItems };
      updateDoc(inventoryDocRef, dataToUpdate).catch((error) => {
        rollbackIfCurrent(nextInventory, currentInventory);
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
    [inventoryDocRef, applyOptimisticUpdate, rollbackIfCurrent]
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
