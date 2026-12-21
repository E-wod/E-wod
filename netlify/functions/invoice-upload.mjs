import {run} from '../lib/invoice-runtime.mjs';
export default (req,context)=>run('upload',req,context);
export const config={path:'/api/apparel/invoice/upload',rateLimit:{windowLimit:120,windowSize:180,aggregateBy:['ip']}};
