import {run} from '../lib/invoice-runtime.mjs';
export default (req,context)=>run('download',req,context);
export const config={path:'/api/apparel/invoice/download'};
