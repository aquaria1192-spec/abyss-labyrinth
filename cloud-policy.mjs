// Pure helpers shared by cloud UI and unit tests.
export const ownerMismatch=(m,u)=>Boolean(m.uid&&u&&m.uid!==u.uid);
export const backupKeys=(keys,prefix)=>keys.filter(k=>k&&k.startsWith(prefix)).sort().reverse().slice(7);
export const syncLabel=(current,sent)=>current===sent?'同期済み':'未同期・保存待ち';
