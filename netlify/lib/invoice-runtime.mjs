import {getStore} from '@netlify/blobs';
import {createInvoiceService} from './invoice.mjs';
export function run(action,req,context){
  // Only open storage after the service validates its configuration/session.
  let actual;
  const store=new Proxy({}, {get(_target,key){actual??=getStore({name:'apparel-invoice-private',consistency:'strong'});return actual[key].bind(actual);}});
  return createInvoiceService({store})[action](req,context);
}
