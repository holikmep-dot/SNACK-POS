export const db = new Dexie('snackpos');
db.version(1).stores({
  products: '++id,&sku,&barcode,name,categoryId,status',
  categories: '++id,&name',
  product_units: '++id,productId,&[productId+unit]',
  customers: '++id,name,phone,type',
  suppliers: '++id,name',
  transactions: '++id,&number,&requestId,day,status,customerId',
  transaction_items: '++id,transactionId,productId',
  payments: '++id,&requestId,transactionId,day,method',
  inventory_batches: '++id,productId,expiry',
  stock_movements: '++id,productId,batchId,day,type,refId',
  stock_opname_sessions: '++id,day,status',
  stock_opname_items: '++id,sessionId,&[sessionId+productId]',
  returns: '++id,&requestId,transactionId,day',
  return_items: '++id,returnId,productId',
  expenses: '++id,day,category',
  business_settings: 'key',
  application_settings: 'key',
  audit_logs: '++id,day,action',
  counters: 'key'
});
db.on('populate', tx => tx.table('categories').bulkAdd(
  ['Chips','Crackers','Biscuits','Candy','Chocolate','Drinks','Nuts','Traditional Snacks','Other'].map(name => ({ name }))));
