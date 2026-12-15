
export interface ReferenceItem {
  id: string; 
  data: { [key: string]: string }; 
  lotNumber: string | null; 
  status: 'idle' | 'found' | 'off-list-found';
  scanTimestamp?: number;
  scanLocation?: string;
}

export interface InventoryList {
  id: string; 
  fileName: string;
  headers: string[];
  items: ReferenceItem[];
  sourceDelimiter?: string;
}
